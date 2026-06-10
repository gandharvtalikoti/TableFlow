"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { fetchOrders, requestBill, type OrderView } from "../../../../lib/api";
import {
  loadSession,
  loadBillRequested,
  saveBillRequested,
  type SessionInfo,
} from "../../../../lib/session";
import { useSessionSocket } from "../../../../hooks/useSessionSocket";
import { Spinner } from "../../../../components/Spinner";

const STEPS = ["Received", "Preparing", "Ready", "Delivered"] as const;

function stepIndex(status: string): number {
  switch (status) {
    case "pending":
    case "accepted":
      return 0;
    case "preparing":
      return 1;
    case "ready":
      return 2;
    case "delivered":
      return 3;
    default:
      return 0;
  }
}

function Stepper({ status }: { status: string }) {
  if (status === "cancelled") {
    return <p className="text-sm font-medium text-red-600">Cancelled</p>;
  }
  const current = stepIndex(status);
  return (
    <div className="flex items-center">
      {STEPS.map((label, i) => {
        const done = i <= current;
        return (
          <div key={label} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  done ? "bg-brand text-white" : "bg-neutral-200 text-neutral-400"
                }`}
              >
                {i + 1}
              </div>
              <span
                className={`mt-1 text-[10px] ${done ? "text-neutral-900" : "text-neutral-400"}`}
              >
                {label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`mx-1 h-0.5 flex-1 ${i < current ? "bg-brand" : "bg-neutral-200"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function TrackingPage({
  params,
}: {
  params: { outletSlug: string; tableToken: string };
}) {
  const { outletSlug, tableToken } = params;
  const router = useRouter();
  const base = `/${outletSlug}/${tableToken}`;

  const [session, setSession] = useState<SessionInfo | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const [billRequested, setBillRequested] = useState(false);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    const s = loadSession(tableToken);
    if (!s) {
      router.replace(base);
      return;
    }
    setSession(s);
    setBillRequested(loadBillRequested(tableToken));
  }, [tableToken, base, router]);

  const loadOrders = useCallback(async (s: SessionInfo) => {
    try {
      const data = await fetchOrders(s.sessionId, s.sessionToken);
      setOrders(data.orders);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) void loadOrders(session);
  }, [session, loadOrders]);

  const { connected } = useSessionSocket(
    session?.sessionId ?? null,
    session?.sessionToken ?? null,
    {
      onOrderStatus: (orderId, status) => {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      },
      onReconnect: () => {
        if (session) void loadOrders(session); // a queued order may now exist
      },
    },
  );

  async function handleRequestBill() {
    if (!session) return;
    setRequesting(true);
    try {
      await requestBill(session.sessionId, session.sessionToken);
      setBillRequested(true);
      saveBillRequested(tableToken, true);
    } finally {
      setRequesting(false);
    }
  }

  if (loading || !session) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-brand">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const anyDelivered = orders.some((o) => o.status === "delivered");

  return (
    <main className="min-h-[100dvh] bg-neutral-50 pb-32">
      <header className="sticky top-0 z-20 border-b border-neutral-200 bg-white">
        <div className="px-4 py-3">
          <h1 className="text-base font-bold text-neutral-900">Your orders</h1>
          <p className="text-xs text-neutral-500">
            {session.restaurantName} · Table {session.tableNumber}
          </p>
        </div>
        {!connected && (
          <div className="bg-neutral-100 py-1 text-center text-[11px] text-neutral-500">
            Live updates paused — reconnecting…
          </div>
        )}
      </header>

      <div className="space-y-4 px-4 py-4">
        {orders.length === 0 && (
          <div className="flex flex-col items-center py-20 text-center">
            <span className="text-4xl">🧾</span>
            <p className="mt-3 text-sm text-neutral-500">Your orders will appear here.</p>
          </div>
        )}
        {orders.map((order) => (
          <div key={order.id} className="rounded-xl border border-neutral-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-neutral-900">Round {order.round}</span>
            </div>
            <ul className="mb-4 space-y-1">
              {order.items.map((it) => (
                <li key={it.id} className="flex justify-between text-sm text-neutral-700">
                  <span>
                    {it.quantity} × {it.name}
                    {it.notes && <span className="text-neutral-400"> · {it.notes}</span>}
                  </span>
                </li>
              ))}
            </ul>
            <Stepper status={order.status} />
          </div>
        ))}
      </div>

      {billRequested && (
        <div className="mx-4 rounded-xl bg-green-50 px-4 py-3 text-center text-sm font-medium text-green-800">
          Bill requested — your waiter is on the way.
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 space-y-2 border-t border-neutral-200 bg-white p-4">
        <Link
          href={`${base}/menu`}
          className="flex h-12 w-full items-center justify-center rounded-xl border border-brand text-base font-semibold text-brand"
        >
          Order more
        </Link>
        {anyDelivered && !billRequested && (
          <button
            type="button"
            onClick={handleRequestBill}
            disabled={requesting}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand text-base font-semibold text-white disabled:opacity-70"
          >
            {requesting ? <Spinner /> : "Request Bill"}
          </button>
        )}
      </div>
    </main>
  );
}
