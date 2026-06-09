"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { selectOutlet, type ManagerInfo } from "../../lib/session";
import { Spinner } from "../../components/Spinner";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [manager, setManager] = useState<ManagerInfo | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Login failed");
        return;
      }
      const m = data.manager as ManagerInfo;
      if (m.outlets.length > 1) {
        setManager(m); // show outlet picker
      } else {
        router.replace("/dashboard");
      }
    } catch {
      setError("Couldn't reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function pickOutlet(outletId: string) {
    await selectOutlet(outletId);
    router.replace("/dashboard");
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-brand">TableFlow</h1>
          <p className="mt-1 text-sm text-neutral-500">Manager sign in</p>
        </div>

        {!manager ? (
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium text-neutral-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                className="w-full rounded-lg border border-neutral-300 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-brand/40"
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-medium text-neutral-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full rounded-lg border border-neutral-300 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-brand/40"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex h-12 items-center justify-center gap-2 rounded-lg bg-brand text-base font-semibold text-white disabled:opacity-70"
            >
              {submitting ? <Spinner /> : "Sign in"}
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-center text-sm font-medium text-neutral-700">
              Choose an outlet
            </p>
            {manager.outlets.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => pickOutlet(o.id)}
                className="flex h-12 items-center justify-center rounded-lg border border-neutral-300 bg-white text-base font-medium text-neutral-800 hover:border-brand"
              >
                {o.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
