import { setTimeout as sleep } from "node:timers/promises";

/** Typed error thrown by fetchJson. */
export class FetchError extends Error {
  constructor(message, { code, status, source, retryAfter } = {}) {
    super(message);
    this.name = "FetchError";
    this.code = code;
    this.status = status;
    this.source = source;
    this.retryAfter = retryAfter;
  }
}

let timingSink = null;

export function setTimingSink(sink) {
  timingSink = sink ?? null;
}

/** Race work against cancellation, including response bodies and custom fetches. */
export async function abortable(work, signal) {
  signal.throwIfAborted();
  let onAbort;
  const cancelled = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([work(), cancelled]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

const TRANSIENT_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function retryAfterMs(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  return Math.max(0, Date.parse(value) - Date.now()) || 0;
}

/**
 * Fetch and parse JSON. retries counts additional attempts, so the default
 * of two retries allows at most three attempts for GET or HEAD.
 */
export async function fetchJson(url, opts = {}, fetchImpl = globalThis.fetch) {
  const {
    timeoutMs = 5000,
    retries = 2,
    headers = {},
    method = "GET",
    body,
    source = "unknown",
    signal = AbortSignal.timeout(timeoutMs),
  } = opts;

  const timeoutError = () =>
    new FetchError(`Upstream ${source} timed out`, { code: "TIMEOUT", source });

  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw timeoutError();
    const attemptSignal = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
    const start = Date.now();
    let error;

    try {
      return await abortable(async () => {
        const res = await fetchImpl(url, {
          method, headers, body, signal: attemptSignal, cache: "no-store",
        });
        if (!res.ok) {
          const retryAfter = res.headers?.get("Retry-After");
          void res.body?.cancel().catch(() => {});
          throw new FetchError(`Upstream ${source} returned ${res.status}`, {
            code: "HTTP_ERROR", status: res.status, source, retryAfter,
          });
        }
        try {
          return await res.json();
        } catch (err) {
          if (attemptSignal.aborted || err instanceof TypeError) throw err;
          throw new FetchError(`Upstream ${source} returned invalid JSON`, {
            code: "NON_JSON", status: res.status, source,
          });
        }
      }, attemptSignal);
    } catch (err) {
      error = attemptSignal.aborted ? timeoutError() : err;
      if (!(error instanceof FetchError)) {
        error = new FetchError(`Network error contacting ${source}: ${err.message}`, {
          code: "NETWORK", source,
        });
      }
    } finally {
      timingSink?.({
        source, url, attempt: attempt + 1, durationMs: Date.now() - start,
        ok: !error, code: error?.code ?? "OK",
      });
    }

    const eligible = error.code === "NETWORK" || error.code === "TIMEOUT" ||
      TRANSIENT_STATUS.has(error.status);
    if (!eligible || attempt >= retries || !["GET", "HEAD"].includes(method) || signal.aborted) {
      throw error;
    }

    const serverDelay = retryAfterMs(error.retryAfter);
    if (serverDelay > 1000) throw error;
    const ceiling = Math.min(1000, 200 * 2 ** attempt);
    const delay = Math.max(serverDelay, ceiling * (0.5 + Math.random() * 0.5));
    try {
      await sleep(delay, undefined, { signal });
    } catch {
      throw error;
    }
  }
}
