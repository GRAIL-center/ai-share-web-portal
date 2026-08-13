import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "./lib/supabase/middleware";

const PORTAL_COOKIE = "portal_ok";
const GATED = process.env.NEXT_PUBLIC_PORTAL_GATED === "true";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;

  if (GATED) {
    const isExempt =
      path === "/login" ||
      path.startsWith("/api/login") ||
      path === "/health" ||
      path.startsWith("/health/");
    if (!isExempt) {
      const cookie = request.cookies.get(PORTAL_COOKIE);
      if (!cookie?.value) {
        const loginUrl = new URL("/login", request.url);
        loginUrl.searchParams.set("from", path);
        return NextResponse.redirect(loginUrl);
      }
    }
  }

  // Unrelated to the portal password gate — keeps Supabase user sessions
  // (sign in/sign up) fresh on every request.
  return updateSupabaseSession(request, NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
