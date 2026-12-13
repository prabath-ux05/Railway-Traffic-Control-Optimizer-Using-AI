import type { NextRequest } from "next/server";

/**
 * Server-side proxy from the dashboard to the FastAPI backend.
 *
 * The browser only ever calls /api/v1/* on the dashboard's own address. This route forwards each call to
 * BACKEND_URL (Render in production, http://127.0.0.1:8000 on your computer), adds the X-Backend-Key header when
 * BACKEND_API_KEY is set, and sends the answer back. Both values are read when the request runs, so changing
 * them in Vercel only needs a redeploy, never a code change.
 *
 * Only a short list of headers is forwarded. In particular the browser's Host header is NOT passed on:
 * hosts like Render route by Host, and the dashboard's own host name would not reach the backend.
 *
 * If the backend can't be reached, the reply is a 502 with a JSON "detail" that says why, so opening
 * /api/v1/health on the deployed site shows the real problem.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Render's free plan can take up to about a minute to wake up, and a full solve can take several seconds.
export const maxDuration = 60;

const TIMEOUT_MS = 55_000;
const FORWARD_REQUEST_HEADERS = ["accept", "content-type", "accept-language", "cache-control"];
const FORWARD_RESPONSE_HEADERS = ["content-type", "cache-control"];

function backendBase(): string {
  return (process.env.BACKEND_URL || "http://127.0.0.1:8000").trim().replace(/\/+$/, "");
}

async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await ctx.params;
  const base = backendBase();
  const target = `${base}/api/v1/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  const key = process.env.BACKEND_API_KEY?.trim();
  if (key) headers.set("x-backend-key", key);

  const hasBody = !["GET", "HEAD"].includes(req.method);
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e: unknown) {
    const err = e as { name?: string; message?: string; cause?: { code?: string; message?: string } };
    const reason =
      err?.name === "TimeoutError"
        ? `no answer within ${TIMEOUT_MS / 1000} s (a sleeping Render service can take up to a minute to wake; try again)`
        : err?.cause?.code || err?.cause?.message || err?.message || "unknown error";
    const localDefault = !process.env.BACKEND_URL && process.env.VERCEL;
    return Response.json(
      {
        detail: localDefault
          ? "BACKEND_URL is not set on this deployment, so the dashboard is trying http://127.0.0.1:8000. Add BACKEND_URL (your Render address) in Vercel and redeploy."
          : `The dashboard couldn't reach the backend at ${base} (${reason}).`,
        proxy: { backend_url: base, backend_api_key_set: Boolean(key) },
      },
      { status: 502 },
    );
  }

  const outHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) outHeaders.set(name, value);
  }
  outHeaders.set("x-proxied-to", base);

  // Redirects or non-JSON error pages usually mean BACKEND_URL points at the wrong place (http instead of https,
  // a typo, or a path after the host). Say so instead of passing an HTML page to the dashboard.
  const type = upstream.headers.get("content-type") || "";
  if ((upstream.status >= 300 && upstream.status < 400) || (!upstream.ok && !type.includes("json"))) {
    const location = upstream.headers.get("location");
    return Response.json(
      {
        detail: `The backend at ${base} answered ${upstream.status}${location ? ` (redirect to ${location})` : ""} instead of the API. Check BACKEND_URL: it should be like https://your-service.onrender.com with no path and no trailing slash.`,
        proxy: { backend_url: base, backend_api_key_set: Boolean(key), upstream_status: upstream.status },
      },
      { status: 502, headers: outHeaders },
    );
  }

  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
