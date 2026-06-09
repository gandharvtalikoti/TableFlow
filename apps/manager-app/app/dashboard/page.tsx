"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSession, selectOutlet, logout, type AuthSession } from "../../lib/session";
import { Spinner } from "../../components/Spinner";

export default function DashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void getSession()
      .then((s) => {
        if (!s) {
          router.replace("/login");
          return;
        }
        setSession(s);
      })
      .finally(() => setLoading(false));
  }, [router]);

  async function onSwitchOutlet(outletId: string) {
    await selectOutlet(outletId);
    setSession((prev) => (prev ? { ...prev, selectedOutletId: outletId } : prev));
  }

  async function onLogout() {
    await logout();
    router.replace("/login");
  }

  if (loading || !session) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center text-brand">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const outlets = session.manager?.outlets ?? [];

  return (
    <main className="min-h-[100dvh] bg-neutral-50">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
        <div>
          <h1 className="text-lg font-bold text-brand">TableFlow Manager</h1>
          <p className="text-sm text-neutral-500">Hi, {session.manager?.name ?? "there"}</p>
        </div>
        <div className="flex items-center gap-3">
          {outlets.length > 1 && (
            <select
              value={session.selectedOutletId ?? ""}
              onChange={(e) => onSwitchOutlet(e.target.value)}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700"
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="p-6">
        <p className="text-sm text-neutral-500">
          Floor map and live orders load here.
        </p>
      </div>
    </main>
  );
}
