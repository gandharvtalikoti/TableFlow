"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useToast } from "../context/ToastContext";
import { useCart } from "../context/CartContext";
import { placeOrder, ApiError } from "../lib/api";
import { loadQueuedOrder, clearQueuedOrder } from "../lib/session";

/**
 * Renders the offline banner and flushes any order queued while offline once
 * connectivity is restored. Mounted once in the session layout (inside the
 * Toast + Cart providers).
 */
export function OfflineManager({
  outletSlug,
  tableToken,
}: {
  outletSlug: string;
  tableToken: string;
}) {
  const online = useOnlineStatus();
  const toast = useToast();
  const { clear } = useCart();
  const router = useRouter();

  useEffect(() => {
    if (!online) return;
    const queued = loadQueuedOrder(tableToken);
    if (!queued) return;

    let cancelled = false;
    void (async () => {
      try {
        await placeOrder(queued.sessionId, queued.sessionToken, queued.items);
        if (cancelled) return;
        clearQueuedOrder(tableToken);
        clear();
        toast("You're back online — your order was placed", "success");
        router.push(`/${outletSlug}/${tableToken}/tracking`);
      } catch (err) {
        if (cancelled) return;
        // Permanent failures shouldn't retry forever; transient ones stay queued.
        if (err instanceof ApiError && (err.code === "ITEM_UNAVAILABLE" || err.code === "VALIDATION")) {
          clearQueuedOrder(tableToken);
          toast("Some items were no longer available — please re-order.", "error");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [online, tableToken, outletSlug, toast, clear, router]);

  if (online) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-white"
    >
      You&apos;re offline — reconnecting…
    </div>
  );
}
