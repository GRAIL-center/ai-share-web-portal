import { NextRequest } from "next/server";
import { proxyHealthGet } from "@/lib/health-proxy";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return proxyHealthGet("/health/schema");
}
