import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { TTLCache } from "./cache.js";
import { fetchJson, FetchError } from "./http.js";

const TTL_MS = 7 * 24 * 60 * 60 * 1000;
let localCache = new TTLCache(TTL_MS, 100);
let inFlight = new Map();

export function artistKey(name) {
  return name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase().normalize("NFKC");
}

export function resetSimilarCache() {
  localCache = new TTLCache(TTL_MS, 100);
  inFlight = new Map();
}

function sharedCache(fetchImpl, signal) {
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) return null;

  const headers = { apikey: secret, "Content-Type": "application/json" };
  if (!secret.startsWith("sb_secret_")) headers.Authorization = `Bearer ${secret}`;

  return (action, key, owner, result = null) =>
    fetchJson(`${url.replace(/\/$/, "")}/rest/v1/rpc/similar_artist_cache`, {
      method: "POST",
      body: JSON.stringify({ action, cache_key: key, owner, result }),
      headers,
      source: "supabase",
      signal: AbortSignal.any([signal, AbortSignal.timeout(750)]),
    }, fetchImpl);
}

export function cachedSimilar(key, load, fetchImpl, signal) {
  const pending = inFlight.get(key);
  if (pending) return pending;

  const active = inFlight;
  const work = fill().finally(() => active.delete(key));
  active.set(key, work);
  return work;

  async function fill() {
    const rpc = sharedCache(fetchImpl, signal);
    const owner = randomUUID();
    let waiting = false;
    let ownsLease = false;

    if (rpc) {
      while (!signal.aborted) {
        let entry;
        try {
          entry = await rpc("claim", key, owner);
        } catch (err) {
          if (waiting) throw err;
          break;
        }
        if (entry?.state === "hit") return entry.payload;
        if (entry?.state === "owner") {
          ownsLease = true;
          break;
        }
        if (entry?.state !== "wait") break;
        waiting = true;
        await sleep(200 + Math.random() * 150, undefined, { signal });
      }
    }

    signal.throwIfAborted();
    if (waiting && !ownsLease) {
      throw new FetchError("Shared cache fill unavailable", { code: "UPSTREAM_ERROR" });
    }
    const local = ownsLease ? undefined : localCache.get(key);
    if (local) return local;

    let result;
    try {
      result = await load();
      if (!ownsLease && !signal.aborted) localCache.set(key, result);
      return result;
    } finally {
      if (ownsLease && !signal.aborted) {
        await rpc(result ? "store" : "release", key, owner, result).catch(() => {});
      }
    }
  }
}
