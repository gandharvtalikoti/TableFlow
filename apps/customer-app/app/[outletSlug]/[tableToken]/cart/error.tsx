"use client";

import { useEffect } from "react";
import { ErrorRetry } from "../../../../components/ErrorRetry";
import { captureError } from "../../../../lib/sentry";

export default function CartError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureError(error, { area: "cart" });
  }, [error]);
  return <ErrorRetry onRetry={reset} />;
}
