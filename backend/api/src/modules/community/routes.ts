import crypto from 'node:crypto';
import {
  AnalyticsEventRequestSchema,
  BalanceVoteStatusSchema,
  ClaimMilestoneRequestSchema,
  CreatorCategorySchema,
  FeedbackRequestSchema,
  MarkNotificationReadRequestSchema,
  RedeemCodeRequestSchema,
  SessionExchangeRequestSchema,
  SubmitBalanceVoteRequestSchema,
  SubmitPollVoteRequestSchema,
  SupportedLocaleSchema,
} from '@minimyths/contracts';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import { withTransaction } from '../../db.js';
import { emitCloudWatchEmf, extractCorrelationId, sendApiError } from '../../observability.js';
import { hmacSha256Hex, sanitizeMarkdownText, sha256Hex, timingSafeEqualHex } from '../../security.js';
import {
  createSignedNativeGrant,
  exchangeGrantForSession,
  requireAuthenticatedPlayer,
  resolveOptionalPlayerSession,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from '../auth/session.js';
import type { GameEconomyPort, RewardType } from '../economy/port.js';
import { computeNotificationSummary } from './notifications.js';

const IngestContributionSchema = z.object({
  externalPlayerId: z.string().min(2).max(128),
  externalMatchId: z.string().min(4).max(128),
  seasonCode: z.string().min(2).max(32),
  contributionDelta: z.number().int().positive().max(20).default(1),
  verifiedAt: z.string().datetime().optional(),
});

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getUtcDayBounds() {
  const now = new Date();
  const voteDateUtc = now.toISOString().slice(0, 10);
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  const secondsRemaining = Math.max(0, Math.floor((reset.getTime() - now.getTime()) / 1000));
  return {
    now,
    voteDateUtc,
    resetsAtUtc: reset.toISOString(),
    secondsRemaining,
    currentMonthKey: voteDateUtc.slice(0, 7),
  };
}

function resolveTranslation(
  row: { title: string; summary: string; body_markdown: string; translations: Record<string, { title?: string; summary?: string; bodyMarkdown?: string }> | null },
  locale: string
) {
  const tr = row.translations?.[locale];
  return {
    title: tr?.title || row.title,
    summary: tr?.summary || row.summary,
    bodyMarkdown: tr?.bodyMarkdown || row.body_markdown,
    resolvedLocale: SupportedLocaleSchema.safeParse(locale).success ? (locale as 'en' | 'es' | 'ta' | 'hi' | 'ar') : 'en',
  };
}

function resolvePreferredVideoLanguage(locale?: string): string {
  const base = (locale ?? 'en').toLowerCase().split(/[-_]/)[0] ?? 'en';
  switch (base) {
    case 'es':
      return 'Spanish';
    case 'ta':
      return 'Tamil';
    case 'hi':
      return 'Hindi';
    case 'ar':
      return 'Arabic';
    case 'en':
    default:
      return 'English';
  }
}

export function registerCommunityRoutes(
  app: FastifyInstance,
  pool: Pool,
  config: AppConfig,
  economy: GameEconomyPort
) {
  // Dev/Preview/Staging helper to mint signed single-use native grants (disabled in production)
  app.post('/v1/dev/issue-grant', async (req, reply) => {
    const cid = extractCorrelationId(req);
    if (config.APP_ENV === 'production') {
      return sendApiError(reply, 404, 'NOT_FOUND', 'Route unavailable in production.', cid);
    }
    const body = z
      .object({
        externalPlayerId: z.string().min(2).max(128).default('player_demo_001'),
        playerTag: z.string().min(2).max(32).default('#MYTH001'),
        displayName: z.string().min(1).max(40).default('AegisHero'),
        locale: SupportedLocaleSchema.default('en'),
      })
      .parse(req.body ?? {});

    const grant = createSignedNativeGrant(
      {
        externalPlayerId: body.externalPlayerId,
        playerTag: body.playerTag,
        displayName: body.displayName,
        avatarCharacterId: 'hercules',
        arenaLeague: 'Pantheon Challenger',
        locale: body.locale,
      },
      config.GRANT_HMAC_SECRET,
      180
    );
    return reply.header('Cache-Control', 'no-store').send({ grant });
  });

  // 1. Session Exchange (single-use native grant -> HttpOnly session + CSRF)
  app.post('/v1/session/exchange', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const parsed = SessionExchangeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendApiError(reply, 400, 'INVALID_REQUEST', parsed.error.issues[0]?.message ?? 'Invalid grant request', cid);
    }
    try {
      const result = await exchangeGrantForSession(
        pool,
        config,
        parsed.data.grant,
        parsed.data.platform,
        parsed.data.appVersion,
        parsed.data.locale
      );
      setSessionCookie(reply, result.sessionCookieToken, config.APP_ENV === 'production');
      emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'SessionExchanged', 1, 'Count', { Env: config.APP_ENV });
      return reply.header('Cache-Control', 'private, no-store').send({
        csrfToken: result.csrfToken,
        expiresAt: result.expiresAt,
        player: {
          playerTag: result.player.playerTag,
          displayName: result.player.displayName,
          avatarCharacterId: result.player.avatarCharacterId,
          arenaLeague: result.player.arenaLeague,
          preferences: {
            locale: SupportedLocaleSchema.parse(result.player.locale),
            sfxEnabled: result.player.sfxEnabled,
            musicEnabled: result.player.musicEnabled,
            reducedMotion: false,
            safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
          },
        },
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : 'GRANT_FAILED';
      return sendApiError(reply, 401, code, 'Session grant rejected or expired.', cid);
    }
  });

  app.post('/v1/session/logout', async (req, reply) => {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (token && typeof token === 'string') {
      await pool.query(`UPDATE player_sessions SET revoked_at = now() WHERE session_hash = $1`, [sha256Hex(token)]);
    }
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return reply.header('Cache-Control', 'private, no-store').send({ ok: true });
  });

  // Account Deletion / Privacy Data Erasure
  app.post('/v1/account/delete-data', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await requireAuthenticatedPlayer(pool, req, reply, cid);
    if (!player) return;

    await withTransaction(pool, async (client) => {
      await client.query(`UPDATE player_sessions SET revoked_at = now() WHERE player_id = $1`, [player.id]);
      await client.query(`DELETE FROM player_notification_reads WHERE player_id = $1`, [player.id]);
      await client.query(`UPDATE feedback_reports SET player_id = NULL WHERE player_id = $1`, [player.id]);
      await client.query(
        `UPDATE players SET
           display_name = 'Deleted Player',
           player_tag = '#DELETED',
           deleted_at = now(),
           updated_at = now()
         WHERE id = $1`,
        [player.id]
      );
    });
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return reply.header('Cache-Control', 'private, no-store').send({ deleted: true });
  });

  // 2. Bootstrap
  app.get('/v1/bootstrap', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await resolveOptionalPlayerSession(pool, req);

    const cfgRes = await pool.query<{ key: string; value: Record<string, unknown> }>(
      `SELECT key, value FROM community_config WHERE key IN ('feature_flags', 'links')`
    );
    const cfgMap = Object.fromEntries(cfgRes.rows.map((r) => [r.key, r.value]));

    const featureFlags = {
      balanceVotingEnabled: true,
      pollsEnabled: true,
      creatorsEnabled: true,
      seasonalEventEnabled: true,
      redeemCodesEnabled: true,
      bugReportsEnabled: true,
      ...(cfgMap.feature_flags ?? {}),
    };
    const links = {
      discordUrl: (cfgMap.links?.discordUrl as string | null) ?? null,
      youtubeUrl: (cfgMap.links?.youtubeUrl as string | null) ?? null,
      redditUrl: (cfgMap.links?.redditUrl as string | null) ?? null,
      becomeCreatorUrl: (cfgMap.links?.becomeCreatorUrl as string | null) ?? null,
    };

    const notifications = await computeNotificationSummary(pool, player?.id ?? null);
    emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'CommunityOpened', 1, 'Count', {
      Authenticated: String(Boolean(player)),
    });

    return reply
      .header('Cache-Control', 'private, no-store')
      .header('x-correlation-id', cid)
      .send({
        serverTimeUtc: new Date().toISOString(),
        authenticated: Boolean(player),
        player: player
          ? {
              playerTag: player.playerTag,
              displayName: player.displayName,
              avatarCharacterId: player.avatarCharacterId,
              arenaLeague: player.arenaLeague,
              preferences: {
                locale: SupportedLocaleSchema.safeParse(player.locale).success
                  ? (player.locale as 'en' | 'es' | 'ta' | 'hi' | 'ar')
                  : 'en',
                sfxEnabled: player.sfxEnabled,
                musicEnabled: player.musicEnabled,
                reducedMotion: false,
                safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
              },
            }
          : null,
        csrfToken: player?.csrfToken ?? null,
        sessionExpiresAt: player?.sessionExpiresAt ?? null,
        featureFlags,
        links,
        notifications,
      });
  });

  // 3. News & Announcements
  app.get('/v1/news', async (req, reply) => {
    const query = z
      .object({
        locale: z.string().default('en'),
        limit: z.coerce.number().int().min(1).max(50).default(12),
        cursor: z.coerce.number().int().min(0).default(0),
      })
      .parse(req.query ?? {});

    const player = await resolveOptionalPlayerSession(pool, req);

    const rowsRes = await pool.query<{
      id: string;
      slug: string;
      category: 'update' | 'patch_notes' | 'sneak_peek' | 'balance' | 'season' | 'service';
      title: string;
      summary: string;
      body_markdown: string;
      hero_image_base: string;
      hero_accent: string;
      pinned: boolean;
      priority: number;
      translations: Record<string, { title?: string; summary?: string; bodyMarkdown?: string }> | null;
      published_at: Date;
      expires_at: Date | null;
      is_read: boolean;
    }>(
      `SELECT a.id, a.slug, a.category, a.title, a.summary, a.body_markdown,
              a.hero_image_base, a.hero_accent, a.pinned, a.priority,
              a.translations, a.published_at, a.expires_at,
              EXISTS(
                SELECT 1 FROM player_notification_reads r
                WHERE r.player_id = $1 AND r.target_type = 'announcement' AND r.target_id = a.id::text
              ) AS is_read
       FROM announcements a
       WHERE a.workflow_state = 'published'
         AND (a.published_at IS NULL OR a.published_at <= now())
         AND (a.expires_at IS NULL OR a.expires_at > now())
       ORDER BY a.pinned DESC, a.priority DESC, a.published_at DESC`,
      [player?.id ?? '00000000-0000-0000-0000-000000000000']
    );

    const mapped = rowsRes.rows.map((r) => {
      const tr = resolveTranslation(r, query.locale);
      return {
        id: r.id,
        slug: r.slug,
        category: r.category,
        title: tr.title,
        summary: tr.summary,
        heroImageUrl: `${r.hero_image_base}.png`,
        heroWebpUrl: `${r.hero_image_base}.webp`,
        heroAvifUrl: `${r.hero_image_base}.avif`,
        heroAccent: r.hero_accent,
        pinned: r.pinned,
        priority: r.priority,
        publishedAt: r.published_at.toISOString(),
        expiresAt: r.expires_at ? r.expires_at.toISOString() : null,
        locale: tr.resolvedLocale,
        isRead: player ? r.is_read : true,
      };
    });

    const pageItems = mapped.slice(query.cursor, query.cursor + query.limit);
    const nextCursor = query.cursor + query.limit < mapped.length ? String(query.cursor + query.limit) : null;

    return reply
      .header('Cache-Control', player ? 'private, no-store' : 'public, max-age=60')
      .send({
        carousel: mapped.slice(0, 5),
        items: pageItems,
        nextCursor,
        total: mapped.length,
      });
  });

  app.get('/v1/news/:id', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
    if (!params.success) {
      return sendApiError(reply, 400, 'INVALID_ID', 'Invalid announcement identifier.', cid);
    }
    const query = z.object({ locale: z.string().default('en') }).parse(req.query ?? {});
    const player = await resolveOptionalPlayerSession(pool, req);

    const res = await pool.query<{
      id: string;
      slug: string;
      category: 'update' | 'patch_notes' | 'sneak_peek' | 'balance' | 'season' | 'service';
      title: string;
      summary: string;
      body_markdown: string;
      hero_image_base: string;
      hero_accent: string;
      pinned: boolean;
      priority: number;
      translations: Record<string, { title?: string; summary?: string; bodyMarkdown?: string }> | null;
      published_at: Date;
      expires_at: Date | null;
      created_by: string;
    }>(
      `SELECT id, slug, category, title, summary, body_markdown, hero_image_base, hero_accent,
              pinned, priority, translations, published_at, expires_at, created_by
       FROM announcements
       WHERE id = $1 AND workflow_state = 'published'
         AND (expires_at IS NULL OR expires_at > now())`,
      [params.data.id]
    );

    const row = res.rows[0];
    if (!row) {
      return sendApiError(reply, 404, 'NOT_FOUND', 'Announcement not found or expired.', cid);
    }

    if (player) {
      await pool.query(
        `INSERT INTO player_notification_reads (player_id, target_type, target_id)
         VALUES ($1, 'announcement', $2)
         ON CONFLICT DO NOTHING`,
        [player.id, row.id]
      );
    }

    const tr = resolveTranslation(row, query.locale);
    return reply.header('Cache-Control', 'private, no-store').send({
      id: row.id,
      slug: row.slug,
      category: row.category,
      title: tr.title,
      summary: tr.summary,
      bodyMarkdown: sanitizeMarkdownText(tr.bodyMarkdown),
      heroImageUrl: `${row.hero_image_base}.png`,
      heroWebpUrl: `${row.hero_image_base}.webp`,
      heroAvifUrl: `${row.hero_image_base}.avif`,
      heroAccent: row.hero_accent,
      pinned: row.pinned,
      priority: row.priority,
      publishedAt: row.published_at.toISOString(),
      expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
      locale: tr.resolvedLocale,
      isRead: true,
      authorDisplay: 'Mini Myths Dev Team',
      tags: [row.category],
    });
  });

  // 4. Roster
  app.get('/v1/roster', async (_req, reply) => {
    const res = await pool.query<{
      id: string;
      slug: string;
      name: string;
      role: 'Myth' | 'Champion';
      mythology: string;
      portrait_base_path: string;
      accent_color: string;
      tagline: string;
    }>(
      `SELECT id, slug, name, role, mythology, portrait_base_path, accent_color, tagline
       FROM characters WHERE eligible_for_balance_vote = TRUE ORDER BY sort_order ASC, name ASC`
    );

    return reply.header('Cache-Control', 'public, max-age=300, s-maxage=300').send({
      characters: res.rows.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        role: c.role,
        mythology: c.mythology,
        portraitUrl: `${c.portrait_base_path}.png`,
        portraitWebpUrl: `${c.portrait_base_path}.webp`,
        portraitAvifUrl: `${c.portrait_base_path}.avif`,
        accentColor: c.accent_color,
        tagline: c.tagline,
      })),
    });
  });

  // 5. Daily Buff or Nerf Voting (NO current-month leaks EVER)
  app.get('/v1/balance-votes/today', async (req, reply) => {
    const bounds = getUtcDayBounds();
    const player = await resolveOptionalPlayerSession(pool, req);

    let todayVote: { buffCharacterId: string; nerfCharacterId: string } | null = null;
    if (player) {
      const voteRes = await pool.query<{ buff_character_id: string; nerf_character_id: string }>(
        `SELECT buff_character_id, nerf_character_id
         FROM balance_votes
         WHERE player_id = $1 AND vote_date_utc = (now() AT TIME ZONE 'UTC')::date
         LIMIT 1`,
        [player.id]
      );
      if (voteRes.rows[0]) {
        todayVote = {
          buffCharacterId: voteRes.rows[0].buff_character_id,
          nerfCharacterId: voteRes.rows[0].nerf_character_id,
        };
      }
    }

    const payload = BalanceVoteStatusSchema.parse({
      voteDateUtc: bounds.voteDateUtc,
      resetsAtUtc: bounds.resetsAtUtc,
      secondsRemaining: bounds.secondsRemaining,
      hasVotedToday: Boolean(todayVote),
      todayVote,
    });

    return reply.header('Cache-Control', 'private, no-store').send(payload);
  });

  app.post('/v1/balance-votes', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await requireAuthenticatedPlayer(pool, req, reply, cid);
    if (!player) return;

    const parsed = SubmitBalanceVoteRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendApiError(reply, 400, 'INVALID_VOTE', parsed.error.issues[0]?.message ?? 'Invalid vote choices', cid);
    }

    const charsRes = await pool.query<{ id: string }>(
      `SELECT id FROM characters WHERE eligible_for_balance_vote = TRUE AND id = ANY($1::text[])`,
      [[parsed.data.buffCharacterId, parsed.data.nerfCharacterId]]
    );
    if (charsRes.rows.length !== 2) {
      return sendApiError(reply, 400, 'INVALID_CHARACTER', 'Selected characters are not eligible.', cid);
    }

    const bounds = getUtcDayBounds();
    try {
      await pool.query(
        `INSERT INTO balance_votes (player_id, vote_date_utc, month_key, buff_character_id, nerf_character_id)
         VALUES ($1, (now() AT TIME ZONE 'UTC')::date, to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'), $2, $3)`,
        [player.id, parsed.data.buffCharacterId, parsed.data.nerfCharacterId]
      );
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        return sendApiError(
          reply,
          409,
          'DUPLICATE_DAILY_VOTE',
          'You have already submitted your daily balance vote for today.',
          cid
        );
      }
      throw err;
    }

    emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'BalanceVoteSubmitted', 1, 'Count');

    const statusPayload = BalanceVoteStatusSchema.parse({
      voteDateUtc: bounds.voteDateUtc,
      resetsAtUtc: bounds.resetsAtUtc,
      secondsRemaining: bounds.secondsRemaining,
      hasVotedToday: true,
      todayVote: {
        buffCharacterId: parsed.data.buffCharacterId,
        nerfCharacterId: parsed.data.nerfCharacterId,
      },
    });
    return reply.header('Cache-Control', 'private, no-store').send(statusPayload);
  });

  // Historical Published Monthly Balance Reports ONLY (never current month)
  app.get('/v1/balance-reports', async (_req, reply) => {
    const res = await pool.query<{
      id: string;
      month_key: string;
      month_label: string;
      published_at: Date;
      participation_tier: string;
      top_buffs: unknown;
      top_nerfs: unknown;
      developer_summary: string | null;
    }>(
      `SELECT id, month_key, month_label, published_at, participation_tier,
              top_buffs, top_nerfs, developer_summary
       FROM balance_monthly_reports
       WHERE workflow_state = 'published'
         AND month_key < to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM')
       ORDER BY month_key DESC`
    );

    return reply.header('Cache-Control', 'public, max-age=300, s-maxage=300').send({
      reports: res.rows.map((r) => ({
        id: r.id,
        monthKey: r.month_key,
        monthLabel: r.month_label,
        publishedAt: r.published_at.toISOString(),
        participationTier: r.participation_tier,
        topBuffs: r.top_buffs,
        topNerfs: r.top_nerfs,
        developerSummary: r.developer_summary,
      })),
    });
  });

  // 6. General Community Polls (counts hidden until player votes)
  async function loadActivePollForPlayer(playerId: string | null) {
    const pollRes = await pool.query<{
      id: string;
      question: string;
      description: string | null;
      closes_at: Date;
    }>(
      `SELECT id, question, description, closes_at
       FROM polls
       WHERE workflow_state = 'published' AND starts_at <= now() AND closes_at > now()
       ORDER BY starts_at DESC LIMIT 1`
    );
    const poll = pollRes.rows[0];
    if (!poll) return null;

    const optionsRes = await pool.query<{ id: string; label: string; votes: string }>(
      `SELECT po.id, po.label, COUNT(pv.id)::text AS votes
       FROM poll_options po
       LEFT JOIN poll_votes pv ON pv.option_id = po.id AND pv.poll_id = po.poll_id
       WHERE po.poll_id = $1
       GROUP BY po.id, po.label, po.sort_order
       ORDER BY po.sort_order ASC`,
      [poll.id]
    );

    let selectedOptionId: string | null = null;
    if (playerId) {
      const myVoteRes = await pool.query<{ option_id: string }>(
        `SELECT option_id FROM poll_votes WHERE poll_id = $1 AND player_id = $2 LIMIT 1`,
        [poll.id, playerId]
      );
      selectedOptionId = myVoteRes.rows[0]?.option_id ?? null;
    }

    const hasVoted = Boolean(selectedOptionId);
    const totalVotes = optionsRes.rows.reduce((sum, r) => sum + Number(r.votes), 0);
    const secondsRemaining = Math.max(0, Math.floor((poll.closes_at.getTime() - Date.now()) / 1000));

    return {
      id: poll.id,
      question: poll.question,
      description: poll.description,
      closesAt: poll.closes_at.toISOString(),
      secondsRemaining,
      hasVoted,
      selectedOptionId,
      ...(hasVoted ? { totalVotes } : {}),
      options: optionsRes.rows.map((opt) => {
        const count = Number(opt.votes);
        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        return {
          id: opt.id,
          label: opt.label,
          ...(hasVoted ? { voteCount: count, percentage: pct } : {}),
        };
      }),
    };
  }

  app.get('/v1/polls/active', async (req, reply) => {
    const player = await resolveOptionalPlayerSession(pool, req);
    const poll = await loadActivePollForPlayer(player?.id ?? null);
    return reply.header('Cache-Control', 'private, no-store').send({ poll });
  });

  app.post('/v1/polls/:id/vote', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await requireAuthenticatedPlayer(pool, req, reply, cid);
    if (!player) return;

    const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
    if (!params.success) {
      return sendApiError(reply, 400, 'INVALID_POLL', 'Invalid poll identifier.', cid);
    }
    const parsed = SubmitPollVoteRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendApiError(reply, 400, 'INVALID_OPTION', 'Invalid option selection.', cid);
    }

    const validRes = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM polls p
         JOIN poll_options po ON po.poll_id = p.id
         WHERE p.id = $1 AND po.id = $2
           AND p.workflow_state = 'published' AND p.starts_at <= now() AND p.closes_at > now()
       ) AS exists`,
      [params.data.id, parsed.data.optionId]
    );
    if (!validRes.rows[0]?.exists) {
      return sendApiError(reply, 400, 'POLL_UNAVAILABLE', 'Poll is closed or option is invalid.', cid);
    }

    try {
      await pool.query(
        `INSERT INTO poll_votes (poll_id, player_id, option_id) VALUES ($1, $2, $3)`,
        [params.data.id, player.id, parsed.data.optionId]
      );
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        return sendApiError(reply, 409, 'DUPLICATE_POLL_VOTE', 'You have already voted in this poll.', cid);
      }
      throw err;
    }

    emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'PollVoteSubmitted', 1, 'Count');
    const updated = await loadActivePollForPlayer(player.id);
    return reply.header('Cache-Control', 'private, no-store').send({ poll: updated });
  });

  app.get('/v1/polls/archive', async (_req, reply) => {
    const pollsRes = await pool.query<{ id: string; question: string; closes_at: Date }>(
      `SELECT id, question, closes_at FROM polls
       WHERE workflow_state = 'archived' OR closes_at <= now()
       ORDER BY closes_at DESC LIMIT 20`
    );

    const polls = [];
    for (const p of pollsRes.rows) {
      const opts = await pool.query<{ id: string; label: string; votes: string }>(
        `SELECT po.id, po.label, COUNT(pv.id)::text AS votes
         FROM poll_options po
         LEFT JOIN poll_votes pv ON pv.option_id = po.id AND pv.poll_id = po.poll_id
         WHERE po.poll_id = $1
         GROUP BY po.id, po.label, po.sort_order
         ORDER BY po.sort_order ASC`,
        [p.id]
      );
      const totalVotes = opts.rows.reduce((s, r) => s + Number(r.votes), 0);
      polls.push({
        id: p.id,
        question: p.question,
        closedAt: p.closes_at.toISOString(),
        totalVotes,
        options: opts.rows.map((o) => {
          const voteCount = Number(o.votes);
          return {
            id: o.id,
            label: o.label,
            voteCount,
            percentage: totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0,
          };
        }),
      });
    }

    return reply.header('Cache-Control', 'public, max-age=300, s-maxage=300').send({ polls });
  });

  // 7. Creators Tab
  app.get('/v1/creators/featured', async (req, reply) => {
    const query = z
      .object({
        locale: z.string().optional(),
      })
      .parse(req.query ?? {});
    const preferredLanguage = resolvePreferredVideoLanguage(query.locale);

    const res = await pool.query<{
      id: string;
      title: string;
      creator_name: string;
      creator_channel_url: string;
      video_url: string;
      thumbnail_base: string;
      duration_seconds: number;
      language: string;
      category: 'Guides' | 'Gameplay' | 'Highlights';
      game_version: string;
      published_at: Date;
    }>(
      `SELECT id, title, creator_name, creator_channel_url, video_url, thumbnail_base,
              duration_seconds, language, category, game_version, published_at
       FROM creator_videos
       WHERE workflow_state = 'published' AND is_featured = TRUE
       ORDER BY
         CASE
           WHEN LOWER(language) = LOWER($1) THEN 0
           WHEN LOWER(language) = 'english' THEN 1
           ELSE 2
         END ASC,
         sort_order ASC,
         published_at DESC
       LIMIT 5`,
      [preferredLanguage]
    );

    const mapRow = (v: (typeof res.rows)[number]) => ({
      id: v.id,
      title: v.title,
      creatorName: v.creator_name,
      creatorChannelUrl: v.creator_channel_url,
      videoUrl: v.video_url,
      thumbnailUrl: `${v.thumbnail_base}.png`,
      thumbnailWebpUrl: `${v.thumbnail_base}.webp`,
      durationSeconds: v.duration_seconds,
      durationFormatted: formatDuration(v.duration_seconds),
      language: v.language,
      category: v.category,
      gameVersion: v.game_version,
      publishedAt: v.published_at.toISOString(),
      isFeatured: true,
    });
    const featuredList = res.rows.map(mapRow);
    return reply.header('Cache-Control', 'public, max-age=60, s-maxage=60').send({
      featured: featuredList[0] ?? null,
      featuredList,
    });
  });

  app.get('/v1/creators/videos', async (req, reply) => {
    const query = z
      .object({
        locale: z.string().optional(),
        language: z.string().default('All'),
        category: CreatorCategorySchema.default('All'),
        cursor: z.coerce.number().int().min(0).default(0),
        limit: z.coerce.number().int().min(1).max(30).default(3),
      })
      .parse(req.query ?? {});
    const preferredLanguage = resolvePreferredVideoLanguage(query.locale);

    const langsRes = await pool.query<{ language: string }>(
      `SELECT DISTINCT language FROM creator_videos
       WHERE workflow_state = 'published' AND is_featured = FALSE
       ORDER BY language ASC`
    );

    const conditions = [`workflow_state = 'published'`, `is_featured = FALSE`];
    const params: unknown[] = [];

    if (query.language !== 'All') {
      params.push(query.language);
      conditions.push(`language = $${params.length}`);
    }
    if (query.category !== 'All') {
      params.push(query.category);
      conditions.push(`category = $${params.length}`);
    }

    const whereClause = conditions.join(' AND ');
    const countRes = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM creator_videos WHERE ${whereClause}`,
      params
    );
    const totalMatching = Number(countRes.rows[0]?.cnt ?? 0);

    params.push(preferredLanguage, query.limit, query.cursor);
    const prefIdx = params.length - 2;
    const limitIdx = params.length - 1;
    const offsetIdx = params.length;
    const listRes = await pool.query<{
      id: string;
      title: string;
      creator_name: string;
      creator_channel_url: string;
      video_url: string;
      thumbnail_base: string;
      duration_seconds: number;
      language: string;
      category: 'Guides' | 'Gameplay' | 'Highlights';
      game_version: string;
      published_at: Date;
    }>(
      `SELECT id, title, creator_name, creator_channel_url, video_url, thumbnail_base,
              duration_seconds, language, category, game_version, published_at
       FROM creator_videos
       WHERE ${whereClause}
       ORDER BY
         CASE
           WHEN LOWER(language) = LOWER($${prefIdx}) THEN 0
           WHEN LOWER(language) = 'english' THEN 1
           ELSE 2
         END ASC,
         sort_order ASC,
         published_at DESC
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      params
    );

    const nextCursor =
      query.cursor + listRes.rows.length < totalMatching
        ? String(query.cursor + listRes.rows.length)
        : null;

    return reply.header('Cache-Control', 'public, max-age=60, s-maxage=60').send({
      items: listRes.rows.map((v) => ({
        id: v.id,
        title: v.title,
        creatorName: v.creator_name,
        creatorChannelUrl: v.creator_channel_url,
        videoUrl: v.video_url,
        thumbnailUrl: `${v.thumbnail_base}.png`,
        thumbnailWebpUrl: `${v.thumbnail_base}.webp`,
        durationSeconds: v.duration_seconds,
        durationFormatted: formatDuration(v.duration_seconds),
        language: v.language,
        category: v.category,
        gameVersion: v.game_version,
        publishedAt: v.published_at.toISOString(),
        isFeatured: false,
      })),
      nextCursor,
      totalMatching,
      availableLanguages: ['All', ...langsRes.rows.map((r) => r.language)],
    });
  });

  // 8. Events Tab: Seasonal Community Challenge + Authoritative Contributions + Idempotent Claims
  app.get('/v1/events/community', async (req, reply) => {
    const player = await resolveOptionalPlayerSession(pool, req);

    const evRes = await pool.query<{
      id: string;
      season_code: string;
      season_name: string;
      title: string;
      description: string;
      objective_label: string;
      banner_base: string;
      starts_at: Date;
      ends_at: Date;
      claim_grace_ends_at: Date;
      target_count: string;
      minimum_contribution: number;
      global_progress: string;
    }>(
      `SELECT id, season_code, season_name, title, description, objective_label, banner_base,
              starts_at, ends_at, claim_grace_ends_at, target_count, minimum_contribution, global_progress
       FROM seasonal_events
       WHERE workflow_state = 'published'
       ORDER BY starts_at DESC LIMIT 1`
    );

    const ev = evRes.rows[0];
    if (!ev) {
      return reply.header('Cache-Control', 'private, no-store').send({ event: null });
    }

    const nowMs = Date.now();
    let status: 'upcoming' | 'active' | 'grace_period' | 'ended' = 'active';
    if (nowMs < ev.starts_at.getTime()) status = 'upcoming';
    else if (nowMs > ev.claim_grace_ends_at.getTime()) status = 'ended';
    else if (nowMs > ev.ends_at.getTime()) status = 'grace_period';

    let playerContribution = 0;
    if (player) {
      const cRes = await pool.query<{ total_contribution: number }>(
        `SELECT total_contribution FROM player_event_contributions WHERE event_id = $1 AND player_id = $2`,
        [ev.id, player.id]
      );
      playerContribution = cRes.rows[0]?.total_contribution ?? 0;
    }

    const milestonesRes = await pool.query<{
      id: string;
      title: string;
      reward_type: RewardType;
      reward_amount: number;
      icon_base: string;
      target_count: string;
      is_bonus: boolean;
      claim_status: string | null;
      receipt_id: string | null;
      claimed_at: Date | null;
    }>(
      `SELECT m.id, m.title, m.reward_type, m.reward_amount, m.icon_base, m.target_count, m.is_bonus,
              mc.status AS claim_status, mc.receipt_id, mc.claimed_at
       FROM event_milestones m
       LEFT JOIN milestone_claims mc
         ON mc.milestone_id = m.id AND mc.event_id = m.event_id AND mc.player_id = $2
       WHERE m.event_id = $1
       ORDER BY m.sort_order ASC, m.target_count ASC`,
      [ev.id, player?.id ?? '00000000-0000-0000-0000-000000000000']
    );

    const globalProgress = Number(ev.global_progress);
    const eligible = player ? playerContribution >= ev.minimum_contribution : false;

    const milestones = milestonesRes.rows.map((m) => {
      const target = Number(m.target_count);
      let mStatus: 'claimed' | 'claimable' | 'locked_progress' | 'locked_ineligible' | 'expired' | 'pending_reconciliation' =
        'locked_progress';

      if (m.claim_status === 'claimed') {
        mStatus = 'claimed';
      } else if (m.claim_status === 'pending_reconciliation' || m.claim_status === 'pending_grant') {
        mStatus = 'pending_reconciliation';
      } else if (status === 'ended') {
        mStatus = 'expired';
      } else if (globalProgress < target) {
        mStatus = 'locked_progress';
      } else if (!eligible) {
        mStatus = 'locked_ineligible';
      } else {
        mStatus = 'claimable';
      }

      return {
        id: m.id,
        title: m.title,
        rewardType: m.reward_type,
        rewardAmount: m.reward_amount,
        iconUrl: `${m.icon_base}.png`,
        targetCount: target,
        isBonus: m.is_bonus,
        status: mStatus,
        claimedAt: m.claimed_at ? m.claimed_at.toISOString() : null,
        receiptId: m.receipt_id ?? null,
      };
    });

    const hasBonusMilestones = milestones.some((m) => m.isBonus);

    return reply.header('Cache-Control', 'private, no-store').send({
      event: {
        id: ev.id,
        seasonCode: ev.season_code,
        seasonName: ev.season_name,
        title: ev.title,
        description: ev.description,
        objectiveLabel: ev.objective_label,
        bannerUrl: `${ev.banner_base}.png`,
        startsAt: ev.starts_at.toISOString(),
        endsAt: ev.ends_at.toISOString(),
        claimGraceEndsAt: ev.claim_grace_ends_at.toISOString(),
        serverNow: new Date(nowMs).toISOString(),
        status,
        globalProgress,
        targetCount: Number(ev.target_count),
        minimumContribution: ev.minimum_contribution,
        hasBonusMilestones,
        milestones,
      },
    });
  });

  app.get('/v1/events/contribution', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await requireAuthenticatedPlayer(pool, req, reply, cid, false);
    if (!player) return;

    const evRes = await pool.query<{ id: string; minimum_contribution: number }>(
      `SELECT id, minimum_contribution FROM seasonal_events WHERE workflow_state = 'published' ORDER BY starts_at DESC LIMIT 1`
    );
    const ev = evRes.rows[0];
    if (!ev) {
      return sendApiError(reply, 404, 'NO_ACTIVE_EVENT', 'No active seasonal event.', cid);
    }

    const contribRes = await pool.query<{ total_contribution: number; last_verified_match_at: Date | null }>(
      `SELECT total_contribution, last_verified_match_at FROM player_event_contributions WHERE event_id = $1 AND player_id = $2`,
      [ev.id, player.id]
    );
    const count = contribRes.rows[0]?.total_contribution ?? 0;
    const lastMatch = contribRes.rows[0]?.last_verified_match_at ?? null;

    return reply.header('Cache-Control', 'private, no-store').send({
      eventId: ev.id,
      contributionCount: count,
      minimumRequired: ev.minimum_contribution,
      isEligible: count >= ev.minimum_contribution,
      remainingToEligibility: Math.max(0, ev.minimum_contribution - count),
      lastVerifiedMatchAt: lastMatch ? lastMatch.toISOString() : null,
    });
  });

  // Authoritative Server-to-Server Battle Contribution Webhook (NEVER callable from WebView!)
  app.post('/v1/events/contributions/ingest', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const sig = req.headers['x-game-signature'];
    const rawBody = JSON.stringify(req.body ?? {});
    const expected = hmacSha256Hex(config.GAME_WEBHOOK_SECRET, rawBody);
    if (typeof sig !== 'string' || !timingSafeEqualHex(sig, expected)) {
      return sendApiError(reply, 401, 'INVALID_SIGNATURE', 'Untrusted battle contribution source.', cid);
    }

    const parsed = IngestContributionSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendApiError(reply, 400, 'INVALID_CONTRIBUTION', parsed.error.issues[0]?.message ?? 'Invalid payload', cid);
    }

    const result = await withTransaction(pool, async (client) => {
      const evRes = await client.query<{ id: string }>(
        `SELECT id FROM seasonal_events
         WHERE season_code = $1 AND workflow_state = 'published'
           AND now() BETWEEN starts_at AND ends_at
         LIMIT 1`,
        [parsed.data.seasonCode]
      );
      const ev = evRes.rows[0];
      if (!ev) {
        return { status: 'ignored_no_active_season' as const };
      }

      const playerRes = await client.query<{ id: string }>(
        `INSERT INTO players (external_player_id, player_tag, display_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (external_player_id) DO UPDATE SET updated_at = now()
         RETURNING id`,
        [parsed.data.externalPlayerId, '#PLAYER', 'Mini Myths Player']
      );
      const playerId = playerRes.rows[0]!.id;

      const ins = await client.query(
        `INSERT INTO verified_battle_contributions (event_id, player_id, external_match_id, contribution_delta, verified_at)
         VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, now()))
         ON CONFLICT (event_id, external_match_id, player_id) DO NOTHING
         RETURNING id`,
        [ev.id, playerId, parsed.data.externalMatchId, parsed.data.contributionDelta, parsed.data.verifiedAt ?? null]
      );

      if (ins.rowCount === 0) {
        return { status: 'deduplicated' as const };
      }

      await client.query(
        `INSERT INTO player_event_contributions (event_id, player_id, total_contribution, last_verified_match_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (event_id, player_id) DO UPDATE SET
           total_contribution = player_event_contributions.total_contribution + EXCLUDED.total_contribution,
           last_verified_match_at = now()`,
        [ev.id, playerId, parsed.data.contributionDelta]
      );

      const updatedEv = await client.query<{ global_progress: string }>(
        `UPDATE seasonal_events SET global_progress = global_progress + $2 WHERE id = $1 RETURNING global_progress`,
        [ev.id, parsed.data.contributionDelta]
      );

      return {
        status: 'recorded' as const,
        globalProgress: Number(updatedEv.rows[0]!.global_progress),
      };
    });

    return reply.header('Cache-Control', 'no-store').send(result);
  });

  // Idempotent, concurrency-safe Milestone Reward Claim
  app.post('/v1/milestones/:id/claim', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await requireAuthenticatedPlayer(pool, req, reply, cid);
    if (!player) return;

    const params = z.object({ id: z.string().min(1).max(64) }).parse(req.params);
    const body = ClaimMilestoneRequestSchema.parse(req.body ?? {});
    const idempotencyKey = body.idempotencyKey ?? `claim:${player.id}:${params.id}`;

    try {
      const outcome = await withTransaction(pool, async (client) => {
        const mRes = await client.query<{
          milestone_id: string;
          title: string;
          reward_type: RewardType;
          reward_amount: number;
          target_count: string;
          event_id: string;
          global_progress: string;
          minimum_contribution: number;
          claim_grace_ends_at: Date;
        }>(
          `SELECT m.id AS milestone_id, m.title, m.reward_type, m.reward_amount, m.target_count,
                  e.id AS event_id, e.global_progress, e.minimum_contribution, e.claim_grace_ends_at
           FROM event_milestones m
           JOIN seasonal_events e ON e.id = m.event_id
           WHERE m.id = $1 AND e.workflow_state = 'published'
           FOR UPDATE OF e`,
          [params.id]
        );
        const row = mRes.rows[0];
        if (!row) {
          throw Object.assign(new Error('Milestone not found'), { httpStatus: 404, code: 'MILESTONE_NOT_FOUND' });
        }

        if (Date.now() > row.claim_grace_ends_at.getTime()) {
          throw Object.assign(new Error('The claim grace period for this season has expired.'), {
            httpStatus: 400,
            code: 'CLAIM_EXPIRED',
          });
        }

        if (Number(row.global_progress) < Number(row.target_count)) {
          throw Object.assign(new Error('Community target has not been reached yet.'), {
            httpStatus: 400,
            code: 'TARGET_NOT_REACHED',
          });
        }

        const contribRes = await client.query<{ total_contribution: number }>(
          `SELECT total_contribution FROM player_event_contributions WHERE event_id = $1 AND player_id = $2`,
          [row.event_id, player.id]
        );
        const playerContrib = contribRes.rows[0]?.total_contribution ?? 0;
        if (playerContrib < row.minimum_contribution) {
          throw Object.assign(
            new Error(`Contribute at least ${row.minimum_contribution} verified duels to qualify.`),
            { httpStatus: 403, code: 'NOT_ELIGIBLE' }
          );
        }

        // Check or insert claim row atomically
        const existingClaimRes = await client.query<{
          id: string;
          status: string;
          receipt_id: string | null;
          claimed_at: Date | null;
          idempotency_key: string;
        }>(
          `SELECT id, status, receipt_id, claimed_at, idempotency_key
           FROM milestone_claims
           WHERE event_id = $1 AND milestone_id = $2 AND player_id = $3
           FOR UPDATE`,
          [row.event_id, row.milestone_id, player.id]
        );

        const existing = existingClaimRes.rows[0];
        if (existing) {
          if (existing.status === 'claimed' && existing.receipt_id) {
            if (existing.idempotency_key === idempotencyKey) {
              return {
                milestoneId: row.milestone_id,
                status: 'claimed' as const,
                receiptId: existing.receipt_id,
                rewardType: row.reward_type,
                rewardAmount: row.reward_amount,
                rewardLabel: row.title,
                claimedAt: (existing.claimed_at ?? new Date()).toISOString(),
              };
            }
            throw Object.assign(new Error('Reward already claimed.'), {
              httpStatus: 409,
              code: 'ALREADY_CLAIMED',
            });
          }

          // Reconcile pending claim!
          const reconciled = await economy.reconcileGrant(client, existing.idempotency_key);
          if (reconciled && reconciled.status === 'granted') {
            await client.query(
              `UPDATE milestone_claims
               SET status = 'claimed', receipt_id = $2, claimed_at = $3, reconciled_at = now()
               WHERE id = $1`,
              [existing.id, reconciled.receiptId, reconciled.grantedAt]
            );
            return {
              milestoneId: row.milestone_id,
              status: 'claimed' as const,
              receiptId: reconciled.receiptId,
              rewardType: row.reward_type,
              rewardAmount: row.reward_amount,
              rewardLabel: row.title,
              claimedAt: reconciled.grantedAt,
            };
          }
          return {
            milestoneId: row.milestone_id,
            status: 'pending_reconciliation' as const,
            receiptId: existing.receipt_id ?? `pending_${existing.id}`,
            rewardType: row.reward_type,
            rewardAmount: row.reward_amount,
            rewardLabel: row.title,
            claimedAt: new Date().toISOString(),
          };
        }

        const insertRes = await client.query<{ id: string }>(
          `INSERT INTO milestone_claims
             (event_id, milestone_id, player_id, idempotency_key, status, reward_type, reward_amount)
           VALUES ($1, $2, $3, $4, 'pending_grant', $5, $6)
           RETURNING id`,
          [row.event_id, row.milestone_id, player.id, idempotencyKey, row.reward_type, row.reward_amount]
        );
        const claimRowId = insertRes.rows[0]!.id;

        const grantResult = await economy.grantReward(client, {
          externalPlayerId: player.externalPlayerId,
          idempotencyKey,
          source: 'community_milestone',
          sourceRef: `${row.event_id}:${row.milestone_id}`,
          rewardType: row.reward_type,
          rewardAmount: row.reward_amount,
          correlationId: cid,
        });

        const finalStatus = grantResult.status === 'granted' ? 'claimed' : 'pending_reconciliation';
        await client.query(
          `UPDATE milestone_claims
           SET status = $2, receipt_id = $3, claimed_at = CASE WHEN $2 = 'claimed' THEN $4::timestamptz ELSE NULL END
           WHERE id = $1`,
          [claimRowId, finalStatus, grantResult.receiptId, grantResult.grantedAt]
        );

        emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'MilestoneClaimed', 1, 'Count', { Status: finalStatus });

        return {
          milestoneId: row.milestone_id,
          status: finalStatus as 'claimed' | 'pending_reconciliation',
          receiptId: grantResult.receiptId,
          rewardType: row.reward_type,
          rewardAmount: row.reward_amount,
          rewardLabel: row.title,
          claimedAt: grantResult.grantedAt,
        };
      });

      return reply.header('Cache-Control', 'private, no-store').send(outcome);
    } catch (err) {
      const e = err as Error & { httpStatus?: number; code?: string };
      return sendApiError(reply, e.httpStatus ?? 500, e.code ?? 'CLAIM_FAILED', e.message, cid, (e.httpStatus ?? 500) >= 500);
    }
  });

  // Weekly Event Calendar
  app.get('/v1/events/calendar', async (_req, reply) => {
    const res = await pool.query<{
      id: string;
      season_code: string;
      week_number: number;
      title: string;
      description: string;
      icon_key: string;
      icon_base: string;
      starts_at: Date;
      ends_at: Date;
      home_screen_key: string;
    }>(
      `SELECT id, season_code, week_number, title, description, icon_key, icon_base, starts_at, ends_at, home_screen_key
       FROM weekly_events
       WHERE workflow_state = 'published'
       ORDER BY week_number ASC, starts_at ASC`
    );

    const nowMs = Date.now();
    return reply.header('Cache-Control', 'public, max-age=60, s-maxage=60').send({
      seasonName: 'Season 1',
      serverNow: new Date(nowMs).toISOString(),
      weeks: res.rows.map((w) => {
        const startMs = w.starts_at.getTime();
        const endMs = w.ends_at.getTime();
        let status: 'past' | 'live' | 'upcoming' = 'upcoming';
        let countdownSeconds: number | null = null;
        if (nowMs > endMs) {
          status = 'past';
        } else if (nowMs >= startMs) {
          status = 'live';
          countdownSeconds = Math.max(0, Math.floor((endMs - nowMs) / 1000));
        } else {
          status = 'upcoming';
          countdownSeconds = Math.max(0, Math.floor((startMs - nowMs) / 1000));
        }

        return {
          id: w.id,
          weekNumber: w.week_number,
          title: w.title,
          description: w.description,
          iconKey: w.icon_key,
          iconUrl: `${w.icon_base}.png`,
          startsAt: w.starts_at.toISOString(),
          endsAt: w.ends_at.toISOString(),
          status,
          countdownSeconds,
          homeDeepLinkPayload: {
            weeklyEventId: w.id,
            screen: w.home_screen_key,
          },
        };
      }),
    });
  });

  // 9. Redeem Code (strict rate limit + authoritative economy grant)
  app.post(
    '/v1/redeem',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      const cid = extractCorrelationId(req);
      const player = await requireAuthenticatedPlayer(pool, req, reply, cid);
      if (!player) return;

      const parsed = RedeemCodeRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendApiError(reply, 400, 'INVALID_CODE_FORMAT', 'Please enter a valid reward code.', cid);
      }
      const code = parsed.data.code.toUpperCase();

      try {
        const res = await withTransaction(pool, async (client) => {
          const codeRes = await client.query<{
            code: string;
            reward_type: RewardType;
            reward_amount: number;
            reward_label: string;
            max_redemptions: number | null;
            redemption_count: number;
            expires_at: Date | null;
            active: boolean;
          }>(`SELECT * FROM redeem_codes WHERE code = $1 FOR UPDATE`, [code]);

          const row = codeRes.rows[0];
          if (!row || !row.active) {
            throw Object.assign(new Error('Invalid or inactive reward code.'), { httpStatus: 400, code: 'CODE_INVALID' });
          }
          if (row.expires_at && row.expires_at.getTime() < Date.now()) {
            throw Object.assign(new Error('This reward code has expired.'), { httpStatus: 400, code: 'CODE_EXPIRED' });
          }
          if (row.max_redemptions !== null && row.redemption_count >= row.max_redemptions) {
            throw Object.assign(new Error('This reward code has reached its redemption limit.'), {
              httpStatus: 400,
              code: 'CODE_EXHAUSTED',
            });
          }

          const existingClaim = await client.query(
            `SELECT id FROM redeem_code_claims WHERE code = $1 AND player_id = $2`,
            [code, player.id]
          );
          if (existingClaim.rowCount && existingClaim.rowCount > 0) {
            throw Object.assign(new Error('You have already redeemed this code.'), {
              httpStatus: 409,
              code: 'CODE_ALREADY_REDEEMED',
            });
          }

          const idemp = `redeem:${player.id}:${code}`;
          const grant = await economy.grantReward(client, {
            externalPlayerId: player.externalPlayerId,
            idempotencyKey: idemp,
            source: 'redeem_code',
            sourceRef: code,
            rewardType: row.reward_type,
            rewardAmount: row.reward_amount,
            correlationId: cid,
          });

          await client.query(
            `INSERT INTO redeem_code_claims (code, player_id, receipt_id) VALUES ($1, $2, $3)`,
            [code, player.id, grant.receiptId]
          );
          await client.query(
            `UPDATE redeem_codes SET redemption_count = redemption_count + 1 WHERE code = $1`,
            [code]
          );

          return {
            success: true as const,
            rewardLabel: row.reward_label,
            rewardType: row.reward_type,
            rewardAmount: row.reward_amount,
            receiptId: grant.receiptId,
          };
        });

        emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'CodeRedeemed', 1, 'Count');
        return reply.header('Cache-Control', 'private, no-store').send(res);
      } catch (err) {
        const e = err as Error & { httpStatus?: number; code?: string };
        return sendApiError(reply, e.httpStatus ?? 400, e.code ?? 'REDEEM_FAILED', e.message, cid);
      }
    }
  );

  // 10. Bug Reports & Feedback
  app.post('/v1/feedback', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await requireAuthenticatedPlayer(pool, req, reply, cid);
    if (!player) return;

    const parsed = FeedbackRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendApiError(reply, 400, 'INVALID_FEEDBACK', parsed.error.issues[0]?.message ?? 'Invalid feedback input', cid);
    }

    const referenceCode = `MM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const inserted = await pool.query<{ created_at: Date }>(
      `INSERT INTO feedback_reports (reference_code, player_id, category, subject, description, client_context)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING created_at`,
      [
        referenceCode,
        player.id,
        parsed.data.category,
        sanitizeMarkdownText(parsed.data.subject),
        sanitizeMarkdownText(parsed.data.description),
        JSON.stringify(parsed.data.clientContext ?? {}),
      ]
    );

    emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'FeedbackSubmitted', 1, 'Count', {
      Category: parsed.data.category,
    });

    return reply.code(201).header('Cache-Control', 'private, no-store').send({
      referenceCode,
      status: 'received' as const,
      createdAt: inserted.rows[0]!.created_at.toISOString(),
    });
  });

  // 11. Independent Notifications
  app.get('/v1/notifications', async (req, reply) => {
    const player = await resolveOptionalPlayerSession(pool, req);
    const summary = await computeNotificationSummary(pool, player?.id ?? null);
    return reply.header('Cache-Control', 'private, no-store').send(summary);
  });

  app.post('/v1/notifications/read', async (req, reply) => {
    const cid = extractCorrelationId(req);
    const player = await requireAuthenticatedPlayer(pool, req, reply, cid);
    if (!player) return;

    const parsed = MarkNotificationReadRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendApiError(reply, 400, 'INVALID_NOTIFICATION_TARGET', 'Invalid notification payload.', cid);
    }

    if (parsed.data.targetType === 'announcement' || parsed.data.targetType === 'creator_video') {
      await pool.query(
        `INSERT INTO player_notification_reads (player_id, target_type, target_id)
         VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [player.id, parsed.data.targetType, parsed.data.targetId]
      );
    }

    const summary = await computeNotificationSummary(pool, player.id);
    return reply.header('Cache-Control', 'private, no-store').send(summary);
  });

  // 12. Product Analytics
  app.post('/v1/analytics/events', async (req, reply) => {
    const parsed = AnalyticsEventRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false });
    }
    const player = await resolveOptionalPlayerSession(pool, req);
    const playerHash = player ? hmacSha256Hex(config.SESSION_SIGNING_SECRET, player.externalPlayerId).slice(0, 24) : null;

    await pool.query(
      `INSERT INTO analytics_events (event_name, tab, player_hash, metadata) VALUES ($1, $2, $3, $4)`,
      [parsed.data.eventName, parsed.data.tab ?? null, playerHash, JSON.stringify(parsed.data.metadata ?? {})]
    );
    emitCloudWatchEmf(config.CLOUDWATCH_NAMESPACE, 'ProductEvent', 1, 'Count', {
      Event: parsed.data.eventName,
    });
    return reply.code(202).send({ ok: true });
  });
}
