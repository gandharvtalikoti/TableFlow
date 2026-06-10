"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  fetchMenu,
  placeOrder,
  ApiError,
  type MenuItemView,
} from "../../../../lib/api";
import { loadSession, saveQueuedOrder, type SessionInfo } from "../../../../lib/session";
import { formatINR } from "../../../../lib/format";
import { useCart } from "../../../../context/CartContext";
import { useToast } from "../../../../context/ToastContext";
import { useOnlineStatus } from "../../../../hooks/useOnlineStatus";
import { QuantityStepper } from "../../../../components/QuantityStepper";
import { LazyImage } from "../../../../components/LazyImage";
import { Spinner } from "../../../../components/Spinner";

export default function CartPage({
  params,
}: {
  params: { outletSlug: string; tableToken: string };
}) {
  const { outletSlug, tableToken } = params;
  const router = useRouter();
  const toast = useToast();
  const base = `/${outletSlug}/${tableToken}`;

  const { cart, add, setQuantity, remove, clear } = useCart();
  const online = useOnlineStatus();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [lookup, setLookup] = useState<Map<string, MenuItemView>>(new Map());
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [queued, setQueued] = useState(false);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());

  useEffect(() => {
    const s = loadSession(tableToken);
    if (!s) {
      router.replace(base);
      return;
    }
    setSession(s);
  }, [tableToken, base, router]);

  const buildLookup = useCallback(async (outletId: string) => {
    const data = await fetchMenu(outletId);
    const map = new Map<string, MenuItemView>();
    for (const c of data.categories) for (const it of c.items) map.set(it.id, it);
    return map;
  }, []);

  useEffect(() => {
    if (!session) return;
    void buildLookup(session.outletId)
      .then(setLookup)
      .finally(() => setLoading(false));
  }, [session, buildLookup]);

  const entries = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, line]) => ({ id, line, item: lookup.get(id) }))
        .filter((e): e is { id: string; line: { quantity: number; notes: string }; item: MenuItemView } =>
          Boolean(e.item),
        ),
    [cart, lookup],
  );

  const subtotal = entries.reduce((sum, e) => sum + e.item.price * e.line.quantity, 0);

  async function handlePlaceOrder() {
    if (!session || entries.length === 0) return;
    const items = entries.map((e) => ({
      menuItemId: e.id,
      quantity: e.line.quantity,
      notes: e.line.notes || undefined,
    }));

    // Offline at submit time: queue locally; OfflineManager flushes on reconnect.
    if (!online) {
      saveQueuedOrder(tableToken, {
        sessionId: session.sessionId,
        sessionToken: session.sessionToken,
        items,
        queuedAt: Date.now(),
      });
      setQueued(true);
      toast("You're offline — your order is saved and will be placed when you reconnect.", "info");
      return;
    }

    setSubmitting(true);
    setFlagged(new Set());
    try {
      await placeOrder(session.sessionId, session.sessionToken, items);
      clear();
      router.replace(`${base}/tracking`);
    } catch (err) {
      if (err instanceof ApiError && err.code === "ITEM_UNAVAILABLE") {
        await handleUnavailable();
      } else {
        toast(err instanceof ApiError ? err.message : "Couldn't place your order. Please try again.");
      }
      setSubmitting(false);
    }
  }

  // Re-validate the cart against a fresh menu and drop anything sold out.
  async function handleUnavailable() {
    if (!session) return;
    const fresh = await buildLookup(session.outletId).catch(() => lookup);
    setLookup(fresh);
    const removed: string[] = [];
    for (const e of entries) {
      const current = fresh.get(e.id);
      const gone =
        !current ||
        current.availability === "out_of_stock" ||
        current.availability === "scheduled_off" ||
        current.availability === "hidden" ||
        (current.availability === "limited" &&
          current.quantity_remaining !== null &&
          current.quantity_remaining < e.line.quantity);
      if (gone) {
        removed.push(e.id);
        toast(`${e.item.name} just sold out and was removed`);
        remove(e.id);
      }
    }
    setFlagged(new Set(removed));
  }

  if (loading || !session) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-brand">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-white pb-40">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-neutral-200 bg-white px-4 py-3">
        <Link href={`${base}/menu`} aria-label="Back to menu" className="text-xl">
          ←
        </Link>
        <h1 className="text-base font-bold text-neutral-900">Your order</h1>
      </header>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-20 text-center">
          <span className="text-4xl">🛒</span>
          <p className="mt-3 text-sm text-neutral-500">Your cart is empty.</p>
          <Link href={`${base}/menu`} className="mt-4 text-sm font-semibold text-brand">
            Browse the menu
          </Link>
        </div>
      ) : (
        <>
          <ul className="px-4">
            {entries.map(({ id, line, item }) => (
              <li
                key={id}
                className={`flex gap-3 border-b border-neutral-100 py-4 ${
                  flagged.has(id) ? "rounded-lg bg-red-50 ring-1 ring-red-300" : ""
                }`}
              >
                <LazyImage
                  src={item.image_url}
                  alt={item.name}
                  className="h-[56px] w-[56px] shrink-0 rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-neutral-900">{item.name}</p>
                  {line.notes && <p className="text-xs text-neutral-500">Note: {line.notes}</p>}
                  <button
                    type="button"
                    onClick={() => remove(id)}
                    className="mt-1 text-xs font-medium text-red-600"
                  >
                    Remove
                  </button>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span className="text-[15px] font-medium text-neutral-900">
                    {formatINR(item.price * line.quantity)}
                  </span>
                  <QuantityStepper
                    quantity={line.quantity}
                    onDecrement={() => setQuantity(id, line.quantity - 1)}
                    onIncrement={() => add(id)}
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="px-4 pt-5">
            <div className="flex items-center justify-between text-base font-semibold text-neutral-900">
              <span>Subtotal</span>
              <span>{formatINR(subtotal)}</span>
            </div>
            <p className="mt-2 text-sm text-neutral-500">
              You&apos;ll pay at the table after your meal.
            </p>
          </div>
        </>
      )}

      {entries.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 space-y-2 border-t border-neutral-200 bg-white p-4">
          {queued && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-sm font-medium text-amber-700">
              Order queued — it&apos;ll be placed automatically when you reconnect.
            </p>
          )}
          <button
            type="button"
            onClick={handlePlaceOrder}
            disabled={submitting || queued}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand text-base font-semibold text-white disabled:opacity-70"
          >
            {submitting ? (
              <Spinner />
            ) : queued ? (
              "Waiting for connection…"
            ) : (
              `Place Order · ${formatINR(subtotal)}`
            )}
          </button>
          <Link
            href={`${base}/menu`}
            className="block text-center text-sm font-medium text-neutral-600"
          >
            Add more items
          </Link>
        </div>
      )}
    </main>
  );
}
