# LiveOps & Deployment Runbook

## Staff Roles & MFA
- `moderator`: Triage player bug reports and feedback (`GET/PATCH /v1/admin/feedback`).
- `content_editor`: Create/edit/archive announcements, polls, creator videos, and weekly calendar items.
- `liveops_manager`: Full access including private balance voting analytics, publishing completed monthly balance reports, seasonal events/milestones, redeem codes, feature flags, and audit logs.
- `super_admin`: Full access + staff account provisioning (`POST /v1/admin/staff`).

All staff logins require a valid **6-digit RFC 6238 TOTP** code.

## Publishing & Rollback Safety
- Announcements preserve `previous_revision` snapshots on edits; rolling back restores the previous content without touching player notification reads, votes, or reward claims.
- Monthly Balance Reports refuse publication if `monthKey >= current_utc_month`.
- Feature flags under **Flags, Inbox & Audit** provide instant emergency shutoffs for any module without deploying new Unity or web code.

## AWS Amplify Gen 3 & SAM Deployment
1. Configure `amplify.jsonc` (`mini-myths-community`) and `amplify.liveops.jsonc` (`mini-myths-liveops`) using `aws amplifygen3 create` / `aws amplifygen3 deploy`.
2. Deploy `infrastructure/aws-sam/template.yaml` per environment (`preview`, `staging`, `production`) using separate `DatabaseSecretArn` secrets so preview/staging never access production player data or economy endpoints.
3. Run `./infrastructure/scripts/backup-restore-verify.sh` regularly to verify backup restoration integrity; in Amplify Gen 3 production, use `aws amplifygen3 backend restore-window` and `aws amplifygen3 backend restore --restore-to-time <ISO8601>`.

## Structured Editorial Markdown & LiveOps Extensions
All extensions remain backward-compatible with existing PostgreSQL announcement rows and API responses:
- **Editorial body directives (`EditorialContent.tsx`)**: Safe, sanitized structured blocks parsed from `bodyMarkdown` without arbitrary HTML execution (`H1–H3`, bold/italic/inline-code/HTTPS links, bullet & ordered lists, mobile tables, `![caption](/assets/...)` images, `> [!DEV]` developer callouts, `::balance[charId|BUFF|Stat|statKey|10 -> 12 (+20%)|Explanation]` patch cards with 3D portraits and Blender stat icons, `::video[Title|ThumbnailUrl|HttpsVideoUrl]`, and `::cta[Label|tab:events|news|creators]`).
- **Contract optional extensions (`packages/contracts`)**:
  - `FeaturedCreatorResponseSchema`: optional `featuredList` alongside `featured` for multi-card physical featured carousels.
  - `ClaimMilestoneResponseSchema` / `RedeemCodeResponseSchema`: optional `boxTier` (`wooden | stone | royal | crystal | olympus | gift`) and `rewardItems` (`RewardItemSchema[]`) for multi-tier Mystery Box reveals.
- **LiveOps Authoring (`apps/liveops/src/sections/AnnouncementsSection.tsx`)**: Should continue inserting standard markdown/directive blocks into `bodyMarkdown` and using the existing `tags` and localized `translations` fields.

