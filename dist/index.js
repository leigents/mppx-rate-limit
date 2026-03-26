/**
 * mppx-rate-limit
 * Rate limiting middleware for MPP (Machine Payments Protocol)
 *
 * @example
 * ```ts
 * import { createRateLimiter } from 'mppx-rate-limit'
 *
 * const limiter = createRateLimiter({
 *   maxRequests: 100,
 *   windowMs: 60_000,
 *   onExceeded: (session, count) => {
 *     console.warn(`Session ${session} exceeded limit: ${count}/100`)
 *   }
 * })
 *
 * // Use as Express middleware
 * app.post('/api/pay', limiter, async (req, res) => {
 *   // handle MPP payment...
 * })
 * ```
 */
/** In-memory storage implementation (single-instance only) */
export class InMemoryStorage {
    constructor() {
        this.store = new Map();
    }
    async increment(key, windowMs) {
        const now = Date.now();
        const entry = this.store.get(key);
        if (!entry || entry.expiresAt <= now) {
            this.store.set(key, { count: 1, expiresAt: now + windowMs });
            return 1;
        }
        entry.count++;
        return entry.count;
    }
    async get(key) {
        const now = Date.now();
        const entry = this.store.get(key);
        if (!entry || entry.expiresAt <= now) {
            this.store.delete(key);
            return undefined;
        }
        return entry.count;
    }
    async reset(key) {
        this.store.delete(key);
    }
    /** Clean up expired entries (call periodically in long-running processes) */
    cleanup() {
        const now = Date.now();
        for (const [key, entry] of this.store.entries()) {
            if (entry.expiresAt <= now) {
                this.store.delete(key);
            }
        }
    }
}
/** Extract session/client ID from MPP challenge */
function getDefaultSessionId(challenge) {
    return challenge.sessionId ?? challenge.clientId ?? 'anonymous';
}
/**
 * Creates a rate limiting middleware for MPP server implementations.
 *
 * @param config - Rate limit configuration
 * @returns A middleware function compatible with Express, Hono, etc.
 */
export function createRateLimiter(config) {
    const { maxRequests, windowMs, strategy = 'block', onExceeded, onRequest, getSessionId = getDefaultSessionId, storage = new InMemoryStorage(), } = config;
    const resetAtMap = new Map();
    return async function rateLimitMiddleware(challengeInfo) {
        const sessionId = getSessionId(challengeInfo) ?? 'anonymous';
        const key = `rl:${sessionId}`;
        const now = Date.now();
        let count = await storage.increment(key, windowMs);
        // Set or update reset time
        const resetAt = now + windowMs;
        resetAtMap.set(sessionId, resetAt);
        const remaining = Math.max(0, maxRequests - count);
        const allowed = count <= maxRequests;
        if (!allowed) {
            onExceeded?.(sessionId, count, config);
        }
        else {
            onRequest?.(sessionId, count, remaining, config);
        }
        const result = {
            allowed,
            count,
            remaining,
            resetAt,
        };
        if (!allowed && strategy === 'block') {
            result.retryAfterMs = resetAt - now;
        }
        return result;
    };
}
/**
 * Creates an Express/Hono-compatible middleware with built-in request parsing.
 *
 * @param config - Rate limit configuration
 * @param getChallenge - Async function to extract challenge info from the request
 * @returns Express/Hono middleware
 *
 * @example
 * ```ts
 * import { createRateLimitMiddleware } from 'mppx-rate-limit'
 * import { MppxServer } from 'mppx'
 *
 * const server = new MppxServer({...})
 * const rateLimitMw = createRateLimitMiddleware({
 *   maxRequests: 100,
 *   windowMs: 60_000,
 * }, async (req) => {
 *   const challenge = await server.extractChallenge(req)
 *   return { sessionId: challenge.sessionId, challenge }
 * })
 *
 * app.use(rateLimitMw)
 * ```
 */
export function createRateLimitMiddleware(config, getChallenge) {
    const limiter = createRateLimiter(config);
    return async (request) => {
        const challengeInfo = await getChallenge(request);
        return limiter(challengeInfo);
    };
}
/**
 * Built-in analytics tracker for rate limit data.
 * Useful for dashboards and monitoring.
 */
export class RateLimitAnalytics {
    constructor(config) {
        this.config = config;
        this.sessions = new Map();
    }
    recordRequest(sessionId, allowed) {
        const existing = this.sessions.get(sessionId) ?? {
            requestCount: 0,
            blockedCount: 0,
            lastRequest: 0,
            totalRequests: 0,
        };
        existing.totalRequests++;
        existing.lastRequest = Date.now();
        if (allowed) {
            existing.requestCount++;
        }
        else {
            existing.blockedCount++;
        }
        this.sessions.set(sessionId, existing);
    }
    getSessionStats(sessionId) {
        return this.sessions.get(sessionId);
    }
    getTopSessions(limit = 10) {
        return Array.from(this.sessions.entries())
            .sort((a, b) => b[1].totalRequests - a[1].totalRequests)
            .slice(0, limit)
            .map(([sessionId, stats]) => ({ sessionId, ...stats }));
    }
    getTotalStats() {
        let totalRequests = 0;
        let totalBlocked = 0;
        let activeSessions = 0;
        const windowStart = Date.now() - this.config.windowMs;
        for (const [, stats] of this.sessions.entries()) {
            if (stats.lastRequest >= windowStart) {
                totalRequests += stats.requestCount;
                totalBlocked += stats.blockedCount;
                activeSessions++;
            }
        }
        return { totalRequests, totalBlocked, activeSessions };
    }
    /** Attach analytics tracking to a rate limiter config */
    attachTo(config) {
        return {
            ...config,
            onRequest: (sessionId, count, remaining) => {
                this.recordRequest(sessionId, true);
                config.onRequest?.(sessionId, count, remaining, config);
            },
            onExceeded: (sessionId, count) => {
                this.recordRequest(sessionId, false);
                config.onExceeded?.(sessionId, count, config);
            },
        };
    }
}
export default { createRateLimiter, createRateLimitMiddleware, InMemoryStorage, RateLimitAnalytics };
//# sourceMappingURL=index.js.map