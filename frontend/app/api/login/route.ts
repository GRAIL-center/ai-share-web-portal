import { NextRequest, NextResponse } from "next/server";

const PORTAL_COOKIE = "portal_ok";

export async function POST(request: NextRequest) {
  const password = process.env.PORTAL_PASSWORD;
  if (!password) {
    return NextResponse.json({ ok: true });
  }
  let body: { password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  if (body.password !== password) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PORTAL_COOKIE, "1", {
    httpOnly: true,
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
    sameSite: "lax",
  });
  return res;
}
