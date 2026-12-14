import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { CircuitBreaker, CircuitBreakerError } from "../../lib/server/circuit-breaker.js";

function makeBreaker(opts = {}) {
  return new CircuitBreaker({
    failureThreshold: 2,
    resetTimeoutMs: 30, // very short for fast tests
    halfOpenMaxCalls: 1,
    halfOpenSuccessesRequired: 1,
    ...opts,
  });
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("CircuitBreaker", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts in CLOSED state and allows execution", async () => {
    const b = makeBreaker({ name: "test" });
    expect(b.getState()).toBe("closed");

    const result = await b.execute(() => Promise.resolve("ok"));
    expect(result).toBe("ok");
    expect(b.getState()).toBe("closed");
  });

  it("counts failures and trips to OPEN after threshold", async () => {
    const b = makeBreaker({ name: "test" });

    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow(
      "boom"
    );
    expect(b.getState()).toBe("closed");
    expect(b.getStats().failures).toBe(1);

    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow(
      "boom"
    );
    expect(b.getState()).toBe("open");
    expect(b.getStats().failures).toBe(2);
  });

  it("fails fast with CIRCUIT_OPEN when OPEN", async () => {
    const b = makeBreaker({ name: "test" });

    // Trip the breaker
    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    expect(b.getState()).toBe("open");

    // Next call should fail fast without calling fn
    const fn = vi.fn(() => Promise.resolve("should-not-run"));
    await expect(b.execute(fn)).rejects.toThrow(CircuitBreakerError);
    expect(fn).not.toHaveBeenCalled();

    const err = await b.execute(() => Promise.resolve("x")).catch((e) => e);
    expect(err.code).toBe("CIRCUIT_OPEN");
    expect(err.source).toBe("test");
  });

  it("transitions OPEN → HALF_OPEN after resetTimeoutMs", async () => {
    const b = makeBreaker({ name: "test", resetTimeoutMs: 30 });

    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    expect(b.getState()).toBe("open");

    // Wait past reset timeout using real timers
    await sleep(50);
    // State transition is lazy: triggered by the next canExecute() call
    b.canExecute();
    expect(b.getState()).toBe("half-open");

    // Half-open allows one test call
    const result = await b.execute(() => Promise.resolve("recovered"));
    expect(result).toBe("recovered");
    expect(b.getState()).toBe("closed");
  });

  it("HALF_OPEN failure trips back to OPEN immediately", async () => {
    const b = makeBreaker({ name: "test", resetTimeoutMs: 30 });

    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    expect(b.getState()).toBe("open");

    await sleep(50);
    b.canExecute();
    expect(b.getState()).toBe("half-open");

    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    expect(b.getState()).toBe("open");
  });

  it("HALF_OPEN success closes the breaker", async () => {
    const b = makeBreaker({ name: "test", resetTimeoutMs: 30 });

    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    expect(b.getState()).toBe("open");

    await sleep(50);
    b.canExecute();
    expect(b.getState()).toBe("half-open");

    await b.execute(() => Promise.resolve("ok"));
    expect(b.getState()).toBe("closed");
  });

  it("success resets failure count in CLOSED state", async () => {
    const b = makeBreaker({ name: "test", failureThreshold: 3 });

    await expect(b.execute(() => Promise.reject(new Error("boom")))).rejects.toThrow();
    expect(b.getStats().failures).toBe(1);

    await b.execute(() => Promise.resolve("ok"));
    expect(b.getStats().failures).toBe(0);
    expect(b.getState()).toBe("closed");
  });

  it("CircuitBreakerError has code CIRCUIT_OPEN", () => {
    const err = new CircuitBreakerError("musicbrainz");
    expect(err.code).toBe("CIRCUIT_OPEN");
    expect(err.source).toBe("musicbrainz");
    expect(err.name).toBe("CircuitBreakerError");
  });
});
