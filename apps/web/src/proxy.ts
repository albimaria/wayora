import { NextResponse, type NextRequest } from "next/server";

/**
 * Route protection. Uses the non-sensitive `wayora_signed_in` hint cookie only to
 * redirect early; the API still checks the real session on every request.
 */
const SIGNED_IN_COOKIE = "wayora_signed_in";
const AUTH_PAGES = ["/login", "/signup"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.has(SIGNED_IN_COOKIE);

  if (AUTH_PAGES.includes(pathname)) {
    return signedIn ? NextResponse.redirect(new URL("/dashboard", request.url)) : NextResponse.next();
  }

  if (!signedIn) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/journeys/:path*", "/places/:path*", "/account/:path*", "/login", "/signup"],
};
