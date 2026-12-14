/**
 * Experimental loader that stubs out `server-only` so the measurement script
 * can import lib/server modules outside a Next.js server context.
 *
 * Usage:
 *   node --experimental-loader scripts/loader.mjs scripts/measure-latency.mjs
 */

export function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return {
      shortCircuit: true,
      url: new URL("./empty.mjs", import.meta.url).href,
    };
  }
  return nextResolve(specifier, context);
}
