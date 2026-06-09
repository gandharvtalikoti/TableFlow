"use client";

export interface ManagerOutlet {
  id: string;
  name: string;
}
export interface ManagerInfo {
  name: string;
  role: string;
  outlets: ManagerOutlet[];
}
export interface AuthSession {
  token: string;
  manager: ManagerInfo | null;
  selectedOutletId: string | null;
}

/** Read the current session from the Next auth route (token comes from the httpOnly cookie). */
export async function getSession(): Promise<AuthSession | null> {
  const res = await fetch("/api/auth", { cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as AuthSession;
}

export async function selectOutlet(outletId: string): Promise<void> {
  await fetch("/api/auth", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ outletId }),
  });
}

export async function logout(): Promise<void> {
  await fetch("/api/auth", { method: "DELETE" });
}
