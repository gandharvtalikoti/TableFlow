import { NextResponse } from "next/server";
import { cookies } from "next/headers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const TOKEN_COOKIE = "tf_mgr_token";
const MGR_COOKIE = "tf_mgr";
const OUTLET_COOKIE = "tf_outlet";
const ONE_DAY = 60 * 60 * 24;

const secure = process.env.NODE_ENV === "production";

/** POST: log in, set the httpOnly token cookie + readable manager/outlet cookies. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const upstream = await fetch(`${API_URL}/api/auth/manager/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await upstream.json().catch(() => null);
  if (!upstream.ok || !data?.success) {
    return NextResponse.json(
      { error: data?.error ?? "Login failed" },
      { status: upstream.status || 401 },
    );
  }

  const { token, manager } = data.data as {
    token: string;
    manager: { name: string; role: string; outlets: { id: string; name: string }[] };
  };

  const res = NextResponse.json({ manager });
  res.cookies.set(TOKEN_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: ONE_DAY,
  });
  res.cookies.set(MGR_COOKIE, JSON.stringify(manager), {
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: ONE_DAY,
  });
  const onlyOutlet = manager.outlets.length === 1 ? manager.outlets[0] : undefined;
  if (onlyOutlet) {
    res.cookies.set(OUTLET_COOKIE, onlyOutlet.id, {
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: ONE_DAY,
    });
  }
  return res;
}

/** GET: return the current session (incl. token so the client can open the WS). */
export async function GET() {
  const c = cookies();
  const token = c.get(TOKEN_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  let manager: unknown = null;
  try {
    manager = JSON.parse(c.get(MGR_COOKIE)?.value ?? "null");
  } catch {
    /* ignore */
  }
  return NextResponse.json({
    token,
    manager,
    selectedOutletId: c.get(OUTLET_COOKIE)?.value ?? null,
  });
}

/** PATCH: set the selected outlet. */
export async function PATCH(req: Request) {
  const { outletId } = (await req.json().catch(() => ({}))) as { outletId?: string };
  if (!outletId) return NextResponse.json({ error: "outletId required" }, { status: 400 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(OUTLET_COOKIE, outletId, { secure, sameSite: "lax", path: "/", maxAge: ONE_DAY });
  return res;
}

/** DELETE: log out. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  for (const name of [TOKEN_COOKIE, MGR_COOKIE, OUTLET_COOKIE]) {
    res.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  return res;
}
