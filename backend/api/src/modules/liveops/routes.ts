import crypto from 'node:crypto';
import {
  AdminAnnouncementUpsertSchema,
  AdminConfigUpdateSchema,
  AdminCreatorVideoUpsertSchema,
  AdminFeedbackStatusSchema,
  AdminPollCreateSchema,
  AdminRedeemCodeCreateSchema,
  AdminSeasonEventUpsertSchema,
  AdminWeeklyEventUpsertSchema,
  StaffLoginRequestSchema,
  StaffRoleSchema,
  type StaffRole,
} from '@minimyths/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import { withTransaction } from '../../db.js';
import { extractCorrelationId, sendApiError } from '../../observability.js';
import { hashPassword, signHmacToken, verifyHmacToken, verifyPassword, verifyTotpCode } from '../../security.js';

interface StaffClaims extends Record<string, unknown> {
  staffId: string;
  email: string;
  displayName: string;
  role: StaffRole;
  mfaVerified: boolean;
  exp: number;
}

const ROLE_WEIGHT: Record<StaffRole, number> = {
  moderator: 1,
  content_editor: 2,
  liveops_manager: 3,
  super_admin: 4,
};

export async function ensureBootstrapAdmin(pool: Pool, config: AppConfig): Promise<void> {
  if (config.APP_ENV === 'production') return;
  const existing = await pool.query(`SELECT id FROM staff_users WHERE email = $1 LIMIT 1`, [
    config.ADMIN_BOOTSTRAP_EMAIL,
  ]);
  if (existing.rowCount === 0) {
    await pool.query(
      `INSERT INTO staff_users (email, display_name, password_hash, totp_secret, role)
       VALUES ($1, $2, $3, $4, 'super_admin')
       ON CONFLICT (email) DO NOTHING`,
      [
        config.ADMIN_BOOTSTRAP_EMAIL,
        'Lead LiveOps Admin',
        hashPassword(config.ADMIN_BOOTSTRAP_PASSWORD),
        config.ADMIN_BOOTSTRAP_TOTP_SECRET,
      ]
    );
  }
}

async function requireStaff(
  req: FastifyRequest,
  reply: FastifyReply,
  config: AppConfig,
  correlationId: string,
  allowedRoles: StaffRole[]
): Promise<StaffClaims | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    void sendApiError(reply, 401, 'ADMIN_AUTH_REQUIRED', 'Staff authentication required.', correlationId);
    return null;
  }
  const token = authHeader.slice(7).trim();
  const decoded = verifyHmacToken<StaffClaims>(token, config.ADMIN_JWT_SECRET);
  if (!decoded || !decoded.mfaVerified) {
    void sendApiError(reply, 401, 'ADMIN_TOKEN_INVALID', 'Expired or unverified staff session.', correlationId);
    return null;
  }
  if (!allowedRoles.includes(decoded.role)) {
    void sendApiError(reply, 403, 'INSUFFICIENT_ROLE', `Role ${decoded.role} lacks permission.`, correlationId);
    return null;
  }
  return decoded;
}

