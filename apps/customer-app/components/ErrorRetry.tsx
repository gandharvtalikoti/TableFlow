"use client";

/** Friendly fallback UI for error boundaries. */
export function ErrorRetry({
  onRetry,
  message = "Something went wrong.",
}: {
  onRetry: () => void;
  message?: string;
}) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="text-4xl">😕</span>
      <p className="text-base font-semibold text-neutral-900">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white"
      >
        Tap to retry
      </button>
    </main>
  );
}
