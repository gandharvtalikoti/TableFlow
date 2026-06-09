import { NextResponse, type NextRequest } from "next/server";

/**
 * Protects /dashboard routes: redirects to /login when the manager token
 * cookie is absent. Decodes (does NOT verify) the JWT to forward the
 * managerId as a header — the API performs real verification.
 */
function decodeManagerId(token: string): string | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(json) as { managerId?: string };
    return payload.managerId ?? null;
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const token = req.cookies.get("tf_mgr_token")?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("from", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  const res = NextResponse.next();
  const managerId = decodeManagerId(token);
  if (managerId) res.headers.set("x-manager-id", managerId);
  return res;
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
