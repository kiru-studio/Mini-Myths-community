-- 001_init.sql: Mini Myths Community Production PostgreSQL 17 Schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Authoritative player projections (accounts live in Mini Myths game backend)
CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_player_id TEXT UNIQUE NOT NULL,
  player_tag TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_character_id TEXT NOT NULL DEFAULT 'hercules',
  arena_league TEXT NOT NULL DEFAULT 'Pantheon Challenger',
  locale TEXT NOT NULL DEFAULT 'en',
  sfx_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  music_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Single-use short-lived native session exchange grants
CREATE TABLE IF NOT EXISTS session_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grant_hash TEXT UNIQUE NOT NULL,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  app_version TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_session_grants_expires ON session_grants(expires_at);

-- 3. Authenticated Community sessions (bound to HttpOnly cookie + CSRF token)
CREATE TABLE IF NOT EXISTS player_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_hash TEXT UNIQUE NOT NULL,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  platform TEXT NOT NULL,
  app_version TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_player_sessions_player ON player_sessions(player_id);

-- 4. Eligible Myths & Champions character roster
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Myth', 'Champion')),
  mythology TEXT NOT NULL,
  portrait_base_path TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  tagline TEXT NOT NULL,
  eligible_for_balance_vote BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 100
);

-- 5. News & Announcements with localization and rollback revision snapshot
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('update', 'patch_notes', 'sneak_peek', 'balance', 'season', 'service')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body_markdown TEXT NOT NULL,
  hero_image_base TEXT NOT NULL,
  hero_accent TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  priority INT NOT NULL DEFAULT 100,
  translations JSONB NOT NULL DEFAULT '{}'::jsonb,
  workflow_state TEXT NOT NULL CHECK (workflow_state IN ('draft', 'in_review', 'approved', 'scheduled', 'published', 'archived', 'rolled_back')),
  previous_revision JSONB,
  published_at TIMESTAMPTZ,
  scheduled_for TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_announcements_feed ON announcements(workflow_state, pinned DESC, priority DESC, published_at DESC);

-- 6. Daily Buff / Nerf voting (strictly one vote per player per UTC day)
CREATE TABLE IF NOT EXISTS balance_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  vote_date_utc DATE NOT NULL,
  month_key TEXT NOT NULL,
  buff_character_id TEXT NOT NULL REFERENCES characters(id),
  nerf_character_id TEXT NOT NULL REFERENCES characters(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_balance_vote_daily UNIQUE (player_id, vote_date_utc),
  CONSTRAINT chk_balance_vote_distinct CHECK (buff_character_id <> nerf_character_id)
);
CREATE INDEX IF NOT EXISTS idx_balance_votes_month ON balance_votes(month_key);

-- 7. Published Monthly Balance Voting Reports (never exposed before month completes)
CREATE TABLE IF NOT EXISTS balance_monthly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  month_key TEXT UNIQUE NOT NULL,
  month_label TEXT NOT NULL,
  total_unique_voters INT NOT NULL DEFAULT 0,
  participation_tier TEXT NOT NULL DEFAULT 'Standard',
  top_buffs JSONB NOT NULL,
  top_nerfs JSONB NOT NULL,
  developer_summary TEXT,
  workflow_state TEXT NOT NULL CHECK (workflow_state IN ('draft', 'published', 'archived')),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. General Community Polls
