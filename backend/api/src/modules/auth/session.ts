import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import { withTransaction } from '../../db.js';
import { sendApiError } from '../../observability.js';
import { sha256Hex, signHmacToken, timingSafeEqualHex, verifyHmacToken } from '../../security.js';

export const SESSION_COOKIE_NAME = 'mm_session';

export interface NativeGrantClaims extends Record<string, unknown> {
  externalPlayerId: string;
  playerTag: string;
  displayName: string;
  avatarCharacterId?: string;
  arenaLeague?: string;
  locale?: string;
  nonce: string;
  iat: number;
  exp: number;
}

const NativeGrantClaimsSchema = z.object({
  externalPlayerId: z.string().min(2).max(128),
  playerTag: z.string().min(2).max(32),
  displayName: z.string().min(1).max(40),
  avatarCharacterId: z.string().min(1).max(64).default('hercules'),
  arenaLeague: z.string().min(1).max(48).default('Pantheon Challenger'),
  locale: z.string().min(2).max(10).default('en'),
  nonce: z.string().min(8).max(128),
  iat: z.number().int(),
  exp: z.number().int(),
});

export interface AuthenticatedPlayer {
  id: string;
  externalPlayerId: string;
  playerTag: string;
  displayName: string;
  avatarCharacterId: string;
  arenaLeague: string;
  locale: string;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sessionId: string;
  csrfToken: string;
  sessionExpiresAt: string;
}

export function createSignedNativeGrant(
  claims: Omit<NativeGrantClaims, 'nonce' | 'iat' | 'exp'>,
  secret: string,
  ttlSeconds = 120
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  return signHmacToken(
    {
      ...claims,
      nonce: crypto.randomBytes(16).toString('hex'),
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    },
    secret
  );
}

