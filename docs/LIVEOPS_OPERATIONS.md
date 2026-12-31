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