CREATE TABLE IF NOT EXISTS polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  description TEXT,
  workflow_state TEXT NOT NULL CHECK (workflow_state IN ('draft', 'published', 'archived')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closes_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS poll_options (
  id TEXT PRIMARY KEY,
  poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options(poll_id, sort_order);

CREATE TABLE IF NOT EXISTS poll_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  option_id TEXT NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_poll_vote_player UNIQUE (poll_id, player_id)
);

-- 9. Curated Creator Videos
CREATE TABLE IF NOT EXISTS creator_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  creator_channel_url TEXT NOT NULL,
  video_url TEXT NOT NULL,
  thumbnail_base TEXT NOT NULL,
  duration_seconds INT NOT NULL CHECK (duration_seconds > 0),
  language TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Guides', 'Gameplay', 'Highlights')),
  game_version TEXT NOT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 100,
  workflow_state TEXT NOT NULL CHECK (workflow_state IN ('draft', 'published', 'archived')),
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_creator_videos_feed ON creator_videos(workflow_state, is_featured, category, language, sort_order);

-- 10. Seasonal Community Challenge & Authoritative Contributions & Idempotent Claims
CREATE TABLE IF NOT EXISTS seasonal_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_code TEXT UNIQUE NOT NULL,
  season_name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  objective_label TEXT NOT NULL,
  banner_base TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  claim_grace_ends_at TIMESTAMPTZ NOT NULL,
  target_count BIGINT NOT NULL CHECK (target_count > 0),
  minimum_contribution INT NOT NULL DEFAULT 1,
  global_progress BIGINT NOT NULL DEFAULT 0,
  workflow_state TEXT NOT NULL CHECK (workflow_state IN ('draft', 'published', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS event_milestones (
  id TEXT PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES seasonal_events(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('gold', 'moondust', 'myth_box', 'gems', 'bundle')),
  reward_amount INT NOT NULL CHECK (reward_amount > 0),
  icon_base TEXT NOT NULL,
  target_count BIGINT NOT NULL CHECK (target_count > 0),
  is_bonus BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS verified_battle_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES seasonal_events(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  external_match_id TEXT NOT NULL,
  contribution_delta INT NOT NULL CHECK (contribution_delta > 0),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_verified_match_contribution UNIQUE (event_id, external_match_id, player_id)
);

CREATE TABLE IF NOT EXISTS player_event_contributions (
  event_id UUID NOT NULL REFERENCES seasonal_events(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  total_contribution INT NOT NULL DEFAULT 0,
  last_verified_match_at TIMESTAMPTZ,
  PRIMARY KEY (event_id, player_id)
);

CREATE TABLE IF NOT EXISTS milestone_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES seasonal_events(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES event_milestones(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_grant', 'claimed', 'pending_reconciliation', 'failed')),
  receipt_id TEXT UNIQUE,
  reward_type TEXT NOT NULL,
  reward_amount INT NOT NULL,
  claimed_at TIMESTAMPTZ,
  reconciled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_milestone_claim_player UNIQUE (event_id, milestone_id, player_id)
);

-- 11. Weekly Event Calendar (schedule & info only; gameplay remains on native Home)
CREATE TABLE IF NOT EXISTS weekly_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_code TEXT NOT NULL,
  week_number INT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon_key TEXT NOT NULL,
  icon_base TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  home_screen_key TEXT NOT NULL DEFAULT 'weekly_event',
  workflow_state TEXT NOT NULL DEFAULT 'published' CHECK (workflow_state IN ('draft', 'published', 'archived'))
);
CREATE INDEX IF NOT EXISTS idx_weekly_events_season ON weekly_events(season_code, week_number);

-- 12. Redeem Codes & Claims
CREATE TABLE IF NOT EXISTS redeem_codes (
  code TEXT PRIMARY KEY,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('gold', 'moondust', 'myth_box', 'gems', 'bundle')),
  reward_amount INT NOT NULL CHECK (reward_amount > 0),
  reward_label TEXT NOT NULL,
  max_redemptions INT,
  redemption_count INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS redeem_code_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL REFERENCES redeem_codes(code) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  receipt_id TEXT UNIQUE NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_redeem_code_player UNIQUE (code, player_id)
);

-- 13. Support & Bug Reports
CREATE TABLE IF NOT EXISTS feedback_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT UNIQUE NOT NULL,
  player_id UUID REFERENCES players(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('bug', 'feedback', 'localization', 'account')),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  client_context JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'triaged', 'in_progress', 'resolved', 'dismissed')),
  staff_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. Independent Persistent Notification Acknowledgements
CREATE TABLE IF NOT EXISTS player_notification_reads (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('announcement', 'creator_video')),
  target_id TEXT NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, target_type, target_id)
);

-- 15. Remote Community Config & Feature Flags
CREATE TABLE IF NOT EXISTS community_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. Private LiveOps Staff & Audit Logs
CREATE TABLE IF NOT EXISTS staff_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  totp_secret TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('content_editor', 'moderator', 'liveops_manager', 'super_admin')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID REFERENCES staff_users(id) ON DELETE SET NULL,
  staff_email TEXT NOT NULL,
  staff_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_audit_logs(created_at DESC);

-- 17. Privacy-Conscious Product Analytics
CREATE TABLE IF NOT EXISTS analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name TEXT NOT NULL,
  tab TEXT,
  player_hash TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_analytics_name_created ON analytics_events(event_name, created_at DESC);

-- 18. Retry-Safe Scheduled Job Execution Ledger
CREATE TABLE IF NOT EXISTS job_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name TEXT NOT NULL,
  run_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  CONSTRAINT uq_job_run_key UNIQUE (job_name, run_key)
);
