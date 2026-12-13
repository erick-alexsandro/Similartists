/**
 * Thin fetch wrapper with timeout, retries, and typed errors.
 *
 * Used by every provider client. Each client passes its own `fetch`
 * (injected) so unit tests can fake the network.
 *
 * @typedef {Object} FetchOptions
 * @property {number} [timeoutMs=5000]  // Reduced from 8000 to leave headroom for multi-call orchestration
 * @property {number} [retries=1]
 * @property {Record<string,string>} [headers]
 * @property {string} [method="GET"]
 * @property {string} [source]  // provider name, for error messages
 */

/**
 * Typed error thrown by fetchJson.
 */
export class FetchError extends Error {
  /** @param {string} message */
  constructor(message, { code, status, source } = {}) {
    super(message);
    this.name = "FetchError";
    this.code = code; // "TIMEOUT" | "NON_JSON" | "HTTP_ERROR" | "NETWORK"
    this.status = status;
    this.source = source;
  }
}

/**
 * Fetch JSON from a URL with timeout, retry on 429/503 honoring Retry-After.
 *
 * @param {string} url
 * @param {import('./http.js').FetchOptions} [opts]
 * @param {(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>} [fetchImpl]
 * @returns {Promise<any>}
 */
export async function fetchJson(url, opts = {}, fetchImpl = globalThis.fetch) {
  const {
    timeoutMs = 5000,  // Increased for Netlify 26s limit; handles cold starts + rate limit backoff
    retries = 1,
    headers = {},
    method = "GET",
    source = "unknown",
  } = opts;

  let lastError;

  for (let attempt = 0; attempt <= retries; attempt++) {
    let controller;
    let timeoutId;

    try {
      controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const res = await fetchImpl(url, {
        method,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        // Only retry on transient 429/503 with Retry-After.
        if (
          attempt < retries &&
          (res.status === 429 || res.status === 503) &&
          res.headers.has("Retry-After")
        ) {
          const retryAfter = res.headers.get("Retry-After");
          await sleep(Math.min(parseInt(retryAfter, 10) || 1, 5) * 1000);
          continue;
        }
        throw new FetchError(`Upstream ${source} returned ${res.status}`, {
          code: "HTTP_ERROR",
          status: res.status,
          source,
        });
      }

      try {
        return await res.json();
      } catch {
        throw new FetchError(
          `Upstream ${source} returned invalid JSON`,
          { code: "NON_JSON", status: res.status, source }
        );
      }
    } catch (err) {
      clearTimeout(timeoutId);

      if (err instanceof FetchError) {
        lastError = err;
        // Don't retry non-transient errors (NON_JSON, TIMEOUT, HTTP_ERROR).
        break;
      }

      if (err.name === "AbortError") {
        lastError = new FetchError(`Upstream ${source} timed out after ${timeoutMs}ms`, {
          code: "TIMEOUT",
          source,
        });
        break;
      }

      lastError = new FetchError(`Network error contacting ${source}: ${err.message}`, {
        code: "NETWORK",
        source,
      });
      break;
    }
  }

  throw lastError;
}

/** @param {number} ms */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
