"use client";

import { useEffect } from "react";
import { ErrorRetry } from "../../../../components/ErrorRetry";
import { captureError } from "../../../../lib/sentry";

export default function TrackingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureError(error, { area: "tracking" });
  }, [error]);
  return <ErrorRetry onRetry={reset} />;
}
