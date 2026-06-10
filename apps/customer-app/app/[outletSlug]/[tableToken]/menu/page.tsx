"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { fetchMenu, type MenuData, type Availability } from "../../../../lib/api";
import {
  loadSession,
  readCheckinStart,
  clearCheckinStart,
  type SessionInfo,
} from "../../../../lib/session";
import { useCart } from "../../../../context/CartContext";
import { useSessionSocket } from "../../../../hooks/useSessionSocket";
import { MenuItemCard } from "../../../../components/MenuItemCard";
import { MenuSkeleton } from "../../../../components/MenuSkeleton";
import { Spinner } from "../../../../components/Spinner";

const TTI_TARGET_MS = 2000;

export default function MenuPage({
  params,
}: {
  params: { outletSlug: string; tableToken: string };
}) {
  const { outletSlug, tableToken } = params;
  const router = useRouter();
  const base = `/${outletSlug}/${tableToken}`;

  const { totalCount } = useCart();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const ttiLogged = useRef(false);

  useEffect(() => {
    const s = loadSession(tableToken);
    if (!s) {
      router.replace(base);
      return;
    }
    setSession(s);
  }, [tableToken, base, router]);

  const loadMenu = useCallback(async (outletId: string) => {
    setLoading(true);
    try {
      const data = await fetchMenu(outletId);
      setMenu(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) void loadMenu(session.outletId);
  }, [session, loadMenu]);

  // "Taking longer than usual" hint after 4s of loading.
  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [loading]);

  // Time-to-interactive: QR check-in → menu visible.
  useEffect(() => {
    if (loading || !session || ttiLogged.current) return;
    ttiLogged.current = true;
    const start = readCheckinStart(tableToken);
    if (start) {
      const ms = Date.now() - start;
      console.info(
        `[tti] QR check-in → menu visible: ${ms}ms (target <${TTI_TARGET_MS}ms)${
          ms > TTI_TARGET_MS ? " ⚠ over target" : ""
        }`,
      );
      clearCheckinStart(tableToken);
    }
  }, [loading, session, tableToken]);

  // Live availability + reconnect snapshot refresh.
  const { connected } = useSessionSocket(
    session?.sessionId ?? null,
    session?.sessionToken ?? null,
    {
      onAvailabilityChange: (itemId, availability) => {
        setMenu((prev) =>
          prev
            ? {
                categories: prev.categories.map((c) => ({
                  ...c,
                  items: c.items.map((it) =>
                    it.id === itemId
                      ? { ...it, availability: availability as Availability }
                      : it,
                  ),
                })),
              }
            : prev,
        );
      },
      onReconnect: () => {
        if (session) void loadMenu(session.outletId); // re-trust the snapshot over WS state
      },
    },
  );

  if (!session) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-brand">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const categories = menu?.categories ?? [];

  return (
    <main className="min-h-[100dvh] bg-white pb-24">
      <header className="sticky top-0 z-20 border-b border-neutral-200 bg-white">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-neutral-900">
              {session.restaurantName}
            </h1>
            <p className="text-xs text-neutral-500">Table {session.tableNumber}</p>
          </div>
          <Link
            href={`${base}/cart`}
            aria-label="View cart"
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-xl"
          >
            🛒
            {totalCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand px-1 text-xs font-bold text-white">
                {totalCount}
              </span>
            )}
          </Link>
        </div>

        {categories.length > 0 && (
          <nav className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  sectionRefs.current[c.id]?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                className="whitespace-nowrap rounded-full border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700"
              >
                {c.name}
              </button>
            ))}
          </nav>
        )}

        {!connected && (
          <div className="bg-neutral-100 py-1 text-center text-[11px] text-neutral-500">
            Live updates paused — reconnecting…
          </div>
        )}
      </header>

      {loading ? (
        <>
          <MenuSkeleton />
          {slow && (
            <p className="px-4 pt-2 text-center text-sm text-neutral-500">
              Taking longer than usual…
            </p>
          )}
        </>
      ) : categories.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-20 text-center">
          <span className="text-4xl">🍽️</span>
          <p className="mt-3 text-base font-semibold text-neutral-900">Menu coming soon</p>
          <p className="mt-1 text-sm text-neutral-500">
            {session.restaurantName} hasn&apos;t published a menu yet.
          </p>
        </div>
      ) : (
        <div className="px-4">
          {categories.map((c) => (
            <section
              key={c.id}
              ref={(el) => {
                sectionRefs.current[c.id] = el;
              }}
              className="scroll-mt-32 pt-5"
            >
              <h2 className="mb-1 text-lg font-bold text-neutral-900">{c.name}</h2>
              {c.items.map((item) => (
                <MenuItemCard key={item.id} item={item} />
              ))}
            </section>
          ))}
        </div>
      )}

      {totalCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 p-4">
          <Link
            href={`${base}/cart`}
            className="mx-auto flex h-12 max-w-md items-center justify-center gap-2 rounded-xl bg-brand text-base font-semibold text-white shadow-lg"
          >
            View Cart · {totalCount} {totalCount === 1 ? "item" : "items"}
          </Link>
        </div>
      )}
    </main>
  );
}