export async function exchangeGrantForSession(
  pool: Pool,
  config: AppConfig,
  rawGrant: string,
  platform: string,
  appVersion: string,
  requestedLocale?: string
): Promise<{
  sessionCookieToken: string;
  csrfToken: string;
  expiresAt: string;
  player: AuthenticatedPlayer;
}> {
  const decoded = verifyHmacToken<NativeGrantClaims>(rawGrant, config.GRANT_HMAC_SECRET);
  if (!decoded) {
    throw new Error('INVALID_OR_EXPIRED_GRANT');
  }
  const claims = NativeGrantClaimsSchema.parse(decoded);
  const grantHash = sha256Hex(rawGrant);

  return withTransaction(pool, async (client) => {
    // Reject replay of same grant atomically
    const existingGrant = await client.query<{ id: string; consumed_at: Date | null }>(
      `SELECT id, consumed_at FROM session_grants WHERE grant_hash = $1 FOR UPDATE`,
      [grantHash]
    );
    if (existingGrant.rows[0]) {
      throw new Error('GRANT_ALREADY_CONSUMED');
    }

    const locale = requestedLocale ?? claims.locale ?? 'en';
    const playerRes = await client.query<{
      id: string;
      external_player_id: string;
      player_tag: string;
      display_name: string;
      avatar_character_id: string;
      arena_league: string;
      locale: string;
      sfx_enabled: boolean;
      music_enabled: boolean;
      deleted_at: Date | null;
    }>(
      `INSERT INTO players (external_player_id, player_tag, display_name, avatar_character_id, arena_league, locale)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (external_player_id) DO UPDATE SET
         player_tag = EXCLUDED.player_tag,
         display_name = EXCLUDED.display_name,
         avatar_character_id = EXCLUDED.avatar_character_id,
         arena_league = EXCLUDED.arena_league,
         updated_at = now()
       RETURNING *`,
      [
        claims.externalPlayerId,
        claims.playerTag,
        claims.displayName,
        claims.avatarCharacterId,
        claims.arenaLeague,
        locale,
      ]
    );

    const playerRow = playerRes.rows[0]!;
    if (playerRow.deleted_at) {
      throw new Error('ACCOUNT_DELETED');
    }

    await client.query(
      `INSERT INTO session_grants (grant_hash, player_id, platform, app_version, expires_at, consumed_at)
       VALUES ($1, $2, $3, $4, to_timestamp($5), now())`,
      [grantHash, playerRow.id, platform, appVersion, claims.exp]
    );

    const rawSessionToken = crypto.randomBytes(32).toString('hex');
    const sessionHash = sha256Hex(rawSessionToken);
    const csrfToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 12 * 3600 * 1000);

    const sessionRes = await client.query<{ id: string }>(
      `INSERT INTO player_sessions (session_hash, player_id, csrf_token, platform, app_version, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [sessionHash, playerRow.id, csrfToken, platform, appVersion, expiresAt]
    );

    return {
      sessionCookieToken: rawSessionToken,
      csrfToken,
      expiresAt: expiresAt.toISOString(),
      player: {
        id: playerRow.id,
        externalPlayerId: playerRow.external_player_id,
        playerTag: playerRow.player_tag,
        displayName: playerRow.display_name,
        avatarCharacterId: playerRow.avatar_character_id,
        arenaLeague: playerRow.arena_league,
        locale: playerRow.locale,
        sfxEnabled: playerRow.sfx_enabled,
        musicEnabled: playerRow.music_enabled,
        sessionId: sessionRes.rows[0]!.id,
        csrfToken,
        sessionExpiresAt: expiresAt.toISOString(),
      },
    };
  });
}

export async function resolveOptionalPlayerSession(
  pool: Pool,
  req: FastifyRequest
): Promise<AuthenticatedPlayer | null> {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (!token || typeof token !== 'string' || token.length < 32) {
    return null;
  }
  const hash = sha256Hex(token);
  const res = await pool.query<{
    session_id: string;
    csrf_token: string;
    expires_at: Date;
    id: string;
    external_player_id: string;
    player_tag: string;
    display_name: string;
    avatar_character_id: string;
    arena_league: string;
    locale: string;
    sfx_enabled: boolean;
    music_enabled: boolean;
  }>(
    `SELECT s.id AS session_id, s.csrf_token, s.expires_at,
            p.id, p.external_player_id, p.player_tag, p.display_name,
            p.avatar_character_id, p.arena_league, p.locale, p.sfx_enabled, p.music_enabled
     FROM player_sessions s
     JOIN players p ON p.id = s.player_id
     WHERE s.session_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > now()
       AND p.deleted_at IS NULL
     LIMIT 1`,
    [hash]
  );

  const row = res.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    externalPlayerId: row.external_player_id,
    playerTag: row.player_tag,
    displayName: row.display_name,
    avatarCharacterId: row.avatar_character_id,
    arenaLeague: row.arena_league,
    locale: row.locale,
    sfxEnabled: row.sfx_enabled,
    musicEnabled: row.music_enabled,
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    sessionExpiresAt: row.expires_at.toISOString(),
  };
}

export async function requireAuthenticatedPlayer(
  pool: Pool,
  req: FastifyRequest,
  reply: FastifyReply,
  correlationId: string,
  requireCsrf = true
): Promise<AuthenticatedPlayer | null> {
  const player = await resolveOptionalPlayerSession(pool, req);
  if (!player) {
    void sendApiError(reply, 401, 'SESSION_REQUIRED', 'Valid player session required.', correlationId);
    return null;
  }

  if (requireCsrf && req.method !== 'GET' && req.method !== 'HEAD') {
    const headerToken = req.headers['x-csrf-token'];
    if (typeof headerToken !== 'string' || !timingSafeEqualHex(headerToken, player.csrfToken)) {
      void sendApiError(reply, 403, 'CSRF_INVALID', 'Invalid or missing CSRF token.', correlationId);
      return null;
    }
  }

  return player;
}

export function setSessionCookie(reply: FastifyReply, token: string, isProd: boolean): void {
  reply.setCookie(SESSION_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 12 * 3600,
  });
}
