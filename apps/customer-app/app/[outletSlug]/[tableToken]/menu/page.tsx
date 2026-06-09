"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { fetchMenu, type MenuData, type Availability } from "../../../../lib/api";
import { loadSession, type SessionInfo } from "../../../../lib/session";
import { useCart } from "../../../../context/CartContext";
import { useSessionSocket } from "../../../../hooks/useSessionSocket";
import { MenuItemCard } from "../../../../components/MenuItemCard";
import { Spinner } from "../../../../components/Spinner";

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
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  // Require an active session.
  useEffect(() => {
    const s = loadSession(tableToken);
    if (!s) {
      router.replace(base);
      return;
    }
    setSession(s);
  }, [tableToken, base, router]);

  const loadMenu = useCallback(async (outletId: string) => {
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

  // Live availability updates.
  useSessionSocket(session?.sessionId ?? null, session?.sessionToken ?? null, {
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
      if (session) void loadMenu(session.outletId);
    },
  });

  if (loading || !session) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-brand">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const categories = menu?.categories ?? [];

  return (
    <main className="min-h-[100dvh] bg-white pb-24">
      {/* Top bar */}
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

        {/* Category pills */}
        {categories.length > 0 && (
          <nav className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  sectionRefs.current[c.id]?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  })
                }
                className="whitespace-nowrap rounded-full border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700"
              >
                {c.name}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Menu list */}
      <div className="px-4">
        {categories.length === 0 && (
          <p className="py-16 text-center text-sm text-neutral-500">
            The menu is being prepared. Please check back shortly.
          </p>
        )}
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

      {/* Floating View Cart */}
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
