import { NextResponse } from "next/server";

const BACKEND = process.env.BACKEND_URL || "http://localhost:8000";

/** Proxy a GET request to the backend health path. Token is server-side only (never sent to browser). */
export async function proxyHealthGet(path: string): Promise<NextResponse> {
  const url = `${BACKEND}${path}`;
  const headers = new Headers();
  const token = process.env.PORTAL_PASSWORD;
  if (token) headers.set("X-Portal-Token", token);

  const res = await fetch(url, { headers });
  const contentType = res.headers.get("content-type") || "application/json";
  const body = await res.text();
  const nextRes = new NextResponse(body, { status: res.status });
  nextRes.headers.set("content-type", contentType);
  return nextRes;
}
