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
export type RateLimitStrategy = 'block' | 'queue' | 'degrade';
export interface RateLimitConfig {
    /** Maximum requests allowed per session in the time window */
    maxRequests: number;
    /** Time window in milliseconds */
    windowMs: number;
    /** Strategy when limit is exceeded */
    strategy: RateLimitStrategy;
    /** Called when a session exceeds its limit */
    onExceeded?: (sessionId: string, count: number, config: RateLimitConfig) => void;
    /** Called on each request (good for analytics) */
    onRequest?: (sessionId: string, count: number, remaining: number, config: RateLimitConfig) => void;
    /** Custom session ID extractor from the MPP challenge */
    getSessionId?: (challenge: ChallengeInfo) => string | undefined;
    /** Storage adapter for distributed rate limiting */
    storage?: RateLimitStorage;
}
export interface ChallengeInfo {
    sessionId?: string;
    clientId?: string;
    challenge: Record<string, unknown>;
}
export interface RateLimitStorage {
    increment(key: string, windowMs: number): Promise<number>;
    get(key: string): Promise<number | undefined>;
    reset(key: string): Promise<void>;
}
export interface RateLimitResult {
    allowed: boolean;
    count: number;
    remaining: number;
    resetAt: number;
    retryAfterMs?: number;
}
/** In-memory storage implementation (single-instance only) */
export declare class InMemoryStorage implements RateLimitStorage {
    private store;
    increment(key: string, windowMs: number): Promise<number>;
    get(key: string): Promise<number | undefined>;
    reset(key: string): Promise<void>;
    /** Clean up expired entries (call periodically in long-running processes) */
    cleanup(): void;
}
/**
 * Creates a rate limiting middleware for MPP server implementations.
 *
 * @param config - Rate limit configuration
 * @returns A middleware function compatible with Express, Hono, etc.
 */
export declare function createRateLimiter(config: RateLimitConfig): (challengeInfo: ChallengeInfo) => Promise<RateLimitResult>;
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
export declare function createRateLimitMiddleware<T = unknown>(config: RateLimitConfig, getChallenge: (request: T) => Promise<ChallengeInfo>): (request: T) => Promise<RateLimitResult>;
/**
 * Built-in analytics tracker for rate limit data.
 * Useful for dashboards and monitoring.
 */
export declare class RateLimitAnalytics {
    private config;
    private sessions;
    constructor(config: RateLimitConfig);
    recordRequest(sessionId: string, allowed: boolean): void;
    getSessionStats(sessionId: string): {
        requestCount: number;
        blockedCount: number;
        lastRequest: number;
        totalRequests: number;
    } | undefined;
    getTopSessions(limit?: number): {
        requestCount: number;
        blockedCount: number;
        lastRequest: number;
        totalRequests: number;
        sessionId: string;
    }[];
    getTotalStats(): {
        totalRequests: number;
        totalBlocked: number;
        activeSessions: number;
    };
    /** Attach analytics tracking to a rate limiter config */
    attachTo(config: RateLimitConfig): RateLimitConfig;
}
declare const _default: {
    createRateLimiter: typeof createRateLimiter;
    createRateLimitMiddleware: typeof createRateLimitMiddleware;
    InMemoryStorage: typeof InMemoryStorage;
    RateLimitAnalytics: typeof RateLimitAnalytics;
};
export default _default;
//# sourceMappingURL=index.d.ts.map