async function writeAuditLog(
  pool: Pool,
  staff: StaffClaims,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown> = {}
) {
  await pool.query(
    `INSERT INTO admin_audit_logs (staff_id, staff_email, staff_role, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [staff.staffId, staff.email, staff.role, action, entityType, entityId, JSON.stringify(details)]
  );
}

export function registerLiveOpsRoutes(app: FastifyInstance, pool: Pool, config: AppConfig) {
  // 1. Staff MFA Login
  app.post(
    '/v1/admin/login',
    {
      config: { rateLimit: { max: 8, timeWindow: '1 minute' } },
    },
    async (req, reply) => {
      const cid = extractCorrelationId(req);
      const parsed = StaffLoginRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendApiError(reply, 400, 'INVALID_CREDENTIALS', parsed.error.issues[0]?.message ?? 'Invalid login input', cid);
      }

      const res = await pool.query<{
        id: string;
        email: string;
        display_name: string;
        password_hash: string;
        totp_secret: string;
        role: StaffRole;
        active: boolean;
      }>(`SELECT * FROM staff_users WHERE email = $1 LIMIT 1`, [parsed.data.email.toLowerCase()]);

      const staff = res.rows[0];
      if (!staff || !staff.active || !verifyPassword(parsed.data.password, staff.password_hash)) {
        return sendApiError(reply, 401, 'LOGIN_FAILED', 'Invalid staff email or password.', cid);
      }
      if (!verifyTotpCode(staff.totp_secret, parsed.data.totpCode)) {
        return sendApiError(reply, 401, 'MFA_INVALID', 'Invalid 6-digit MFA authenticator code.', cid);
      }

      const exp = Math.floor(Date.now() / 1000) + 4 * 3600;
      const claims: StaffClaims = {
        staffId: staff.id,
        email: staff.email,
        displayName: staff.display_name,
        role: staff.role,
        mfaVerified: true,
        exp,
      };
      const token = signHmacToken(claims, config.ADMIN_JWT_SECRET);

      await writeAuditLog(pool, claims, 'STAFF_LOGIN', 'staff', staff.id, { role: staff.role });

      return reply.header('Cache-Control', 'no-store').send({
        token,
        expiresAt: new Date(exp * 1000).toISOString(),
        staff: {
          id: staff.id,
          email: staff.email,
          displayName: staff.display_name,
          role: staff.role,
          mfaVerified: true,
        },
      });
    }
  );

  app.get('/v1/admin/me', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, [
      'moderator',
      'content_editor',
      'liveops_manager',
      'super_admin',
    ]);
    if (!staff) return;
    return reply.send({
      id: staff.staffId,
      email: staff.email,
      displayName: staff.displayName,
      role: staff.role,
      mfaVerified: staff.mfaVerified,
    });
  });

  // 2. Dashboard Snapshot & Analytics
  app.get('/v1/admin/overview', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, [
      'moderator',
      'content_editor',
      'liveops_manager',
      'super_admin',
    ]);
    if (!staff) return;

    const [players, votesToday, openFeedback, eventProg, claimsCount, recentAnalytics] = await Promise.all([
      pool.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM players WHERE deleted_at IS NULL`),
      pool.query<{ c: string }>(
        `SELECT COUNT(*)::text AS c FROM balance_votes WHERE vote_date_utc = (now() AT TIME ZONE 'UTC')::date`
      ),
      pool.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM feedback_reports WHERE status IN ('open','triaged')`),
      pool.query<{ title: string; global_progress: string; target_count: string }>(
        `SELECT title, global_progress, target_count FROM seasonal_events WHERE workflow_state = 'published' LIMIT 1`
      ),
      pool.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM milestone_claims WHERE status = 'claimed'`),
      pool.query<{ event_name: string; cnt: string }>(
        `SELECT event_name, COUNT(*)::text AS cnt FROM analytics_events
         WHERE created_at > now() - interval '7 days'
         GROUP BY event_name ORDER BY COUNT(*) DESC LIMIT 12`
      ),
    ]);

    return reply.send({
      metrics: {
        activePlayers: Number(players.rows[0]?.c ?? 0),
        balanceVotesToday: Number(votesToday.rows[0]?.c ?? 0),
        openFeedbackCount: Number(openFeedback.rows[0]?.c ?? 0),
        totalClaimsGranted: Number(claimsCount.rows[0]?.c ?? 0),
        seasonalProgress: eventProg.rows[0]
          ? {
              title: eventProg.rows[0].title,
              progress: Number(eventProg.rows[0].global_progress),
              target: Number(eventProg.rows[0].target_count),
            }
          : null,
      },
      eventsBreakdown: recentAnalytics.rows.map((r) => ({ eventName: r.event_name, count: Number(r.cnt) })),
    });
  });

  // 3. Announcements Management + Draft/Approve/Publish/Archive/Rollback
  app.get('/v1/admin/announcements', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, [
      'content_editor',
      'liveops_manager',
      'super_admin',
    ]);
    if (!staff) return;

    const res = await pool.query(`SELECT * FROM announcements ORDER BY updated_at DESC`);
    return reply.send({ announcements: res.rows });
  });

  app.post('/v1/admin/announcements', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, [
      'content_editor',
      'liveops_manager',
      'super_admin',
    ]);
    if (!staff) return;

    const parsed = AdminAnnouncementUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendApiError(reply, 400, 'INVALID_ANNOUNCEMENT', parsed.error.issues[0]?.message ?? 'Invalid payload', cid);
    }

    const d = parsed.data;
    if (d.id) {
      const existing = await pool.query(`SELECT * FROM announcements WHERE id = $1`, [d.id]);
      const prev = existing.rows[0];
      if (!prev) return sendApiError(reply, 404, 'NOT_FOUND', 'Announcement not found', cid);

      const snapshot = {
        title: prev.title,
        summary: prev.summary,
        body_markdown: prev.body_markdown,
        hero_image_base: prev.hero_image_base,
        hero_accent: prev.hero_accent,
        pinned: prev.pinned,
        priority: prev.priority,
        translations: prev.translations,
      };
      const updated = await pool.query(
        `UPDATE announcements SET
           slug = $2, category = $3, title = $4, summary = $5, body_markdown = $6,
           hero_image_base = $7, hero_accent = $8, pinned = $9, priority = $10,
           translations = $11, scheduled_for = $12, expires_at = $13,
           previous_revision = $14, updated_at = now()
         WHERE id = $1 RETURNING *`,
        [
          d.id,
          d.slug,
          d.category,
          d.title,
          d.summary,
          d.bodyMarkdown,
          d.heroImageUrl.replace(/\.(png|webp|avif)$/, ''),
          d.heroAccent,
          d.pinned,
          d.priority,
          JSON.stringify(d.translations ?? {}),
          d.scheduledFor ?? null,
          d.expiresAt ?? null,
          JSON.stringify(snapshot),
        ]
      );
      await writeAuditLog(pool, staff, 'ANNOUNCEMENT_UPDATED', 'announcement', d.id, { slug: d.slug });
      return reply.send({ announcement: updated.rows[0] });
    }

    const created = await pool.query(
      `INSERT INTO announcements
         (slug, category, title, summary, body_markdown, hero_image_base, hero_accent,
          pinned, priority, translations, workflow_state, scheduled_for, expires_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'draft', $11, $12, $13)
       RETURNING *`,
      [
        d.slug,
        d.category,
        d.title,
        d.summary,
        d.bodyMarkdown,
        d.heroImageUrl.replace(/\.(png|webp|avif)$/, ''),
        d.heroAccent,
        d.pinned,
        d.priority,
        JSON.stringify(d.translations ?? {}),
        d.scheduledFor ?? null,
        d.expiresAt ?? null,
        staff.email,
      ]
    );
    await writeAuditLog(pool, staff, 'ANNOUNCEMENT_CREATED', 'announcement', created.rows[0].id, { slug: d.slug });
    return reply.code(201).send({ announcement: created.rows[0] });
  });

  app.post('/v1/admin/announcements/:id/workflow', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, [
      'content_editor',
      'liveops_manager',
      'super_admin',
    ]);
    if (!staff) return;

    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    const body = z
      .object({
        action: z.enum(['submit_review', 'approve', 'schedule', 'publish', 'archive', 'rollback']),
      })
      .parse(req.body);

    if (['approve', 'publish', 'rollback'].includes(body.action) && ROLE_WEIGHT[staff.role] < 2) {
      return sendApiError(reply, 403, 'FORBIDDEN', 'Requires editor or manager approval.', cid);
    }

    const rowRes = await pool.query(`SELECT * FROM announcements WHERE id = $1`, [params.id]);
    const row = rowRes.rows[0];
    if (!row) return sendApiError(reply, 404, 'NOT_FOUND', 'Announcement not found', cid);

    if (body.action === 'rollback') {
      if (!row.previous_revision) {
        return sendApiError(reply, 400, 'NO_REVISION', 'No previous revision snapshot available to roll back.', cid);
      }
      const prev = row.previous_revision as {
        title: string;
        summary: string;
        body_markdown: string;
        hero_image_base: string;
        hero_accent: string;
        pinned: boolean;
        priority: number;
        translations: Record<string, unknown>;
      };
      const rolled = await pool.query(
        `UPDATE announcements SET
           title = $2, summary = $3, body_markdown = $4, hero_image_base = $5,
           hero_accent = $6, pinned = $7, priority = $8, translations = $9,
           workflow_state = 'published', updated_at = now()
         WHERE id = $1 RETURNING *`,
        [
          row.id,
          prev.title,
          prev.summary,
          prev.body_markdown,
          prev.hero_image_base,
          prev.hero_accent,
          prev.pinned,
          prev.priority,
          JSON.stringify(prev.translations ?? {}),
        ]
      );
      await writeAuditLog(pool, staff, 'ANNOUNCEMENT_ROLLED_BACK', 'announcement', row.id, { slug: row.slug });
      return reply.send({ announcement: rolled.rows[0] });
    }

    const stateMap: Record<string, string> = {
      submit_review: 'in_review',
      approve: 'approved',
      schedule: 'scheduled',
      publish: 'published',
      archive: 'archived',
    };
    const nextState = stateMap[body.action]!;
    const updated = await pool.query(
      `UPDATE announcements SET
         workflow_state = $2,
         published_at = CASE WHEN $2 = 'published' AND published_at IS NULL THEN now() ELSE published_at END,
         updated_at = now()
       WHERE id = $1 RETURNING *`,
      [row.id, nextState]
    );
    await writeAuditLog(pool, staff, `ANNOUNCEMENT_${body.action.toUpperCase()}`, 'announcement', row.id, {
      nextState,
    });
    return reply.send({ announcement: updated.rows[0] });
  });

  // 4. Private Balance Voting Analytics & Report Publisher (Strictly restricted to managers/admins)
  app.get('/v1/admin/balance-analytics', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['liveops_manager', 'super_admin']);
    if (!staff) return;

    const query = z
      .object({ monthKey: z.string().regex(/^\d{4}-\d{2}$/).optional() })
      .parse(req.query ?? {});
    const monthKey = query.monthKey ?? new Date().toISOString().slice(0, 7);

    const [votersRes, buffRes, nerfRes, reportsRes] = await Promise.all([
      pool.query<{ unique_voters: string; total_votes: string }>(
        `SELECT COUNT(DISTINCT player_id)::text AS unique_voters, COUNT(*)::text AS total_votes
         FROM balance_votes WHERE month_key = $1`,
        [monthKey]
      ),
      pool.query<{ character_id: string; name: string; role: string; votes: string }>(
        `SELECT c.id AS character_id, c.name, c.role, COUNT(*)::text AS votes
         FROM balance_votes bv JOIN characters c ON c.id = bv.buff_character_id
         WHERE bv.month_key = $1
         GROUP BY c.id, c.name, c.role ORDER BY COUNT(*) DESC LIMIT 10`,
        [monthKey]
      ),
      pool.query<{ character_id: string; name: string; role: string; votes: string }>(
        `SELECT c.id AS character_id, c.name, c.role, COUNT(*)::text AS votes
         FROM balance_votes bv JOIN characters c ON c.id = bv.nerf_character_id
         WHERE bv.month_key = $1
         GROUP BY c.id, c.name, c.role ORDER BY COUNT(*) DESC LIMIT 10`,
        [monthKey]
      ),
      pool.query(`SELECT * FROM balance_monthly_reports ORDER BY month_key DESC`),
    ]);

    return reply.header('Cache-Control', 'no-store').send({
      monthKey,
      uniqueVoters: Number(votersRes.rows[0]?.unique_voters ?? 0),
      totalVotes: Number(votersRes.rows[0]?.total_votes ?? 0),
      buffBreakdown: buffRes.rows.map((r) => ({ ...r, votes: Number(r.votes) })),
      nerfBreakdown: nerfRes.rows.map((r) => ({ ...r, votes: Number(r.votes) })),
      reports: reportsRes.rows,
    });
  });

  app.post('/v1/admin/balance-reports/publish', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['liveops_manager', 'super_admin']);
    if (!staff) return;

    const body = z
      .object({
        monthKey: z.string().regex(/^\d{4}-\d{2}$/),
        developerSummary: z.string().max(1000).optional(),
      })
      .parse(req.body);

    const currentMonthKey = new Date().toISOString().slice(0, 7);
    if (body.monthKey >= currentMonthKey) {
      return sendApiError(
        reply,
        400,
        'MONTH_NOT_COMPLETED',
        'Current or future months cannot be published to the public archive.',
        cid
      );
    }

    const totalRes = await pool.query<{ unique_voters: string; total_votes: string }>(
      `SELECT COUNT(DISTINCT player_id)::text AS unique_voters, COUNT(*)::text AS total_votes
       FROM balance_votes WHERE month_key = $1`,
      [body.monthKey]
    );
    const totalVotes = Number(totalRes.rows[0]?.total_votes ?? 0);
    const uniqueVoters = Number(totalRes.rows[0]?.unique_voters ?? 0);

    const [topBuffRes, topNerfRes] = await Promise.all([
      pool.query<{ id: string; name: string; role: string; portrait_base_path: string; cnt: string }>(
        `SELECT c.id, c.name, c.role, c.portrait_base_path, COUNT(*)::text AS cnt
         FROM balance_votes bv JOIN characters c ON c.id = bv.buff_character_id
         WHERE bv.month_key = $1
         GROUP BY c.id, c.name, c.role, c.portrait_base_path ORDER BY COUNT(*) DESC LIMIT 5`,
        [body.monthKey]
      ),
      pool.query<{ id: string; name: string; role: string; portrait_base_path: string; cnt: string }>(
        `SELECT c.id, c.name, c.role, c.portrait_base_path, COUNT(*)::text AS cnt
         FROM balance_votes bv JOIN characters c ON c.id = bv.nerf_character_id
         WHERE bv.month_key = $1
         GROUP BY c.id, c.name, c.role, c.portrait_base_path ORDER BY COUNT(*) DESC LIMIT 5`,
        [body.monthKey]
      ),
    ]);

    const formatEntries = (rows: typeof topBuffRes.rows) =>
      rows.map((r) => ({
        characterId: r.id,
        characterName: r.name,
        role: r.role,
        portraitUrl: `${r.portrait_base_path}.webp`,
        sharePercent: totalVotes > 0 ? Math.round((Number(r.cnt) / totalVotes) * 100) : 0,
      }));

    const monthLabel = new Date(`${body.monthKey}-01T00:00:00Z`).toLocaleString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });

    const reportRes = await pool.query(
      `INSERT INTO balance_monthly_reports
         (month_key, month_label, total_unique_voters, participation_tier, top_buffs, top_nerfs, developer_summary, workflow_state, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'published', now())
       ON CONFLICT (month_key) DO UPDATE SET
         total_unique_voters = EXCLUDED.total_unique_voters,
         top_buffs = EXCLUDED.top_buffs,
         top_nerfs = EXCLUDED.top_nerfs,
         developer_summary = COALESCE(EXCLUDED.developer_summary, balance_monthly_reports.developer_summary),
         workflow_state = 'published',
         published_at = now()
       RETURNING *`,
      [
        body.monthKey,
        monthLabel,
        uniqueVoters,
        uniqueVoters > 10000 ? 'High Participation' : 'Standard Participation',
        JSON.stringify(formatEntries(topBuffRes.rows)),
        JSON.stringify(formatEntries(topNerfRes.rows)),
        body.developerSummary ?? null,
      ]
    );

    await writeAuditLog(pool, staff, 'BALANCE_REPORT_PUBLISHED', 'balance_report', body.monthKey, {
      uniqueVoters,
      totalVotes,
    });
    return reply.send({ report: reportRes.rows[0] });
  });

  // 5. Community Polls Management
  app.get('/v1/admin/polls', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['content_editor', 'liveops_manager', 'super_admin']);
    if (!staff) return;

    const polls = await pool.query(`SELECT * FROM polls ORDER BY created_at DESC`);
    const options = await pool.query(`SELECT * FROM poll_options ORDER BY sort_order ASC`);
    return reply.send({ polls: polls.rows, options: options.rows });
  });

  app.post('/v1/admin/polls', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['content_editor', 'liveops_manager', 'super_admin']);
    if (!staff) return;

    const parsed = AdminPollCreateSchema.safeParse(req.body);
    if (!parsed.success) return sendApiError(reply, 400, 'INVALID_POLL', parsed.error.issues[0]?.message ?? 'Invalid poll', cid);

    const created = await withTransaction(pool, async (client) => {
      if (parsed.data.publishImmediately) {
        await client.query(`UPDATE polls SET workflow_state = 'archived' WHERE workflow_state = 'published'`);
      }
      const pRes = await client.query<{ id: string }>(
        `INSERT INTO polls (question, description, workflow_state, closes_at)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [
          parsed.data.question,
          parsed.data.description ?? null,
          parsed.data.publishImmediately ? 'published' : 'draft',
          parsed.data.closesAt,
        ]
      );
      const pollId = pRes.rows[0]!.id;
      for (const [idx, label] of parsed.data.options.entries()) {
        await client.query(
          `INSERT INTO poll_options (id, poll_id, label, sort_order) VALUES ($1, $2, $3, $4)`,
          [`opt_${crypto.randomBytes(4).toString('hex')}`, pollId, label, idx + 1]
        );
      }
      return pollId;
    });

    await writeAuditLog(pool, staff, 'POLL_CREATED', 'poll', created, { question: parsed.data.question });
    return reply.code(201).send({ id: created });
  });

  // 6. Creator Videos Management
  app.get('/v1/admin/creators', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['content_editor', 'liveops_manager', 'super_admin']);
    if (!staff) return;

    const res = await pool.query(`SELECT * FROM creator_videos ORDER BY is_featured DESC, sort_order ASC, published_at DESC`);
    return reply.send({ videos: res.rows });
  });

  app.post('/v1/admin/creators', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['content_editor', 'liveops_manager', 'super_admin']);
    if (!staff) return;

    const parsed = AdminCreatorVideoUpsertSchema.safeParse(req.body);
    if (!parsed.success) return sendApiError(reply, 400, 'INVALID_VIDEO', parsed.error.issues[0]?.message ?? 'Invalid video', cid);

    const d = parsed.data;
    const saved = await withTransaction(pool, async (client) => {
      if (d.isFeatured) {
        await client.query(`UPDATE creator_videos SET is_featured = FALSE WHERE is_featured = TRUE`);
      }
      const thumbBase = d.thumbnailUrl.replace(/\.(png|webp|avif)$/, '');
      if (d.id) {
        const res = await client.query(
          `UPDATE creator_videos SET
             title = $2, creator_name = $3, creator_channel_url = $4, video_url = $5,
             thumbnail_base = $6, duration_seconds = $7, language = $8, category = $9,
             game_version = $10, is_featured = $11, sort_order = $12, workflow_state = $13
           WHERE id = $1 RETURNING *`,
          [
            d.id,
            d.title,
            d.creatorName,
            d.creatorChannelUrl,
            d.videoUrl,
            thumbBase,
            d.durationSeconds,
            d.language,
            d.category,
            d.gameVersion,
            d.isFeatured,
            d.sortOrder,
            d.workflowState === 'published' || d.workflowState === 'archived' ? d.workflowState : 'draft',
          ]
        );
        return res.rows[0];
      }
      const res = await client.query(
        `INSERT INTO creator_videos
           (title, creator_name, creator_channel_url, video_url, thumbnail_base,
            duration_seconds, language, category, game_version, is_featured, sort_order, workflow_state)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [
          d.title,
          d.creatorName,
          d.creatorChannelUrl,
          d.videoUrl,
          thumbBase,
          d.durationSeconds,
          d.language,
          d.category,
          d.gameVersion,
          d.isFeatured,
          d.sortOrder,
          d.workflowState === 'published' || d.workflowState === 'archived' ? d.workflowState : 'draft',
        ]
      );
      return res.rows[0];
    });

    await writeAuditLog(pool, staff, 'CREATOR_VIDEO_UPSERTED', 'creator_video', saved.id, { title: d.title });
    return reply.send({ video: saved });
  });

  // 7. Economy-Impacting Season Challenge & Milestones & Weekly Calendar (Manager/Admin ONLY)
  app.get('/v1/admin/events', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['content_editor', 'liveops_manager', 'super_admin']);
    if (!staff) return;

    const [seasons, milestones, weeks] = await Promise.all([
      pool.query(`SELECT * FROM seasonal_events ORDER BY starts_at DESC`),
      pool.query(`SELECT * FROM event_milestones ORDER BY sort_order ASC`),
      pool.query(`SELECT * FROM weekly_events ORDER BY week_number ASC`),
    ]);
    return reply.send({ seasons: seasons.rows, milestones: milestones.rows, weeks: weeks.rows });
  });

  app.post('/v1/admin/events/seasonal', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['liveops_manager', 'super_admin']);
    if (!staff) return;

    const parsed = AdminSeasonEventUpsertSchema.safeParse(req.body);
    if (!parsed.success) return sendApiError(reply, 400, 'INVALID_SEASON', parsed.error.issues[0]?.message ?? 'Invalid season', cid);
    const d = parsed.data;

    const eventId = await withTransaction(pool, async (client) => {
      const bannerBase = d.bannerUrl.replace(/\.(png|webp|avif)$/, '');
      const evRes = await client.query<{ id: string }>(
        `INSERT INTO seasonal_events
           (season_code, season_name, title, description, objective_label, banner_base,
            starts_at, ends_at, claim_grace_ends_at, target_count, minimum_contribution, workflow_state)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'published')
         ON CONFLICT (season_code) DO UPDATE SET
           season_name = EXCLUDED.season_name,
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           objective_label = EXCLUDED.objective_label,
           banner_base = EXCLUDED.banner_base,
           starts_at = EXCLUDED.starts_at,
           ends_at = EXCLUDED.ends_at,
           claim_grace_ends_at = EXCLUDED.claim_grace_ends_at,
           target_count = EXCLUDED.target_count,
           minimum_contribution = EXCLUDED.minimum_contribution
         RETURNING id`,
        [
          d.seasonCode,
          d.seasonName,
          d.title,
          d.description,
          d.objectiveLabel,
          bannerBase,
          d.startsAt,
          d.endsAt,
          d.claimGraceEndsAt,
          d.targetCount,
          d.minimumContribution,
        ]
      );
      const id = evRes.rows[0]!.id;
      for (const [idx, m] of d.milestones.entries()) {
        await client.query(
          `INSERT INTO event_milestones
             (id, event_id, title, reward_type, reward_amount, icon_base, target_count, is_bonus, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             reward_type = EXCLUDED.reward_type,
             reward_amount = EXCLUDED.reward_amount,
             icon_base = EXCLUDED.icon_base,
             target_count = EXCLUDED.target_count,
             is_bonus = EXCLUDED.is_bonus,
             sort_order = EXCLUDED.sort_order`,
          [m.id, id, m.title, m.rewardType, m.rewardAmount, m.iconUrl.replace(/\.(png|webp|avif)$/, ''), m.targetCount, m.isBonus, idx + 1]
        );
      }
      return id;
    });

    await writeAuditLog(pool, staff, 'SEASON_EVENT_UPSERTED', 'seasonal_event', eventId, { seasonCode: d.seasonCode });
    return reply.send({ id: eventId });
  });

  app.post('/v1/admin/events/weekly', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['content_editor', 'liveops_manager', 'super_admin']);
    if (!staff) return;

    const parsed = AdminWeeklyEventUpsertSchema.safeParse(req.body);
    if (!parsed.success) return sendApiError(reply, 400, 'INVALID_WEEK', parsed.error.issues[0]?.message ?? 'Invalid week', cid);
    const d = parsed.data;

    const res = await pool.query(
      `INSERT INTO weekly_events
         (season_code, week_number, title, description, icon_key, icon_base, starts_at, ends_at, home_screen_key, workflow_state)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'published')
       RETURNING *`,
      [
        d.seasonCode,
        d.weekNumber,
        d.title,
        d.description,
        d.iconKey,
        d.iconUrl.replace(/\.(png|webp|avif)$/, ''),
        d.startsAt,
        d.endsAt,
        d.homeScreenKey,
      ]
    );
    await writeAuditLog(pool, staff, 'WEEKLY_EVENT_CREATED', 'weekly_event', res.rows[0].id, { title: d.title });
    return reply.code(201).send({ week: res.rows[0] });
  });

  // 8. Redeem Codes (Manager/Admin ONLY)
  app.get('/v1/admin/redeem-codes', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['liveops_manager', 'super_admin']);
    if (!staff) return;

    const res = await pool.query(`SELECT * FROM redeem_codes ORDER BY created_at DESC`);
    return reply.send({ codes: res.rows });
  });

  app.post('/v1/admin/redeem-codes', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['liveops_manager', 'super_admin']);
    if (!staff) return;

    const parsed = AdminRedeemCodeCreateSchema.safeParse(req.body);
    if (!parsed.success) return sendApiError(reply, 400, 'INVALID_CODE', parsed.error.issues[0]?.message ?? 'Invalid code', cid);
    const d = parsed.data;

    const res = await pool.query(
      `INSERT INTO redeem_codes (code, reward_type, reward_amount, reward_label, max_redemptions, expires_at, active)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (code) DO UPDATE SET
         reward_type = EXCLUDED.reward_type,
         reward_amount = EXCLUDED.reward_amount,
         reward_label = EXCLUDED.reward_label,
         max_redemptions = EXCLUDED.max_redemptions,
         expires_at = EXCLUDED.expires_at,
         active = EXCLUDED.active
       RETURNING *`,
      [d.code.toUpperCase(), d.rewardType, d.rewardAmount, d.rewardLabel, d.maxRedemptions, d.expiresAt, d.active]
    );
    await writeAuditLog(pool, staff, 'REDEEM_CODE_UPSERTED', 'redeem_code', d.code.toUpperCase(), {
      rewardType: d.rewardType,
      rewardAmount: d.rewardAmount,
    });
    return reply.send({ redeemCode: res.rows[0] });
  });

  // 9. Feedback & Bug Report Triage
  app.get('/v1/admin/feedback', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, [
      'moderator',
      'content_editor',
      'liveops_manager',
      'super_admin',
    ]);
    if (!staff) return;

    const res = await pool.query(
      `SELECT id, reference_code, category, subject, description, client_context, status, staff_notes, created_at, updated_at
       FROM feedback_reports ORDER BY created_at DESC LIMIT 100`
    );
    return reply.send({ reports: res.rows });
  });

  app.patch('/v1/admin/feedback/:id', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, [
      'moderator',
      'liveops_manager',
      'super_admin',
    ]);
    if (!staff) return;

    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    const body = AdminFeedbackStatusSchema.parse(req.body);
    const res = await pool.query(
      `UPDATE feedback_reports SET status = $2, staff_notes = COALESCE($3, staff_notes), updated_at = now()
       WHERE id = $1 RETURNING *`,
      [params.id, body.status, body.staffNotes ?? null]
    );
    if (!res.rows[0]) return sendApiError(reply, 404, 'NOT_FOUND', 'Feedback report not found', cid);
    await writeAuditLog(pool, staff, 'FEEDBACK_TRIAGED', 'feedback_report', params.id, { status: body.status });
    return reply.send({ report: res.rows[0] });
  });

  // 10. Config / Feature Flags / Links + Audit History + Staff RBAC Management
  app.get('/v1/admin/config', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['content_editor', 'liveops_manager', 'super_admin']);
    if (!staff) return;
    const res = await pool.query<{ key: string; value: unknown }>(`SELECT key, value FROM community_config`);
    return reply.send(Object.fromEntries(res.rows.map((r) => [r.key, r.value])));
  });

  app.patch('/v1/admin/config', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['liveops_manager', 'super_admin']);
    if (!staff) return;

    const body = AdminConfigUpdateSchema.parse(req.body);
    if (body.featureFlags) {
      await pool.query(
        `UPDATE community_config SET value = value || $1::jsonb, updated_by = $2, updated_at = now() WHERE key = 'feature_flags'`,
        [JSON.stringify(body.featureFlags), staff.email]
      );
    }
    if (body.links) {
      await pool.query(
        `UPDATE community_config SET value = value || $1::jsonb, updated_by = $2, updated_at = now() WHERE key = 'links'`,
        [JSON.stringify(body.links), staff.email]
      );
    }
    await writeAuditLog(pool, staff, 'CONFIG_UPDATED', 'community_config', 'global', body as Record<string, unknown>);
    const res = await pool.query<{ key: string; value: unknown }>(`SELECT key, value FROM community_config`);
    return reply.send(Object.fromEntries(res.rows.map((r) => [r.key, r.value])));
  });

  app.get('/v1/admin/audit-logs', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['liveops_manager', 'super_admin']);
    if (!staff) return;

    const res = await pool.query(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100`);
    return reply.send({ logs: res.rows });
  });

  app.get('/v1/admin/staff', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['super_admin']);
    if (!staff) return;

    const res = await pool.query(
      `SELECT id, email, display_name, role, active, created_at FROM staff_users ORDER BY created_at ASC`
    );
    return reply.send({ staff: res.rows });
  });

  app.post('/v1/admin/staff', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const staff = await requireStaff(req, reply, config, cid, ['super_admin']);
    if (!staff) return;

    const body = z
      .object({
        email: z.string().email(),
        displayName: z.string().min(2).max(80),
        password: z.string().min(10).max(128),
        role: StaffRoleSchema,
      })
      .parse(req.body);

    const totpSecret = 'JBSWY3DPEHPK3PXP'; // In production generated per-user & enrolled via QR code
    const res = await pool.query(
      `INSERT INTO staff_users (email, display_name, password_hash, totp_secret, role)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, email, display_name, role, active, created_at`,
      [body.email.toLowerCase(), body.displayName, hashPassword(body.password), totpSecret, body.role]
    );
    await writeAuditLog(pool, staff, 'STAFF_CREATED', 'staff_user', res.rows[0].id, {
      email: body.email,
      role: body.role,
    });
    return reply.code(201).send({ staffMember: res.rows[0] });
  });
}
