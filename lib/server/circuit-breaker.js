/**
 * Circuit breaker for protecting against cascading failures from upstream
 * providers.
 *
 * States:
 *   CLOSED    - requests flow normally; consecutive failures are counted
 *   OPEN      - requests fail fast without calling upstream (no timeout burn)
 *   HALF_OPEN - a limited number of test requests allowed to probe recovery
 *
 * Note: breaker state lives in module scope, so it persists across invocations
 * on a warm serverless instance and resets on cold start. That's acceptable —
 * it protects within a warm instance and fails fast on cold starts when the
 * provider is likely still down.
 */

const STATE = {
  CLOSED: "closed",
  OPEN: "open",
  HALF_OPEN: "half-open",
};

/**
 * Thrown when the breaker is OPEN and a request is rejected without calling
 * upstream. Carries `code = "CIRCUIT_OPEN"` so callers can distinguish it
 * from real provider errors (TIMEOUT, HTTP_ERROR, NETWORK, …).
 */
export class CircuitBreakerError extends Error {
  constructor(source) {
    super(`Circuit breaker open for ${source}`);
    this.name = "CircuitBreakerError";
    this.code = "CIRCUIT_OPEN";
    this.source = source;
  }
}

/**
 * @param {Object} opts
 * @param {string} [opts.name="unknown"]          provider name, for error messages
 * @param {number} [opts.failureThreshold=3]      consecutive failures to trip
 * @param {number} [opts.resetTimeoutMs=30000]    ms in OPEN before half-open probe
 * @param {number} [opts.halfOpenMaxCalls=1]      test calls allowed in HALF_OPEN
 * @param {number} [opts.halfOpenSuccessesRequired=1] successes needed to close
 */
export class CircuitBreaker {
  constructor({
    name = "unknown",
    failureThreshold = 3,
    resetTimeoutMs = 30000,
    halfOpenMaxCalls = 1,
    halfOpenSuccessesRequired = 1,
  } = {}) {
    this.name = name;
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.halfOpenMaxCalls = halfOpenMaxCalls;
    this.halfOpenSuccessesRequired = halfOpenSuccessesRequired;

    this.state = STATE.CLOSED;
    this.failures = 0;
    this.lastFailureTime = null;
    this.halfOpenCalls = 0;
    this.halfOpenSuccesses = 0;
  }

  /** Whether a call is allowed right now. May transition OPEN → HALF_OPEN. */
  canExecute() {
    if (this.state === STATE.CLOSED) return true;

    if (this.state === STATE.OPEN) {
      if (Date.now() - this.lastFailureTime >= this.resetTimeoutMs) {
        this.state = STATE.HALF_OPEN;
        this.halfOpenCalls = 0;
        this.halfOpenSuccesses = 0;
        return true;
      }
      return false;
    }

    // HALF_OPEN
    return this.halfOpenCalls < this.halfOpenMaxCalls;
  }

  recordSuccess() {
    this.failures = 0;
    if (this.state === STATE.HALF_OPEN) {
      this.halfOpenSuccesses++;
      if (this.halfOpenSuccesses >= this.halfOpenSuccessesRequired) {
        this.state = STATE.CLOSED;
        this.halfOpenCalls = 0;
        this.halfOpenSuccesses = 0;
      }
    }
  }

  recordFailure() {
    this.failures++;
    this.lastFailureTime = Date.now();
    if (this.state === STATE.HALF_OPEN) {
      this.state = STATE.OPEN;
      this.halfOpenCalls = 0;
      this.halfOpenSuccesses = 0;
    } else if (this.failures >= this.failureThreshold) {
      this.state = STATE.OPEN;
    }
  }

  /**
   * Run `fn` if the breaker allows it; otherwise throw CircuitBreakerError.
   * Records success/failure on the settled promise.
   * @template T
   * @param {() => Promise<T>} fn
   * @returns {Promise<T>}
   */
  async execute(fn) {
    if (!this.canExecute()) {
      throw new CircuitBreakerError(this.name);
    }

    // Reserve a half-open call slot before executing.
    if (this.state === STATE.HALF_OPEN) {
      this.halfOpenCalls++;
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  getState() {
    return this.state;
  }

  getStats() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      lastFailureTime: this.lastFailureTime,
    };
  }
}
