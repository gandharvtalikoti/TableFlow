"use client";

import { useState } from "react";
import type { MenuItemView } from "../lib/api";
import { formatINR } from "../lib/format";
import { useCart } from "../context/CartContext";
import { QuantityStepper } from "./QuantityStepper";

/** Green (veg) / red (non-veg) Indian food indicator. */
function VegDot({ isVeg }: { isVeg: boolean | null }) {
  if (isVeg === null) return null;
  const color = isVeg ? "border-green-600" : "border-red-600";
  const dot = isVeg ? "bg-green-600" : "bg-red-600";
  return (
    <span
      className={`flex h-4 w-4 items-center justify-center rounded-sm border ${color}`}
      aria-label={isVeg ? "Vegetarian" : "Non-vegetarian"}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
    </span>
  );
}

export function MenuItemCard({ item }: { item: MenuItemView }) {
  const { getItem, add, setQuantity, setNotes } = useCart();
  const line = getItem(item.id);
  const quantity = line?.quantity ?? 0;
  const [showNote, setShowNote] = useState(Boolean(line?.notes));

  const soldOut = item.availability === "out_of_stock";
  const limited =
    item.availability === "limited" && item.quantity_remaining !== null;

  return (
    <div className="relative flex gap-3 border-b border-neutral-100 py-4">
      {/* Details */}
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2">
          <VegDot isVeg={item.is_veg} />
          <h3 className="truncate text-[15px] font-semibold text-neutral-900">{item.name}</h3>
        </div>
        {item.description && (
          <p className="line-clamp-2 text-sm text-neutral-500">{item.description}</p>
        )}
        <p className="mt-1 text-[15px] font-medium text-neutral-900">{formatINR(item.price)}</p>
        {limited && (
          <p className="mt-1 text-xs font-medium text-amber-600">
            Only {item.quantity_remaining} left
          </p>
        )}

        {!soldOut && quantity > 0 && (
          <button
            type="button"
            onClick={() => setShowNote((v) => !v)}
            className="mt-2 text-xs font-medium text-brand"
          >
            {showNote ? "Hide note" : "Add note"}
          </button>
        )}
        {!soldOut && quantity > 0 && showNote && (
          <input
            type="text"
            maxLength={60}
            value={line?.notes ?? ""}
            onChange={(e) => setNotes(item.id, e.target.value)}
            placeholder="e.g. less spicy"
            className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-brand/40"
          />
        )}
      </div>

      {/* Image + add control */}
      <div className="flex w-[84px] shrink-0 flex-col items-center gap-2">
        <div className="relative h-[60px] w-[60px] overflow-hidden rounded-lg bg-neutral-100">
          {item.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.image_url}
              alt={item.name}
              width={60}
              height={60}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          )}
          {soldOut && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-[10px] font-semibold uppercase text-neutral-600">
              Sold out
            </div>
          )}
        </div>

        {soldOut ? (
          <button
            type="button"
            disabled
            className="h-9 w-full cursor-not-allowed rounded-lg border border-neutral-300 text-sm font-semibold text-neutral-400"
          >
            +
          </button>
        ) : quantity === 0 ? (
          <button
            type="button"
            onClick={() => add(item.id)}
            className="h-9 w-full rounded-lg border border-brand text-sm font-semibold text-brand"
          >
            ADD
          </button>
        ) : (
          <QuantityStepper
            quantity={quantity}
            onDecrement={() => setQuantity(item.id, quantity - 1)}
            onIncrement={() => add(item.id)}
          />
        )}
      </div>
    </div>
  );
}
