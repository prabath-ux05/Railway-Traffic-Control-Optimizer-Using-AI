import type { NextConfig } from "next";
import path from "path";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// Where the FastAPI backend lives. Locally it is http://127.0.0.1:8000.
// On Vercel, set BACKEND_URL to the Render URL (for example https://railsense-backend.onrender.com), then redeploy:
// rewrites are fixed at build time.
const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").trim().replace(/\/+$/, "");

const baseConfig: NextConfig = {
  // Pin the project root to this folder, so a package-lock.json in a parent folder (e.g. your user folder)
  // doesn't confuse Next.js file tracing.
  outputFileTracingRoot: path.join(__dirname),
  reactStrictMode: true,
  // Hide Next.js's development-only "N" tools badge; it is not part of the dashboard and never ships in production.
  devIndicators: false,
  async rewrites() {
    return [
      {
        // Only the FastAPI contract is proxied; /api/auth/* and /api/account/* are Next.js routes (sign-in).
        source: "/api/v1/:path*",
        destination: `${BACKEND_URL}/api/v1/:path*`,
      },
    ];
  },
};

// The dev server keeps its files in .next-dev so a production build (`npm run build`, which some tests run)
// can't overwrite them while the dashboard is open.
export default function nextConfig(phase: string): NextConfig {
  return { ...baseConfig, distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next" };
}
