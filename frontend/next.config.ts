import type { NextConfig } from "next";
import path from "path";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// Calls to /api/v1/* are forwarded to the FastAPI backend by src/app/api/v1/[...path]/route.ts,
// which reads BACKEND_URL and BACKEND_API_KEY when each request runs (see .env.local.example).

const baseConfig: NextConfig = {
  // Pin the project root to this folder, so a package-lock.json in a parent folder (e.g. your user folder)
  // doesn't confuse Next.js file tracing.
  outputFileTracingRoot: path.join(__dirname),
  reactStrictMode: true,
  // Hide Next.js's development-only "N" tools badge; it is not part of the dashboard and never ships in production.
  devIndicators: false,
};

// The dev server keeps its files in .next-dev so a production build (`npm run build`, which some tests run)
// can't overwrite them while the dashboard is open.
export default function nextConfig(phase: string): NextConfig {
  return { ...baseConfig, distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next" };
}
