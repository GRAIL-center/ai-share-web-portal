import { NextRequest, NextResponse } from "next/server";

const BACKEND_RAW = process.env.BACKEND_URL || "http://localhost:8000";
const BACKEND = BACKEND_RAW.replace(/\/+$/, "").replace(/\/api$/, "");

export async function GET(
  request: NextRequest,
  context: { params: { path?: string[] } }
) {
  return proxy(request, context, "GET");
}

export async function POST(
  request: NextRequest,
  context: { params: { path?: string[] } }
) {
  return proxy(request, context, "POST");
}

export async function PUT(
  request: NextRequest,
  context: { params: { path?: string[] } }
) {
  return proxy(request, context, "PUT");
}

export async function DELETE(
  request: NextRequest,
  context: { params: { path?: string[] } }
) {
  return proxy(request, context, "DELETE");
}

async function proxy(
  request: NextRequest,
  { params }: { params: { path?: string[] } },
  method: string
) {
  const { path = [] } = params;
  const pathStr = path.length ? path.join("/") : "";
  const search = request.nextUrl.search;
  const url = `${BACKEND}/api/${pathStr}${search}`;
  console.info("[api-proxy] request", {
    method,
    incoming: request.nextUrl.pathname + search,
    backend: url,
  });

  const headers = new Headers(request.headers);
  headers.delete("host");
  const portalPassword = process.env.PORTAL_PASSWORD;
  if (portalPassword) {
    headers.set("X-Portal-Token", portalPassword);
  }

  let res: Response;
  try {
    const controller = new AbortController();
    // Cold Airtable warm-up can exceed 15s; keep proxy above client retry budget.
    const timeoutId = setTimeout(() => controller.abort(), 120_000);
    try {
      console.error("[api-proxy] attempting fetch to:", url);
      res = await fetch(url, {
        method,
        headers,
        body: method !== "GET" && method !== "HEAD" ? await request.text() : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    console.error("[api-proxy] network failure", { url, method, error });
    return NextResponse.json(
      { error: "Proxy request failed", backend_url: url },
      { status: 502 }
    );
  }

  const contentType = res.headers.get("content-type") || "";
  const body = await res.text();
  console.info("[api-proxy] response", {
    method,
    backend: url,
    status: res.status,
    contentType,
    bodyPreview: body.slice(0, 300),
  });
  const nextRes = new NextResponse(
    contentType.includes("application/json") ? body : body,
    { status: res.status }
  );
  nextRes.headers.set("content-type", contentType);
  const disposition = res.headers.get("content-disposition");
  if (disposition) nextRes.headers.set("content-disposition", disposition);
  return nextRes;
}
