# Mini Myths Community — Production Platform

Production-ready Community platform for **Mini Myths**, built with React 19, TypeScript, Vite, TanStack Query, Zod, i18next, Fastify 5, PostgreSQL 17, Blender 3D asset rendering, AWS Amplify Gen 3 / SAM IaC, and UniWebView 6 Unity integration.

> The original local proof-of-concept has been preserved unmodified under `legacy-poc/` (and on `main` until staging verification is approved).

## Workspace Structure
- `apps/community`: Player-facing fullscreen WebView app (News, Creators, Events).
- `apps/liveops`: Private MFA-protected Staff LiveOps Administration Portal.
- `packages/contracts`: Shared Zod v4 schemas, bridge contracts, and OpenAPI 3.1 generator (`docs/openapi.v1.json`).
- `packages/design-tokens` & `packages/ui`: Reusable Supercell / Clash-Mini style toy UI system, self-hosted WOFF2 fonts, and lazy Rive/Web Audio feedback.
- `packages/unity-bridge`: Versioned UniWebView 6 Channel + fallback bridge with origin validation.
- `packages/localization`: i18next + Intl formatting (`en`, `es`, `ta`, `hi`, `ar` RTL).
- `packages/api-client`: Typed TanStack Query hooks + offline read-only cache.
- `backend/api` & `backend/jobs`: Modular Fastify 5 REST API, AWS Lambda adapter, PostgreSQL 17 migrations, and EventBridge scheduled jobs.
- `unity-integration`: Production C# UniWebView 6 controllers, editor builder, and Unity Test Framework tests.
- `assets/blender` & `assets/optimize.mjs`: Headless Blender 4.0.2 3D asset pipeline outputting optimized WebP, AVIF, and PNG assets.
- `infrastructure/`: AWS SAM template (`aws-sam/template.yaml`) and PostgreSQL backup/restore verification script.

## Quick Local Development
```bash
# 1. Start PostgreSQL 17
docker run -d --name mini-myths-pg17 \
  -e POSTGRES_USER=minimyths -e POSTGRES_PASSWORD=minimyths_dev \
  -e POSTGRES_DB=minimyths_community -p 5432:5432 postgres:17-alpine

# 2. Install, build, migrate & seed
pnpm install
pnpm build
pnpm db:migrate && pnpm db:seed

# 3. Start API, Community app, and LiveOps portal
pnpm dev:api
pnpm dev:community   # http://127.0.0.1:5173
pnpm dev:liveops     # http://127.0.0.1:5174
```

## Verification & Quality Checks
```bash
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm test:e2e
./infrastructure/scripts/backup-restore-verify.sh
```

See `docs/COMPATIBILITY_GATES.md`, `docs/ARCHITECTURE.md`, `docs/UNITY_INTEGRATION.md`, and `docs/LIVEOPS_OPERATIONS.md`.
