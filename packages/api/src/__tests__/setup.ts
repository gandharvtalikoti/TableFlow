// Quiet logs during tests. DATABASE_URL / REDIS_URL / JWT_SECRET / ADMIN_SECRET
// fall back to local dev defaults (see src/config.ts) when not set, since
// NODE_ENV is "test" (not "production").
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? "silent";
