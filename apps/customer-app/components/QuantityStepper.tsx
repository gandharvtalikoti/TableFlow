"use client";

/** Inline −/quantity/+ control. */
export function QuantityStepper({
  quantity,
  onDecrement,
  onIncrement,
  disabled = false,
}: {
  quantity: number;
  onDecrement: () => void;
  onIncrement: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center rounded-lg border border-brand text-brand">
      <button
        type="button"
        aria-label="Decrease quantity"
        onClick={onDecrement}
        disabled={disabled}
        className="flex h-9 w-9 items-center justify-center text-lg font-semibold disabled:opacity-40"
      >
        −
      </button>
      <span className="min-w-[1.75rem] text-center text-sm font-semibold tabular-nums">
        {quantity}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        onClick={onIncrement}
        disabled={disabled}
        className="flex h-9 w-9 items-center justify-center text-lg font-semibold disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}
