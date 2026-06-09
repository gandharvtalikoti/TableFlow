import "dotenv/config";

/** Resolved runtime configuration for the API server. */
export const config = {
  port: Number(process.env.PORT ?? process.env.API_PORT ?? 4000),
  host: process.env.API_HOST ?? "0.0.0.0",
  isProd: process.env.NODE_ENV === "production",
  clientOrigins: (process.env.CLIENT_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
} as const;
