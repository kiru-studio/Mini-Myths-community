# Mini Myths Community — Production Architecture

## System Overview
Mini Myths Community is an independently deployable full-stack platform embedded inside the Unity mobile game via **UniWebView 6**:

1. **Player Web Application (`apps/community`)**
   - React 19 + TypeScript (strict) + Vite + TanStack Query + Zod + i18next.
   - Initial compressed JavaScript stays below the **150 KB** budget (`~143 KB` gzip) via lazy-loaded tab chunks (`CreatorsTab`, `EventsTab`), on-demand locale bundles (`es`, `ta`, `hi`, `ar`), and on-demand `@rive-app/react-canvas` runtime chunking.
   - Self-hosted WOFF2 game typography (`Lilita One` + `Nunito`) and Blender 4.0.2 Cycles 3D toy-style assets optimized to AVIF/WebP/PNG via Sharp.

2. **Private LiveOps Portal (`apps/liveops`)**
   - Separate React + TypeScript deployment (`amplify.liveops.jsonc`) with `noindex` headers, TOTP MFA login, role-based access control (`moderator`, `content_editor`, `liveops_manager`, `super_admin`), immutable audit log, true player-component live preview, and announcement rollback.

3. **Modular TypeScript REST API & Scheduled Jobs (`backend/api`, `backend/jobs`)**
   - Fastify 5 + Zod 4 + PostgreSQL 17 + AWS Lambda adapter (`@fastify/aws-lambda`).
   - OpenAPI 3.1 contract generated from Zod runtime schemas (`docs/openapi.v1.json`).
   - Scheduled EventBridge Lambda jobs (`content_lifecycle`, `monthly_balance_aggregation`, `claim_reconciliation`, `session_cleanup`) protected by `job_runs` idempotency keys.

4. **Authoritative Game & Economy Boundaries**
   - Game backend remains authoritative for player accounts, currencies, inventory, and duel verification.
   - Daily **Buff or Nerf** voting strictly suppresses current-month aggregates across all player APIs and caches; only completed months appear in `GET /v1/balance-reports`.
   - Seasonal milestone claims use PostgreSQL `FOR UPDATE` row locks, `UNIQUE(event_id, milestone_id, player_id)` constraints, `idempotency_key` deduplication, and `pending_reconciliation` recovery.
