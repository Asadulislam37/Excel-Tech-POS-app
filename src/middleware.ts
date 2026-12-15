import { NextRequest, NextResponse } from "next/server";
import { PLATFORM_COOKIE, PLATFORM_ROLE, SESSION_COOKIE, verifySession } from "@/lib/session";

// Paths reachable without signing in: the auth pages/APIs and the public shop.
const PUBLIC_PREFIXES = ["/login", "/signup", "/forgot-password", "/reset-password", "/api/auth", "/shop", "/api/shop", "/api/webhook", "/api/cron", "/api/track", "/api/public"];

function isPublic(pathname: string) {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/") || pathname.startsWith(p + "?"));
}

const SHOP_COOKIE = "et_shop"; // which shop's online store a visitor last opened

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // A shop's public online store: /store/<shop-name>[/…] shows the normal store pages for that shop.
  const store = /^\/store\/([a-z0-9][a-z0-9-]*)(\/.*)?$/.exec(pathname);
  if (store) {
    const res = NextResponse.rewrite(new URL(`/shop${store[2] ?? ""}${req.nextUrl.search}`, req.url));
    res.cookies.set(SHOP_COOKIE, store[1], { path: "/", sameSite: "lax", maxAge: 30 * 86400 });
    return res;
  }

  // The platform area (shop list, support) has its own sign-in, separate from any shop's.
  if (pathname === "/platform" || pathname.startsWith("/platform/") || pathname.startsWith("/api/platform/")) {
    const staff = await verifySession(req.cookies.get(PLATFORM_COOKIE)?.value);
    const signedIn = staff?.role === PLATFORM_ROLE;
    const loginPath = pathname === "/platform/login" || pathname === "/api/platform/login";
    if (loginPath) {
      if (signedIn && pathname === "/platform/login") return NextResponse.redirect(new URL("/platform", req.url));
      return NextResponse.next();
    }
    if (!signedIn) {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
      return NextResponse.redirect(new URL("/platform/login", req.url));
    }
    return NextResponse.next();
  }

  // A shop session must name its shop (older cookies from before shops existed are asked to sign in again).
  const raw = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const session = raw?.tid && raw.role !== PLATFORM_ROLE ? raw : null;

  // Signed-in users shouldn't see the auth pages.
  if (session && (pathname === "/login" || pathname === "/signup")) {
    return NextResponse.redirect(new URL("/", req.url));
  }

  if (isPublic(pathname)) return NextResponse.next();

  // Everything else needs a valid session.
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

// Run on everything except Next internals and static files (public/ assets like
// public/ files must load without an auth redirect).
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|js|css|txt|map|woff2?)$).*)"],
};
