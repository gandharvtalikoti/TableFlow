/** Placeholder skeleton shown while the menu loads (5 fake item rows). */
export function MenuSkeleton() {
  return (
    <div className="px-4" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex gap-3 border-b border-neutral-100 py-4">
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 animate-pulse rounded bg-neutral-200" />
            <div className="h-3 w-full animate-pulse rounded bg-neutral-100" />
            <div className="h-3 w-1/4 animate-pulse rounded bg-neutral-200" />
          </div>
          <div className="h-[60px] w-[60px] shrink-0 animate-pulse rounded-lg bg-neutral-200" />
        </div>
      ))}
    </div>
  );
}
