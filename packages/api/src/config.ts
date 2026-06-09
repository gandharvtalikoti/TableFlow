import "dotenv/config";

function required(name: string, value: string | undefined, fallback?: string): string {
  const v = value ?? fallback;
  if (v === undefined || v === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

const isProd = process.env.NODE_ENV === "production";

/** Resolved runtime configuration for the API server. */
export const config = {
  isProd,
  env: process.env.NODE_ENV ?? "development",
  logLevel: process.env.LOG_LEVEL ?? (isProd ? "info" : "debug"),

  port: Number(process.env.PORT ?? process.env.API_PORT ?? 4000),
  host: process.env.API_HOST ?? "0.0.0.0",

  // CORS allow-list: customer-app + manager-app origins (comma-separated).
  corsOrigins: (process.env.CLIENT_ORIGINS ?? "http://localhost:3000,http://localhost:3001")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),

  databaseUrl: required(
    "DATABASE_URL",
    process.env.DATABASE_URL,
    isProd ? undefined : "postgres://tableflow:localdev@localhost:5432/tableflow_dev",
  ),
  redisUrl: required(
    "REDIS_URL",
    process.env.REDIS_URL,
    isProd ? undefined : "redis://localhost:6379",
  ),
  jwtSecret: required(
    "JWT_SECRET",
    process.env.JWT_SECRET,
    isProd ? undefined : "dev-insecure-jwt-secret-change-me",
  ),
  adminSecret: required(
    "ADMIN_SECRET",
    process.env.ADMIN_SECRET,
    isProd ? undefined : "dev-insecure-admin-secret-change-me",
  ),

  // Email (Resend). Optional: if unset, the receipt worker logs and skips sending.
  resendApiKey: process.env.RESEND_API_KEY,
  receiptFromEmail: process.env.RECEIPT_FROM_EMAIL ?? "TableFlow <receipts@tableflow.local>",
} as const;
