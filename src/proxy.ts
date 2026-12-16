// Optimistic check only: visitors with no session cookie go straight to /login. The real check (is
// the session valid, does the user have the right role?) happens in requireHr()/requireEmployee() in
// every page and action, because a cookie can be present but expired or revoked.
import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "oa_session"; // keep in sync with src/lib/auth.ts

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = new URL("/login", request.url);
  const { pathname, search } = request.nextUrl;
  if (pathname !== "/hr" && pathname !== "/me") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/hr/:path*", "/me/:path*"],
};
