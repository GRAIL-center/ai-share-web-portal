import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PORTAL_COOKIE = "portal_ok";
const GATED = process.env.NEXT_PUBLIC_PORTAL_GATED === "true";

export function middleware(request: NextRequest) {
  if (!GATED) return NextResponse.next();

  const path = request.nextUrl.pathname;
  if (path === "/login" || path.startsWith("/api/login")) return NextResponse.next();
  if (path === "/health" || path.startsWith("/health/")) return NextResponse.next();

  const cookie = request.cookies.get(PORTAL_COOKIE);
  if (cookie?.value) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("from", path);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
