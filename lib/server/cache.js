/**
 * Tiny TTL cache with bounded size. Best-effort only: serverless instances
 * don't share memory, so this is never relied on for correctness.
 *
 * Entries expire after `ttlMs`. When the cache exceeds `maxSize`, the oldest
 * entry is evicted.
 */
export class TTLCache {
  /**
   * @param {number} ttlMs
   * @param {number} maxSize
   */
  constructor(ttlMs, maxSize) {
    this.ttlMs = ttlMs;
    this.maxSize = maxSize;
    /** @type {Map<string, { value: any, expiresAt: number }>} */
    this._map = new Map();
  }

  /**
   * @param {string} key
   * @returns {any | undefined}
   */
  get(key) {
    const entry = this._map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this._map.delete(key);
      return undefined;
    }
    return entry.value;
  }

  /**
   * @param {string} key
   * @param {any} value
   */
  set(key, value) {
    if (this._map.size >= this.maxSize && !this._map.has(key)) {
      const firstKey = this._map.keys().next().value;
      this._map.delete(firstKey);
    }
    this._map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  /**
   * @param {string} key
   * @returns {boolean}
   */
  has(key) {
    return this.get(key) !== undefined;
  }

  /**
   * @returns {number}
   */
  size() {
    return this._map.size;
  }
}
