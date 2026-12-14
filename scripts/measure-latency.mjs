/**
 * Measure per-provider latency and end-to-end search time for Similartists.
 *
 * Runs N artist searches through findSimilarArtists, records every provider
 * call (duration, success/failure, retry attempts) via the timing sink, and
 * prints:
 *   1. Per-provider latency stats (min / p50 / p95 / max, error count)
 *   2. End-to-end time per search
 *
 * Usage:
 *   pnpm exec node scripts/measure-latency.mjs
 *
 * Notes:
 *   - Sleeps ~1.2s between searches to respect MusicBrainz (~1 req/s average).
 *   - Round 1 clears the in-memory result cache (cold). Round 2 reuses it (warm).
 *   - Netlify serverless function limit is 30s (not 26s).
 *   - Spotify calls require SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET; without
 *     them Spotify enrichments fail with CONFIG_ERROR, which is still useful
 *     signal (it isolates whether Spotify is the slow/failing provider).
 */

import { setTimingSink } from "../lib/server/http.js";
import { findSimilarArtists, __resetCache } from "../lib/server/similar.js";

const artists = [
  "Deftones",
  "Radiohead",
  "Björk",
  "Daft Punk",
  "Miles Davis",
  "Beyoncé",
  "Nirvana",
  "Metallica",
];

const events = [];
setTimingSink((e) => events.push({ ...e, wallClock: Date.now() }));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: sorted.length,
    min: sorted[0] ?? 0,
    p50: Math.round(percentile(sorted, 50)),
    p95: Math.round(percentile(sorted, 95)),
    max: sorted[sorted.length - 1] ?? 0,
  };
}

async function runRound(label, clearCache) {
  if (clearCache) {
    __resetCache();
  }

  const startEventCount = events.length;
  const roundStart = Date.now();
  const results = [];

  for (const name of artists) {
    const searchStart = Date.now();
    let error = null;
    try {
      await findSimilarArtists(name);
    } catch (e) {
      error = e.message;
    }
    results.push({ name, durationMs: Date.now() - searchStart, error });

    // Respect MusicBrainz ~1 req/s average between searches.
    await sleep(1200);
  }

  const roundTotal = Date.now() - roundStart;
  const roundEvents = events.slice(startEventCount);

  const bySource = {};
  for (const e of roundEvents) {
    if (!bySource[e.source]) bySource[e.source] = [];
    bySource[e.source].push(e);
  }

  console.log(`\n=== ${label} ===`);
  console.log(`Total round time: ${roundTotal}ms for ${artists.length} searches`);
  console.log(
    `  (MusicBrainz rate-limit spacing accounts for ~${artists.length * 1200}ms of that)`
  );
  console.log("\nEnd-to-end per search:");
  for (const r of results) {
    const status = r.error ? `ERROR: ${r.error}` : "ok";
    console.log(`  ${r.name.padEnd(16)} ${r.durationMs.toString().padStart(5)}ms  ${status}`);
  }

  console.log("\nPer-provider latency (ms):");
  for (const [source, evts] of Object.entries(bySource)) {
    const durations = evts.map((e) => e.durationMs);
    const errors = evts.filter((e) => !e.ok).length;
    const retries = evts.filter((e) => e.attempt > 1).length;
    const s = stats(durations);
    console.log(
      `  ${source.padEnd(14)} count=${s.count.toString().padStart(3)} min=${s.min}ms p50=${s.p50}ms p95=${s.p95}ms max=${s.max}ms errors=${errors} retries=${retries}`
    );
  }

  // Waterfall: first and last event per provider within this round.
  console.log("\nProvider call waterfall (offset from round start, ms):");
  for (const [source, evts] of Object.entries(bySource)) {
    const firstOffset = evts[0].wallClock - roundStart;
    const lastOffset = evts[evts.length - 1].wallClock - roundStart;
    console.log(
      `  ${source.padEnd(14)} first=${firstOffset.toString().padStart(5)}ms last=${lastOffset.toString().padStart(5)}ms n=${evts.length}`
    );
  }
}

async function main() {
  console.log("Round 1: cold cache (result cache cleared)");
  await runRound("cold", true);

  console.log("\n\nRound 2: warm cache (result cache reused)");
  await runRound("warm", false);
}

main().catch((err) => {
  console.error("Measurement failed:", err);
  process.exit(1);
});
