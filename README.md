# Life Tracker

A zero-knowledge personal Life Operating System that visualizes life from birth to a configurable future horizon, with all sensitive records encrypted client-side in the browser.

> **Workspace note:** Local development lives at `C:\dev\PersonalLifeTracker` (outside OneDrive to avoid `node_modules` sync/lock issues), preserving the `origin` remote `https://github.com/Aman250701/life-tracker.git`.

## Stack (Free-Tier Hosting, Zero 7-Day Pauses)

- **Frontend:** React + Vite + TypeScript + Tailwind CSS (`apps/web`) — deployed on **Vercel**
- **Backend:** Node.js + NestJS + TypeScript (`apps/api`) — deployed on **Render**
- **Database:** **NeonDB Postgres** (Free Tier, 1 GB storage, auto-wakes in ~1s) via **Prisma ORM**
- **Auth:** Self-managed NestJS auth (username + password now, OAuth2 PKCE linking ready for later) — implemented in **M1**
- **Crypto:** Browser-side zero-knowledge envelope encryption (`packages/crypto`, Argon2id + HKDF + AES-256-GCM + bound AAD) — implemented in **M1**
- **Defaults:** `INR` currency, `metric` units, `birthday_52` life grid mode, RAM-only vault key

## Architecture

See [docs/architecture.md](./docs/architecture.md) for the full system architecture, database schema, `/api/v1` contracts, navigation map, STRIDE threat model, and milestone plan (`M0`–`M10`).

## Local Setup

```bash
npm install
cp .env.example .env
# Fill DATABASE_URL and DIRECT_URL with your NeonDB dev branch URLs (or start Docker Postgres below)
# docker compose up -d
npm run prisma:generate
npm run prisma:validate
```

Run both services in separate terminals:

```bash
npm run dev:api   # http://localhost:4000/api/v1/health
npm run dev:web   # http://localhost:5173
```

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Deployment Blueprint

1. **NeonDB:** Create a project, copy the **pooled** URL to `DATABASE_URL` and **direct** URL to `DIRECT_URL`.
2. **Render:** Connect this repo using [`render.yaml`](./render.yaml). Set `DATABASE_URL`, `DIRECT_URL`, and `CORS_ORIGINS` (your Vercel URL). Health check: `/api/v1/health`.
3. **Vercel:** Import this repo with Root Directory set to `apps/web`. Security headers and SPA rewrites are configured in [`apps/web/vercel.json`](./apps/web/vercel.json). Set `VITE_API_BASE_URL` to `https://<your-render-service>.onrender.com/api/v1`.
