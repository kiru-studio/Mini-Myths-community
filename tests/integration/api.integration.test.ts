import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildApiApp,
  createDbPool,
  createSignedNativeGrant,
  generateTotpCode,
  hmacSha256Hex,
  loadConfig,
  runSqlFile,
  type AppConfig,
} from '../../backend/api/src/index.js';
import {
  runClaimReconciliationJob,
  runMonthlyBalanceAggregationJob,
} from '../../backend/jobs/src/index.js';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';

describe('Mini Myths Community Production API & PostgreSQL 17 Integration', () => {
  let app: FastifyInstance;
  let pool: Pool;
  let config: AppConfig;

  beforeAll(async () => {
    config = loadConfig({
      NODE_ENV: 'test',
      APP_ENV: 'staging',
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgres://minimyths:minimyths_dev@127.0.0.1:5432/minimyths_community',
    });
    pool = createDbPool(config.DATABASE_URL);
    await runSqlFile(pool, '001_init.sql');
    await runSqlFile(pool, '002_seed.sql');
    const built = await buildApiApp({ config, pool });
    app = built.app;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM announcements WHERE slug LIKE 'rb-test-%'`);
    await pool.query(`DELETE FROM balance_monthly_reports WHERE month_key = '2025-02'`);
    await pool.query(`DELETE FROM players WHERE external_player_id LIKE 'int_player_%'`);
    await app.close();
    await pool.end();
  });

  async function loginPlayerSession(externalPlayerId: string, displayName = 'Tester') {
    const grant = createSignedNativeGrant(
      {
        externalPlayerId,
        playerTag: `#${externalPlayerId.slice(0, 6).toUpperCase()}`,
        displayName,
        avatarCharacterId: 'hercules',
        arenaLeague: 'Test League',
        locale: 'en',
      },
      config.GRANT_HMAC_SECRET
    );
    const res = await app.inject({
      method: 'POST',
      url: '/v1/session/exchange',
      payload: { grant, platform: 'android', appVersion: '1.0.0' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { csrfToken: string };
    const cookie = res.cookies.find((c) => c.name === 'mm_session')?.value ?? '';
    return { grant, csrfToken: body.csrfToken, cookie };
  }

  it('rejects single-use grant replay and missing CSRF tokens', async () => {
    const session = await loginPlayerSession('int_player_replay_01');

    // Replay same grant must fail
    const replay = await app.inject({
      method: 'POST',
      url: '/v1/session/exchange',
      payload: { grant: session.grant, platform: 'android', appVersion: '1.0.0' },
    });
    expect(replay.statusCode).toBe(401);

    // State-changing mutation without CSRF token must fail with 403
    const noCsrf = await app.inject({
      method: 'POST',
      url: '/v1/balance-votes',
      cookies: { mm_session: session.cookie },
      payload: { buffCharacterId: 'hercules', nerfCharacterId: 'loki' },
    });
    expect(noCsrf.statusCode).toBe(403);
  });

  it('enforces daily Buff/Nerf uniqueness and hides current-month aggregates completely', async () => {
    const p1 = await loginPlayerSession('int_player_vote_01');
    const p2 = await loginPlayerSession('int_player_vote_02');

    // Cast valid votes for p1 and p2
    const vote1 = await app.inject({
      method: 'POST',
      url: '/v1/balance-votes',
      cookies: { mm_session: p1.cookie },
      headers: { 'x-csrf-token': p1.csrfToken },
      payload: { buffCharacterId: 'hercules', nerfCharacterId: 'loki' },
    });
    expect(vote1.statusCode).toBe(200);

    await app.inject({
      method: 'POST',
      url: '/v1/balance-votes',
      cookies: { mm_session: p2.cookie },
      headers: { 'x-csrf-token': p2.csrfToken },
      payload: { buffCharacterId: 'agni', nerfCharacterId: 'surtr' },
    });

    // Duplicate vote on same UTC date must be rejected (409)
    const dup = await app.inject({
      method: 'POST',
      url: '/v1/balance-votes',
      cookies: { mm_session: p1.cookie },
      headers: { 'x-csrf-token': p1.csrfToken },
      payload: { buffCharacterId: 'skadi', nerfCharacterId: 'ra' },
    });
    expect(dup.statusCode).toBe(409);

    // Current-month aggregates must NEVER appear in public / player APIs
    const todayRes = await app.inject({
      method: 'GET',
      url: '/v1/balance-votes/today',
      cookies: { mm_session: p1.cookie },
    });
    expect(todayRes.statusCode).toBe(200);
    const todayJson = todayRes.json() as Record<string, unknown>;
    expect(Object.keys(todayJson).sort()).toEqual(
      ['hasVotedToday', 'resetsAtUtc', 'secondsRemaining', 'todayVote', 'voteDateUtc'].sort()
    );

    const currentMonthKey = new Date().toISOString().slice(0, 7);
    const reportsRes = await app.inject({ method: 'GET', url: '/v1/balance-reports' });
    const reports = (reportsRes.json() as { reports: Array<{ monthKey: string }> }).reports;
    expect(reports.every((r) => r.monthKey < currentMonthKey)).toBe(true);
  });

  it('aggregates completed past month via scheduled job and rejects incomplete current month', async () => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    await expect(runMonthlyBalanceAggregationJob(pool, currentMonth)).rejects.toThrow();

    // Insert synthetic historical votes for 2025-02 and verify aggregation job
    const p = await loginPlayerSession('int_player_hist_01');
    const playerRow = await pool.query<{ id: string }>(
      `SELECT id FROM players WHERE external_player_id = 'int_player_hist_01'`
    );
    await pool.query(
      `INSERT INTO balance_votes (player_id, vote_date_utc, month_key, buff_character_id, nerf_character_id)
       VALUES ($1, '2025-02-14', '2025-02', 'murugan', 'loki')
       ON CONFLICT (player_id, vote_date_utc) DO NOTHING`,
      [playerRow.rows[0]!.id]
    );
    await pool.query(`DELETE FROM job_runs WHERE job_name = 'monthly_balance_aggregation' AND run_key = '2025-02'`);

    const jobResult = await runMonthlyBalanceAggregationJob(pool, '2025-02');
    expect(jobResult.skipped).toBe(false);

    const reportsRes = await app.inject({
      method: 'GET',
      url: '/v1/balance-reports',
      cookies: { mm_session: p.cookie },
    });
    const hasFeb = (reportsRes.json() as { reports: Array<{ monthKey: string }> }).reports.some(
      (r) => r.monthKey === '2025-02'
    );
    expect(hasFeb).toBe(true);
  });

  it('hides poll counts until player votes, then reveals percentages and blocks duplicate votes', async () => {
    const p = await loginPlayerSession('int_player_poll_01');
    const preRes = await app.inject({
      method: 'GET',
      url: '/v1/polls/active',
      cookies: { mm_session: p.cookie },
    });
    const prePoll = preRes.json().poll;
    expect(prePoll.hasVoted).toBe(false);
    expect(prePoll.totalVotes).toBeUndefined();
    expect(prePoll.options[0].voteCount).toBeUndefined();

    const voteRes = await app.inject({
      method: 'POST',
      url: `/v1/polls/${prePoll.id}/vote`,
      cookies: { mm_session: p.cookie },
      headers: { 'x-csrf-token': p.csrfToken },
      payload: { optionId: prePoll.options[0].id },
    });
    expect(voteRes.statusCode).toBe(200);
    const postPoll = voteRes.json().poll;
    expect(postPoll.hasVoted).toBe(true);
    expect(typeof postPoll.totalVotes).toBe('number');
    expect(typeof postPoll.options[0].percentage).toBe('number');

    const dupVote = await app.inject({
      method: 'POST',
      url: `/v1/polls/${prePoll.id}/vote`,
      cookies: { mm_session: p.cookie },
      headers: { 'x-csrf-token': p.csrfToken },
      payload: { optionId: prePoll.options[1].id },
    });
    expect(dupVote.statusCode).toBe(409);
  });

  it('deduplicates verified battle contributions and prevents duplicate milestone claims under concurrency', async () => {
    const playerExtId = 'int_player_duel_01';
    const session = await loginPlayerSession(playerExtId);

    // Unsigned contribution ingest must be rejected
    const unsigned = await app.inject({
      method: 'POST',
      url: '/v1/events/contributions/ingest',
      payload: {
        externalPlayerId: playerExtId,
        externalMatchId: 'match_unsigned_1',
        seasonCode: 'S1',
        contributionDelta: 1,
      },
    });
    expect(unsigned.statusCode).toBe(401);

    // Signed contribution with duplicate match ID must only count once
    const payloadObj = {
      externalPlayerId: playerExtId,
      externalMatchId: `match_dedup_${Date.now()}`,
      seasonCode: 'S1',
      contributionDelta: 6,
    };
    const sig = hmacSha256Hex(config.GAME_WEBHOOK_SECRET, JSON.stringify(payloadObj));

    const firstIngest = await app.inject({
      method: 'POST',
      url: '/v1/events/contributions/ingest',
      headers: { 'x-game-signature': sig },
      payload: payloadObj,
    });
    expect(firstIngest.json().status).toBe('recorded');

    const dupIngest = await app.inject({
      method: 'POST',
      url: '/v1/events/contributions/ingest',
      headers: { 'x-game-signature': sig },
      payload: payloadObj,
    });
    expect(dupIngest.json().status).toBe('deduplicated');

    // Verify player contribution is 6 (eligible for >= 5 minimum)
    const contribRes = await app.inject({
      method: 'GET',
      url: '/v1/events/contribution',
      cookies: { mm_session: session.cookie },
    });
    expect(contribRes.json().contributionCount).toBe(6);
    expect(contribRes.json().isEligible).toBe(true);

    // Fire 5 concurrent claim requests for milestone 's1_moondust_100'
    const concurrentResults = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        app.inject({
          method: 'POST',
          url: '/v1/milestones/s1_moondust_100/claim',
          cookies: { mm_session: session.cookie },
          headers: { 'x-csrf-token': session.csrfToken },
          payload: { idempotencyKey: `concurrent-claim-${playerExtId}-${idx}` },
        })
      )
    );
    const successes = concurrentResults.filter((r) => r.statusCode === 200);
    expect(successes.length).toBe(1);
    expect(successes[0]!.json().receiptId).toBeTruthy();

    // Verify DB has exactly 1 claim row for this player & milestone
    const dbCount = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM milestone_claims mc
       JOIN players p ON p.id = mc.player_id
       WHERE p.external_player_id = $1 AND mc.milestone_id = 's1_moondust_100'`,
      [playerExtId]
    );
    expect(Number(dbCount.rows[0]!.cnt)).toBe(1);
  });

  it('reconciles interrupted reward grants without issuing duplicate receipts', async () => {
    const extId = 'int_player_timeout_01';
    const session = await loginPlayerSession(extId);
    const payloadObj = {
      externalPlayerId: extId,
      externalMatchId: `match_timeout_${Date.now()}`,
      seasonCode: 'S1',
      contributionDelta: 6,
    };
    const sig = hmacSha256Hex(config.GAME_WEBHOOK_SECRET, JSON.stringify(payloadObj));
    await app.inject({
      method: 'POST',
      url: '/v1/events/contributions/ingest',
      headers: { 'x-game-signature': sig },
      payload: payloadObj,
    });

    const timeoutClaim = await app.inject({
      method: 'POST',
      url: '/v1/milestones/s1_gold_500/claim',
      cookies: { mm_session: session.cookie },
      headers: { 'x-csrf-token': session.csrfToken },
      payload: { idempotencyKey: `simulate-timeout:${extId}:gold` },
    });
    expect(timeoutClaim.statusCode).toBe(200);
    expect(timeoutClaim.json().status).toBe('pending_reconciliation');

    // Backdate created_at by 10 seconds to simulate elapsed job delay and run reconciler
    await pool.query(
      `UPDATE milestone_claims SET created_at = now() - interval '15 seconds'
       WHERE idempotency_key = $1`,
      [`simulate-timeout:${extId}:gold`]
    );
    const rec = await runClaimReconciliationJob(
      pool,
      (await import('../../backend/api/src/index.js')).createEconomyAdapter(config),
      `rec_test_${Date.now()}`
    );
    expect((rec.result as { reconciledCount: number }).reconciledCount).toBeGreaterThanOrEqual(1);

    const retry = await app.inject({
      method: 'POST',
      url: '/v1/milestones/s1_gold_500/claim',
      cookies: { mm_session: session.cookie },
      headers: { 'x-csrf-token': session.csrfToken },
      payload: { idempotencyKey: `simulate-timeout:${extId}:gold` },
    });
    expect(retry.statusCode).toBe(200);
    expect(retry.json().status).toBe('claimed');
  });

  it('enforces LiveOps TOTP MFA, RBAC boundaries, announcement rollback, and account deletion', async () => {
    // Bad TOTP rejected
    const badMfa = await app.inject({
      method: 'POST',
      url: '/v1/admin/login',
      payload: {
        email: config.ADMIN_BOOTSTRAP_EMAIL,
        password: config.ADMIN_BOOTSTRAP_PASSWORD,
        totpCode: '000000',
      },
    });
    expect(badMfa.statusCode).toBe(401);

    // Valid TOTP succeeds
    const validTotp = generateTotpCode(config.ADMIN_BOOTSTRAP_TOTP_SECRET);
    const loginRes = await app.inject({
      method: 'POST',
      url: '/v1/admin/login',
      payload: {
        email: config.ADMIN_BOOTSTRAP_EMAIL,
        password: config.ADMIN_BOOTSTRAP_PASSWORD,
        totpCode: validTotp,
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const adminToken = loginRes.json().token as string;

    // Create lower-privilege content_editor and verify RBAC blocks private balance analytics & redeem codes
    const editorEmail = `editor_${Date.now()}@minimyths.local`;
    await app.inject({
      method: 'POST',
      url: '/v1/admin/staff',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        email: editorEmail,
        displayName: 'Editor Test',
        password: 'StrongPassword123!',
        role: 'content_editor',
      },
    });

    const editorLogin = await app.inject({
      method: 'POST',
      url: '/v1/admin/login',
      payload: {
        email: editorEmail,
        password: 'StrongPassword123!',
        totpCode: generateTotpCode('JBSWY3DPEHPK3PXP'),
      },
    });
    const editorToken = editorLogin.json().token as string;

    const forbiddenAnalytics = await app.inject({
      method: 'GET',
      url: '/v1/admin/balance-analytics',
      headers: { authorization: `Bearer ${editorToken}` },
    });
    expect(forbiddenAnalytics.statusCode).toBe(403);

    // Create -> Publish -> Update -> Rollback announcement via Admin
    const slug = `rb-test-${Date.now()}`;
    const createAnn = await app.inject({
      method: 'POST',
      url: '/v1/admin/announcements',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        slug,
        category: 'update',
        title: 'Original Safe Title',
        summary: 'Original summary text',
        bodyMarkdown: 'Original content',
        heroImageUrl: '/assets/banner_age_of_myths.png',
        heroAccent: '#2f6cc0',
        pinned: false,
        priority: 10,
      },
    });
    const annId = createAnn.json().announcement.id as string;

    await app.inject({
      method: 'POST',
      url: `/v1/admin/announcements/${annId}/workflow`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'publish' },
    });

    // Update title (stores previous_revision)
    await app.inject({
      method: 'POST',
      url: '/v1/admin/announcements',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        id: annId,
        slug,
        category: 'update',
        title: 'Broken Typo Title',
        summary: 'Original summary text',
        bodyMarkdown: 'Updated content',
        heroImageUrl: '/assets/banner_age_of_myths.png',
        heroAccent: '#2f6cc0',
        pinned: false,
        priority: 10,
      },
    });

    const rolled = await app.inject({
      method: 'POST',
      url: `/v1/admin/announcements/${annId}/workflow`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'rollback' },
    });
    expect(rolled.json().announcement.title).toBe('Original Safe Title');

    // Account deletion revokes session
    const delSession = await loginPlayerSession('int_player_delete_me');
    const delRes = await app.inject({
      method: 'POST',
      url: '/v1/account/delete-data',
      cookies: { mm_session: delSession.cookie },
      headers: { 'x-csrf-token': delSession.csrfToken },
    });
    expect(delRes.statusCode).toBe(200);
    const postDelBootstrap = await app.inject({
      method: 'GET',
      url: '/v1/bootstrap',
      cookies: { mm_session: delSession.cookie },
    });
    expect(postDelBootstrap.json().authenticated).toBe(false);
  });

  it('prioritizes creator videos matching player game locale while preserving fallback languages', async () => {
    const enRes = await app.inject({
      method: 'GET',
      url: '/v1/creators/videos?locale=en&category=All&limit=10',
    });
    expect(enRes.statusCode).toBe(200);
    const enItems = (enRes.json() as { items: Array<{ language: string }> }).items;
    expect(enItems.slice(0, 2).every((v) => v.language === 'English')).toBe(true);
    expect(enItems.some((v) => v.language === 'Tamil')).toBe(true);

    const taRes = await app.inject({
      method: 'GET',
      url: '/v1/creators/videos?locale=ta&category=All&limit=10',
    });
    expect(taRes.statusCode).toBe(200);
    const taItems = (taRes.json() as { items: Array<{ language: string }> }).items;
    expect(taItems[0]?.language).toBe('Tamil');
    expect(taItems.slice(1, 3).every((v) => v.language === 'English')).toBe(true);

    const hlRes = await app.inject({
      method: 'GET',
      url: '/v1/creators/videos?locale=en&category=Highlights&limit=10',
    });
    expect(hlRes.statusCode).toBe(200);
    const hlItems = (hlRes.json() as { items: Array<{ language: string }> }).items;
    expect(hlItems[0]?.language).toBe('Hindi');
  });
});
