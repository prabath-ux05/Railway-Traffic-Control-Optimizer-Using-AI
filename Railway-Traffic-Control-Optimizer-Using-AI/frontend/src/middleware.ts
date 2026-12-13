import { NextResponse, type NextRequest } from "next/server";

/**
 * Forwards /api/v1/* to the FastAPI backend and, when BACKEND_API_KEY is set, adds the X-Backend-Key header
 * server-side. The browser never sees the key. Without BACKEND_API_KEY (your own computer), the rewrite in
 * next.config.ts handles the forwarding as before.
 */
export function middleware(req: NextRequest) {
  const key = process.env.BACKEND_API_KEY?.trim();
  if (!key) return NextResponse.next();

  const backend = (process.env.BACKEND_URL || "http://127.0.0.1:8000").trim().replace(/\/+$/, "");
  const target = new URL(`${backend}${req.nextUrl.pathname}${req.nextUrl.search}`);
  const headers = new Headers(req.headers);
  headers.set("x-backend-key", key);
  return NextResponse.rewrite(target, { request: { headers } });
}

export const config = {
  matcher: "/api/v1/:path*",
};
