# Mini Myths Community — Security & Disaster Recovery

## Threat Controls
- **Player Impersonation**: Short-lived single-use HMAC grants (`session_grants.consumed_at` atomic guard) exchanged for `HttpOnly`, `SameSite=Lax` sessions.
- **CSRF**: Mutating player routes enforce `x-csrf-token` matching session token via timing-safe comparison.
- **Balance Vote Confidentiality**: `GET /v1/balance-votes/today` uses strict schema output (`BalanceVoteStatusSchema.strict()`). Monthly reports are only queryable for `workflow_state = 'published'` AND `month_key < current_utc_month`. Live monthly analytics exist only behind `/v1/admin/balance-analytics` requiring `liveops_manager` or `super_admin` MFA JWT.
- **Battle Contribution Integrity**: `POST /v1/events/contributions/ingest` verifies HMAC `x-game-signature` and enforces `UNIQUE(event_id, external_match_id, player_id)` deduplication. Client WebViews cannot report progress.
- **Reward Grant Idempotency**: `milestone_claims` enforces `UNIQUE(event_id, milestone_id, player_id)` under PostgreSQL `FOR UPDATE` locks, uses `idempotency_key`, and recovers timed-out grants via `claim_reconciliation` EventBridge Lambda without issuing duplicate receipts.
- **Brute Force & Abuse**: `@fastify/rate-limit` caps global requests (120/min) and applies strict throttling on `/v1/redeem` (10/min) and `/v1/admin/login` (8/min).
- **XSS & CSP**: React auto-escapes JSX; announcement Markdown renders via structured React nodes without `dangerouslySetInnerHTML`; Helmet sets strict `Content-Security-Policy` with `frame-ancestors: none`.
- **WebView Bridge Boundaries**: `MiniMythsUnityBridge` and Unity `CommunityBridgeRouter` validate version `1`, action allowlists, HTTPS-only external links, and trusted Community origin; privileged economy mutations do not exist on the bridge.
- **Staff Security**: TOTP MFA (RFC 6238), scrypt password hashing, 4-tier RBAC, and immutable `admin_audit_logs`.
- **Privacy & Account Deletion**: `POST /v1/account/delete-data` revokes all player sessions, removes notification read receipts, unlinks player ID from feedback tickets, and scrubs player display fields.

## Backup & Recovery Procedures
- **Local / Self-Hosted**: `./infrastructure/scripts/backup-restore-verify.sh` creates a compressed `pg_dump -Fc` snapshot, restores into a scratch database, verifies table integrity, and drops the scratch database.
- **AWS Amplify Gen 3 Production**: Automated point-in-time recovery (`aws amplifygen3 backend restore-window`, `aws amplifygen3 backend restore --restore-to-time <UTC>`) creates an isolated recovery branch without overwriting live production until verified.
