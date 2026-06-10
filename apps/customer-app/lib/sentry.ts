/**
 * Error reporting stub.
 *
 * Swap the console call for a real Sentry integration later, e.g.:
 *   import * as Sentry from "@sentry/nextjs";
 *   Sentry.captureException(error, { extra: context });
 */
export function captureError(error: unknown, context?: Record<string, unknown>): void {
  // TODO(sentry): forward to Sentry.captureException once configured.
  console.error("[tableflow] error captured:", error, context ?? "");
}
