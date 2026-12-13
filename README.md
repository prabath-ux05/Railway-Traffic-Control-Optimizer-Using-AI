<div align="center">

# 🚆 RailSense AI

### AI-Assisted Railway Traffic Optimization & Real-Time Decision Support
#### Digital Twin Simulation + Constraint-Based Scheduling for Southern Railway's Chennai Division

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20Dashboard-8b5cf6?style=for-the-badge&logo=vercel&logoColor=white)](https://railway-traffic-control-optimizer-u.vercel.app)
[![API Docs](https://img.shields.io/badge/API-Swagger%20Docs-46e3b7?style=for-the-badge&logo=render&logoColor=white)](https://railsense-backend-0skn.onrender.com/docs)
[![CICT 2026](https://img.shields.io/badge/Paper-CICT%202026%20Accepted-2563eb?style=for-the-badge&logo=googlescholar&logoColor=white)](docs/PAPER_ALIGNMENT.md)
[![Python](https://img.shields.io/badge/Python-3.12%20%7C%203.13-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Frontend-Next.js%2015%20%C2%B7%20React%2019-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![OR-Tools](https://img.shields.io/badge/Solver-OR--Tools%20CP--SAT-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://developers.google.com/optimization)
[![Tests](https://img.shields.io/badge/Tests-700%2B%20passing-10b981?style=for-the-badge&logo=pytest&logoColor=white)](#-testing--reproducing-the-paper)

**See every train as it runs, catch clashes before they become delays, and get clear, explained suggestions for a smoother timetable.**
**The controller stays in charge: nothing changes until a human approves it.**

[Live demo](#-live-demo) · [Features](#-key-features) · [Screenshots](#%EF%B8%8F-screenshots) · [Architecture](#%EF%B8%8F-architecture) · [Results](#-research-results-cict-2026) · [Quick start](#-quick-start) · [Deploy](#%EF%B8%8F-deploying-online-render--vercel--supabase) · [API](#-api-reference) · [Tests](#-testing--reproducing-the-paper)

<img src="docs/screenshots/network.png" alt="RailSense AI live network view" width="100%">

</div>

---

## 🌐 Live Demo

| | Link |
|:--|:--|
| 🖥️ **Dashboard** | **<https://railway-traffic-control-optimizer-u.vercel.app>** |
| 📘 **API docs (Swagger)** | <https://railsense-backend-0skn.onrender.com/docs> |
| 💓 **Health check** | <https://railsense-backend-0skn.onrender.com/api/v1/health> |

> ⏳ The backend runs on Render's free plan, which sleeps after about 15 minutes without visitors. If the dashboard says the backend isn't reachable, open the health check link, wait up to a minute for it to show `"status": "healthy"`, then reload the dashboard.

Hosted on **Vercel** (Next.js frontend), **Render** (FastAPI + CP-SAT backend) and **Supabase** (Postgres for sign-up accounts). Sign-in is optional: you can use every page as a guest.

---

## 📌 Overview

Railway traffic control is hard because many trains share the same tracks, platforms and junctions. One late train can push delays across a whole division. **RailSense AI** is a decision-support prototype that builds a **digital twin** of the Chennai Division, simulates every train minute by minute, **detects conflicts** before they happen, and uses **Google OR-Tools CP-SAT** to propose a better, conflict-free train order. Every proposal comes with a plain-language explanation, and the section controller accepts or rejects it.

The work is published as a research paper accepted at **CICT 2026** (IIITDM Kurnool):

> *AI-Assisted Railway Traffic Optimization and Real-Time Decision Support Using Digital Twin Simulation and Constraint-Based Scheduling*

### How a decision is made

```mermaid
flowchart LR
    A["🗺️ Digital twin<br/>30 stations · 354 track sections<br/>7 corridors · 40 services"] --> B["⚠️ Conflict detection<br/>track · headway · junction<br/>incompatible movements"]
    B --> C["📋 Feasible FIFO<br/>same-rules baseline"]
    C --> D["🧠 CP-SAT optimiser<br/>priority-weighted,<br/>conflict-free schedule"]
    D --> E["👤 Controller decides<br/>accept or reject<br/>an explained proposal"]
```

---

## ✨ Key Features

| | Feature | What it does |
|:-:|:--|:--|
| 🗺️ | **Live network digital twin** | Interactive map of 7 corridors (West, North, South, MRTS, Beach–North Bypass, PTMS, Cross line) with trains moving in real time at 1× to 60× speed. |
| ⚠️ | **Conflict detection** | Finds track-section, headway, junction and incompatible-movement conflicts as trains move. |
| 🧠 | **CP-SAT optimisation** | Solves a whole 6-hour shift with Google OR-Tools CP-SAT and compares it train by train with a FIFO plan that follows the same safety rules. Typical solve time is well under a second. |
| 🧪 | **What-If studio** | Build disruptions (late departures, speed restrictions, blocked sections, dwell spikes), evaluate them safely, compare scenarios, and push one to the live network only when you choose. |
| 💬 | **Explainable recommendations** | Each proposal says what changes, for which train, and why (priority, root cause, delay propagation). |
| 📄 | **Shift hand-over export** | Time-distance control chart (Marey chart), train register and decisions, downloadable as PDF or CSV. |
| 📡 | **Live updates** | The dashboard refreshes the simulation state and disruptions every few seconds. The backend also offers a Server-Sent Events stream (/api/v1/simulation/stream) for other clients. |
| 🔐 | **Optional sign-in** | Username/password or Google sign-in via NextAuth. The dashboard also works without signing in. |
| ✅ | **Research-grade verification** | A large pytest suite plus scripts that re-compute every number printed in the paper. |

---

## 🖼️ Screenshots

<table>
  <tr>
    <td width="50%"><b>Home</b><br><img src="docs/screenshots/home.png" alt="Home"></td>
    <td width="50%"><b>Live network</b><br><img src="docs/screenshots/network.png" alt="Network"></td>
  </tr>
  <tr>
    <td><b>Optimizer: FIFO vs CP-SAT</b><br><img src="docs/screenshots/optimizer.png" alt="Optimizer"></td>
    <td><b>What-If studio</b><br><img src="docs/screenshots/what-if.png" alt="What-If"></td>
  </tr>
  <tr>
    <td><b>Shift hand-over export</b><br><img src="docs/screenshots/export.png" alt="Export"></td>
    <td><b>Sign in (optional)</b><br><img src="docs/screenshots/login.png" alt="Login"></td>
  </tr>
</table>

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph Client["Next.js 15 dashboard · :3000"]
        UI["Home · Network · Optimizer · What-If · Export · Settings"]
        Poll["Live state polling"]
    end

    subgraph Backend["FastAPI backend · :8000"]
        Router["REST routers + SSE stream (/api/v1/*)"]
        Engine["LiveSimulationEngine<br/>(background event loop)"]
        State["SimulationStateManager<br/>(runtime/ state)"]
        DSS["Decision support<br/>(explainable recommendations)"]
    end

    subgraph Opt["Optimisation core"]
        CPSAT["Google OR-Tools CP-SAT"]
        FIFO["Same-rules FIFO baseline"]
        Obj["Priority-weighted delay objective"]
    end

    subgraph Data["Master datasets (read-only, SHA-256 checked)"]
        D1["stations · platforms · junctions · routes"]
        D2["354 track sections"]
        D3["services · trains · timetable"]
    end

    UI -->|"/api/v1 (proxied by Next.js)"| Router
    Router --> Engine --> State
    Poll -->|"/simulation/state · /simulation/events"| Router
    Router -->|"trains · conflicts · proposals"| UI
    State --> DSS --> CPSAT
    CPSAT --> Obj
    FIFO -.->|baseline| CPSAT
    CPSAT -.-> Data
```

### Project structure

```text
Railway-Traffic-Control-Optimizer-Using-AI/
├── backend/app/          FastAPI app: main.py (entry), api.py (routes), runtime_engine.py, pipeline.py, schemas.py
├── simulation/           Discrete-event simulator, network model, conflict detection, state manager
├── optimization/         CP-SAT model, objective, scheduler, solver, scenarios
├── decision_support/     Explainable advisor, recommendation refinement, what-if comparison
├── evaluation/           Experiment framework, scalability, severity, comparative and bottleneck analytics
├── data/                 Master datasets (infrastructure, track_sections, trains) + evaluation results
├── frontend/             Next.js 15 + React 19 + Tailwind dashboard (RailSense AI)
├── scripts/              Paper reproduction and API smoke-test scripts
├── tests/                pytest suite (unit, integration, end-to-end, paper checks)
├── docs/                 API contract, paper alignment, UI hand-off, screenshots
├── render.yaml           Render blueprint for the backend
├── pytest.ini            Test settings (import path, test folder)
└── requirements.txt      Pinned Python dependencies
```

---

## 📊 Research Results (CICT 2026)

CP-SAT is compared with a **same-rules FIFO baseline**: the first-in, first-out train order at every shared resource, timed under the same running-time, dwell, headway and precedence rules as CP-SAT. So any saving comes from a better train order, not from looser rules.

| Metric | Result |
|:--|:--:|
| Experiments | **45** (44 feasible, 1 infeasibility boundary) |
| Mean cumulative delay, FIFO → CP-SAT | **316.07 → 314.39 min** |
| Mean delay reduction | **1.68 min** (95% CI 0.18–3.18 min, Wilcoxon p = 0.004) |
| Maximum reduction | **28.0 min** (40-service compound disruption) |
| Maximum relative reduction | **2.16%** (mild speed restriction) |
| CP-SAT worse / equal / better than FIFO | **0 / 35 / 9** |
| Modelled conflicts resolved | **38 / 38** (100%) |
| Solver time, mean / max | **0.138 s / 0.336 s** |

Every number above is re-computed by `python scripts/reproduce_corrected_paper.py`. The full mapping from each paper section to code and data is in [docs/PAPER_ALIGNMENT.md](docs/PAPER_ALIGNMENT.md).

---

## 🚀 Quick Start

### Prerequisites

| Tool | Version |
|:--|:--|
| Python | 3.12 or 3.13 (64-bit) |
| Node.js | 18.18+ (20 or 22 LTS recommended) with npm |

> Run every command from the **project root folder** (the folder that contains `requirements.txt`) unless it says `cd frontend`.

### 1. Backend (FastAPI · port 8000)

**Windows (PowerShell / Antigravity terminal)**
```powershell
python -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass   # lets the activate script run in this terminal
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

**macOS / Linux**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

Check it: <http://localhost:8000/api/v1/health> · Swagger docs: <http://localhost:8000/docs>

### 2. Frontend (Next.js · port 3000), in a second terminal

**Windows (PowerShell / Antigravity terminal)**
```powershell
cd frontend
Copy-Item .env.local.example .env.local
npm ci
npm run dev
```

**macOS / Linux**
```bash
cd frontend
cp .env.local.example .env.local
npm ci
npm run dev
```

Open the dashboard: **<http://localhost:3000>**

The frontend forwards every `/api/v1/*` call to the backend on port 8000, so start the backend first.

### 3. Optional: sign-in settings

`frontend/.env.local` holds the frontend settings. Set `NEXTAUTH_SECRET` to any long random string (generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). The dashboard works without signing in.

- **Username / email + password:** works out of the box. On your computer, accounts are saved (hashed) in `frontend/.data/users.json`. If `DATABASE_URL` is set, they go to Postgres (Supabase) instead.
- **Google:** the "Continue with Google" button only appears when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are both set, so there is never a broken button. Setup steps: [frontend/GOOGLE_SIGN_IN.md](frontend/GOOGLE_SIGN_IN.md).

### Troubleshooting

| Problem | Fix |
|:--|:--|
| `Activate.ps1 cannot be loaded because running scripts is disabled` | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` first (it only affects the current terminal). |
| `npm warn EBADENGINE ... npm >=11` | Only a warning. It installs and runs fine with npm 10. |
| Dashboard shows no data or a network error | Make sure the backend terminal is still running on port 8000. |
| Port 3000 or 8000 already in use | Stop the other program, or run `npm run dev -- -p 3001`. If you move the backend off port 8000, set `BACKEND_URL` in `frontend/.env.local`. |
| `python` not found on Windows | Install Python from python.org and tick "Add python.exe to PATH", or use `py -3.13 -m venv .venv`. |

---

## ☁️ Deploying Online (Render + Vercel + Supabase)

This is how the [live demo](#-live-demo) is deployed. To deploy your own copy, follow the steps below and replace `<your-backend>` and `<your-app>` with your own Render and Vercel names.

```mermaid
flowchart LR
    U["👤 Browser"] --> V["▲ Vercel<br/>Next.js frontend"]
    V -->|"/api/v1/* (server-side proxy)"| R["Render<br/>FastAPI backend"]
    V -->|"sign-up accounts"| S["Supabase<br/>Postgres"]
    V -.->|"optional"| G["Google sign-in"]
```

| Part | Host | Why |
|:--|:--|:--|
| Backend (FastAPI + CP-SAT) | **Render** (free web service) | Runs the Python simulation and optimiser. No database needed: datasets ship with the code, and live simulation state is rebuilt on start. |
| Frontend (Next.js) | **Vercel** | Serves the dashboard and forwards `/api/v1/*` to Render, so the browser never calls Render directly. |
| Accounts | **Supabase** (free Postgres) | Only for username/password sign-up. Vercel can't keep files, so accounts need a database there. Guest mode and Google sign-in don't need it. |

### Step 1: Backend on Render

1. Push this project to GitHub.
2. In Render, choose **New → Blueprint** and pick the repository. Render reads [`render.yaml`](render.yaml) and creates `railsense-backend`.
   *(Or create a **Web Service** by hand: Runtime Python, Build `pip install -r requirements.txt`, Start `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`, Health check `/api/v1/health`, env `PYTHON_VERSION=3.13.4`, `CPSAT_NUM_WORKERS=1` and `BACKEND_API_KEY=<a long random string>`.)*
3. When it is live, open `https://<your-backend>.onrender.com/api/v1/health` and check it says `healthy`.
4. Open the service's Environment tab and copy the value of `BACKEND_API_KEY` (Render generated it). You need it in Step 3.

> **Memory:** the free plan has 512 MB. With the default 8 CP-SAT threads a solve peaks above 1 GB and Render restarts the service, which shows up in the dashboard as "backend isn't reachable". `CPSAT_NUM_WORKERS=1` keeps it near 330 MB with identical results.

> The free Render plan sleeps after about 15 minutes without traffic. The first request after that takes up to a minute. Open the health URL once before a demo to wake it.

### Step 2: Database on Supabase (for sign-up accounts)

1. Create a project at [supabase.com](https://supabase.com).
2. Click **Connect** and copy the **Transaction pooler** connection string (port `6543`). Replace `[YOUR-PASSWORD]` with your database password.
3. Use it as `DATABASE_URL` in Step 3. The `railsense_users` table is created automatically on the first sign-up. Passwords are stored as salted scrypt hashes, never in plain text.

### Step 3: Frontend on Vercel

1. In Vercel, **Add New → Project**, import the repository, and set **Root Directory** to `frontend`. Vercel detects Next.js.
2. Add these **Environment Variables** before the first deploy:

| Name | Value | Required |
|:--|:--|:-:|
| `BACKEND_URL` | `https://<your-backend>.onrender.com` (no trailing slash) | ✅ |
| `BACKEND_API_KEY` | the same value as on Render (Step 1) | ✅ |
| `NEXTAUTH_SECRET` | any long random string | ✅ |
| `NEXTAUTH_URL` | `https://<your-app>.vercel.app` | ✅ |
| `DATABASE_URL` | Supabase connection string from Step 2 | for sign-up |
| `GOOGLE_CLIENT_ID` | from Google Cloud Console | optional |
| `GOOGLE_CLIENT_SECRET` | from Google Cloud Console | optional |

3. Deploy. If you change `BACKEND_URL` or `BACKEND_API_KEY` later, redeploy so the new value is used.
4. Check the connection: open `https://<your-app>.vercel.app/api/v1/health`. It should show the backend's healthy JSON. If not, the JSON `detail` says why (wrong `BACKEND_URL`, backend asleep, and so on).

### Step 4: Connect the two

In Render, set `CORS_ALLOWED_ORIGINS` to your Vercel address, e.g. `https://<your-app>.vercel.app` (comma-separate several). Requests go through Vercel's proxy, so this is a safety setting rather than something the dashboard needs.

How the backend is protected: with `BACKEND_API_KEY` set, `POST`/`PUT`/`PATCH`/`DELETE` requests under `/api/v1` must include the `X-Backend-Key` header. The dashboard's server-side proxy (`frontend/src/app/api/v1/[...path]/route.ts`) adds the header so the key never reaches the browser. `GET` requests, the health check and `/docs` stay open, and locally you leave `BACKEND_API_KEY` unset.

### Step 5 (optional, any time later): Google sign-in

In Google Cloud Console, add `https://<your-app>.vercel.app` as an authorised JavaScript origin and `https://<your-app>.vercel.app/api/auth/callback/google` as an authorised redirect URI. Then add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel and redeploy. The Google button appears by itself. Full steps: [frontend/GOOGLE_SIGN_IN.md](frontend/GOOGLE_SIGN_IN.md).

### All environment variables

| Where | Name | Default | Purpose |
|:--|:--|:--|:--|
| Backend | `BACKEND_API_KEY` | none (open) | Shared secret for `POST`/`PUT`/`PATCH`/`DELETE` |
| Backend | `OPTIMIZE_CACHE_SIZE` | `8` | How many recent `/optimize` answers to keep in memory (`0` turns the cache off) |
| Backend | `CPSAT_NUM_WORKERS` | `8` | CP-SAT search threads. Use `1` on 512 MB servers |
| Backend | `CORS_ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Allowed browser origins |
| Backend | `PYTHON_VERSION` (Render only) | none | Python version Render installs |
| Backend | `RAILWAY_RUNTIME_DIR` | `<project root>/runtime` | Folder for live simulation state |
| Backend | `ENABLE_PLATFORM_CONFLICTS` | `0` | Adds platform conflicts to the solver (off to match the paper) |
| Backend | `DATASET_SNAPSHOT_DATE` | none | Date label in dataset provenance |
| Frontend | `BACKEND_URL` | `http://127.0.0.1:8000` | Where the dashboard's `/api/v1/*` proxy forwards to (read at request time) |
| Frontend | `BACKEND_API_KEY` | none | Sent to the backend as `X-Backend-Key`, server-side only |
| Frontend | `NEXTAUTH_SECRET` / `NEXTAUTH_URL` | none | Sign-in sessions |
| Frontend | `DATABASE_URL` | none (uses local file) | Postgres for accounts |
| Frontend | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | none (button hidden) | Google sign-in |

---

## 🔌 API Reference

All endpoints are under `/api/v1`. Interactive docs are at <http://localhost:8000/docs>.

| Method | Endpoint | Description |
|:-:|:--|:--|
| `GET` | `/health` | Service health, dataset integrity summary, current IST time |
| `GET` | `/network` | Full topology: stations, corridors, track sections, services |
| `POST` | `/simulate` | Run an ad-hoc simulation |
| `POST` | `/optimize` | Solve a shift with CP-SAT and compare with FIFO |
| `POST` | `/what-if` | Evaluate a disruption scenario (FIFO vs CP-SAT) |
| `GET` | `/analytics` | Research analytics and evaluation results |
| `GET` | `/simulation/state` | Current live simulation state |
| `POST` | `/simulation/control` | Play / pause, speed (1×–60×), seek |
| `POST` | `/simulation/reset` | Reset the live simulation |
| `GET` `POST` | `/simulation/events` | List or inject disruptions |
| `DELETE` | `/simulation/events/{event_id}` | Remove a disruption |
| `GET` | `/simulation/stream` | **Server-Sent Events**: ticks, conflicts, proposals |
| `POST` | `/simulation/reoptimize` | Generate a re-optimisation proposal |
| `POST` | `/simulation/proposals/{id}/accept` | Controller accepts a proposal |
| `POST` | `/simulation/proposals/{id}/reject` | Controller rejects a proposal |

Full request and response schemas: [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

---

## 🧪 Testing & Reproducing the Paper

With the backend virtual environment active, from the project root:

```bash
# Full test suite (plain pytest -q works too; pytest.ini sets the import path)
python -m pytest -q

# Re-compute every number in the camera-ready paper (same-rules FIFO baseline)
python scripts/reproduce_corrected_paper.py

# Quick API smoke test (no server needed)
python scripts/smoke_test_api.py
```

A few frontend tests run `next build`, so run `npm ci` in `frontend/` first; otherwise they are skipped.

---

## 🗂️ Data

The network model is based on Southern Railway (Chennai Division) published timetables and infrastructure records.

| Folder | Contents |
|:--|:--|
| `data/infrastructure/` | 30 stations, 14 platforms, 7 junctions, 24 routes |
| `data/track_sections/` | 354 track sections across the modelled corridors |
| `data/trains/` | Service definitions, train identities and the published timetable |
| `data/evaluation/` | Stored experiment results used by the paper and the dashboard |

40 services are active. 7 services without published timetable evidence are kept in the data but marked inactive. Master datasets are read-only and protected by SHA-256 checks in the tests; everything the live simulation changes is written to `runtime/`.

---

## 🛠️ Tech Stack

**Backend:** Python · FastAPI · Uvicorn · Pydantic · Google OR-Tools (CP-SAT) · NumPy · pandas
**Frontend:** Next.js 15 · React 19 · TypeScript · Tailwind CSS · NextAuth · jsPDF · Lucide icons
**Deployment:** Render (backend) · Vercel (frontend) · Supabase Postgres (accounts)
**Testing:** pytest · httpx

---

## 👥 Authors

**Prabath D**, **Subendra S S**, **R. Sai Padmini** and **S. Lalitha** (Associate Professor)
Department of Computer Science and Engineering (AI & ML), Vel Tech Rangarajan Dr. Sagunthala R&D Institute of Science and Technology, Chennai, India.

## 🙏 Acknowledgements

Network and timetable reference data are based on public information from Southern Railway, Chennai Division. This is a research prototype evaluated in simulation; it is not connected to any live railway system.

<div align="center">

⭐ If you find this project useful, please star the repository.

</div>
