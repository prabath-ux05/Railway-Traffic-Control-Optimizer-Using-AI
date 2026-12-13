"""
backend/app/main.py
~~~~~~~~~~~~~~~~~~~
Main entry point for the Railway Traffic Optimization & Decision Support FastAPI service.

Mounts operational and live simulation endpoints:
- /api/v1/health
- /api/v1/network
- /api/v1/simulate
- /api/v1/optimize
- /api/v1/what-if
- /api/v1/simulation/state
- /api/v1/simulation/control
- /api/v1/simulation/reset
- /api/v1/simulation/stream (SSE)
- /api/v1/simulation/events
- /api/v1/simulation/reoptimize
- /api/v1/simulation/proposals

SECURITY & AUTHENTICATION NOTICE:
--------------------------------
This API operates without authentication or role-based access control (RBAC). It is designed
for deployment within a trusted operations intranet or local development environment. When BACKEND_API_KEY is set (recommended for any public deployment such as Render), the state-mutating and solver endpoints below require the X-Backend-Key header (see require_backend_key further down).
There is currently no user authentication, token verification, or request signing.
The following state-mutating endpoints can modify the running simulation, inject or remove
disruptions, or apply re-optimized schedules without authentication:
- POST   /api/v1/simulation/control (alters playback state, speed, target minute)
- POST   /api/v1/simulation/reset (resets clock and simulation state to origin)
- POST   /api/v1/simulation/events (injects active track or speed disruption events)
- DELETE /api/v1/simulation/events/{event_id} (cancels/removes disruption events)
- POST   /api/v1/simulation/reoptimize (generates re-optimization dispatch proposals)
- POST   /api/v1/simulation/proposals/{proposal_id}/accept (mutates authoritative schedule)
- POST   /api/v1/simulation/proposals/{proposal_id}/reject (discards dispatch proposal)
- POST   /api/v1/simulate (executes ad-hoc simulation runs)
"""

import hmac
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from backend.app.api import router as api_router
from backend.app.runtime_engine import get_live_engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize LiveSimulationEngine and start background loop (always running, idle when paused)
    engine = get_live_engine()
    engine.start_background_loop()
    try:
        yield
    finally:
        # Shutdown: Gracefully stop background loop if active
        await engine.stop_background_loop()


app = FastAPI(
    title="Railway Traffic Optimization & Digital Twin Decision Support API",
    description="Operational backend exposing real-time simulation, CP-SAT timetable optimization, and explainable decision support directives for Chennai Division railway traffic controllers.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Configure CORS restricted to configured frontend origins (defaults to local Next.js frontend)
# Note: allow_credentials is intentionally omitted/False as no cookies or session credentials are used.
cors_origins_env = os.environ.get("CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [origin.strip() for origin in cors_origins_env.split(",") if origin.strip()]

# Compress larger JSON replies (an /optimize answer is about 2 MB, about 110 KB gzipped).
app.add_middleware(GZipMiddleware, minimum_size=1024)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Optional shared-secret protection for requests that change state or run the solver.
# When BACKEND_API_KEY is set (e.g. on Render), every POST/PUT/PATCH/DELETE under /api/v1 must carry the header
# X-Backend-Key with the same value. The Next.js frontend adds it server-side (frontend/src/app/api/v1/[...path]/route.ts), so the
# browser never sees the key. Reads (GET), the health check and the docs stay open. When the variable is unset
# (running on your own computer), nothing changes.
BACKEND_API_KEY = os.environ.get("BACKEND_API_KEY", "").strip()
PROTECTED_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@app.middleware("http")
async def require_backend_key(request: Request, call_next):
    if BACKEND_API_KEY and request.method in PROTECTED_METHODS and request.url.path.startswith("/api/v1/"):
        supplied = request.headers.get("x-backend-key", "")
        if not hmac.compare_digest(supplied.encode(), BACKEND_API_KEY.encode()):
            return JSONResponse(status_code=401, content={"detail": "Missing or invalid X-Backend-Key header."})
    return await call_next(request)


# Mount operational API router
app.include_router(api_router)


@app.get("/", tags=["System"])
def root_info():
    return {
        "service": "Railway Traffic Optimization & Decision Support API",
        "version": "1.0.0",
        "status": "operational",
        "docs": "/docs",
        "endpoints": {
            "health": "/api/v1/health",
            "network": "/api/v1/network",
            "simulate": "/api/v1/simulate",
            "optimize": "/api/v1/optimize",
            "what_if": "/api/v1/what-if",
        },
    }


def main():
    import uvicorn
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)


if __name__ == "__main__":
    main()
