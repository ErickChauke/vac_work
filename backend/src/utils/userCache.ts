/**
 * In-memory cache for user authentication data
 * Reduces database load by caching user roles and office assignments
 */

interface CachedUserData {
  id: number;
  microsoftId: string;
  userTypes: string[];
  officeId?: number;
}

interface CacheEntry {
  data: CachedUserData;
  expiry: number;
}

class UserCache {
  private cache: Map<string, CacheEntry>;
  private readonly TTL: number;

  constructor(ttlMs: number = 1 * 60 * 1000) { // Default 1 minute
    this.cache = new Map();
    this.TTL = ttlMs;

    // Clean up expired entries every minute
    setInterval(() => this.cleanup(), 60 * 1000);
  }

  /**
   * Get cached user data if valid
   */
  get(microsoftId: string): CachedUserData | null {
    const entry = this.cache.get(microsoftId);

    if (!entry) {
      return null;
    }

    // Check if expired
    if (entry.expiry < Date.now()) {
      this.cache.delete(microsoftId);
      return null;
    }

    return entry.data;
  }

  /**
   * Cache user data with TTL
   */
  set(microsoftId: string, data: CachedUserData): void {
    this.cache.set(microsoftId, {
      data,
      expiry: Date.now() + this.TTL,
    });
  }

  /**
   * Invalidate cached data for a specific user
   */
  invalidate(microsoftId: string): void {
    this.cache.delete(microsoftId);
  }

  /**
   * Invalidate cached data by user ID (for operations that only know internal ID)
   */
  invalidateById(userId: number): void {
    // Find and remove entries matching this user ID
    for (const [key, entry] of this.cache.entries()) {
      if (entry.data.id === userId) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Clear all cached data
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Remove expired entries from cache
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiry < now) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; ttlMs: number } {
    return {
      size: this.cache.size,
      ttlMs: this.TTL,
    };
  }
}

// Singleton instance
export const userCache = new UserCache();
