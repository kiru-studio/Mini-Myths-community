import {
  createDbPool,
  createEconomyAdapter,
  loadConfig,
  withTransaction,
  type GameEconomyPort,
} from '@minimyths/api';
import type { Pool, PoolClient } from 'pg';

async function runIdempotentJob<T>(
  pool: Pool,
  jobName: string,
  runKey: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<{ skipped: boolean; result?: T }> {
  return withTransaction(pool, async (client) => {
    const existing = await client.query<{ status: string }>(
      `SELECT status FROM job_runs WHERE job_name = $1 AND run_key = $2 FOR UPDATE`,
      [jobName, runKey]
    );
    if (existing.rows[0]?.status === 'completed') {
      return { skipped: true };
    }
    await client.query(
      `INSERT INTO job_runs (job_name, run_key, status)
       VALUES ($1, $2, 'running')
       ON CONFLICT (job_name, run_key) DO UPDATE SET status = 'running', started_at = now()`,
      [jobName, runKey]
    );
    try {
      const result = await fn(client);
      await client.query(
        `UPDATE job_runs SET status = 'completed', summary = $3, finished_at = now()
         WHERE job_name = $1 AND run_key = $2`,
        [jobName, runKey, JSON.stringify(result ?? {})]
      );
      return { skipped: false, result };
    } catch (err) {
      await client.query(
        `UPDATE job_runs SET status = 'failed', summary = $3, finished_at = now()
         WHERE job_name = $1 AND run_key = $2`,
        [jobName, runKey, JSON.stringify({ error: (err as Error).message })]
      );
      throw err;
    }
  });
}

export async function runContentLifecycleJob(pool: Pool, runKey = new Date().toISOString().slice(0, 16)) {
  return runIdempotentJob(pool, 'content_lifecycle', runKey, async (client) => {
    const pub = await client.query(
      `UPDATE announcements SET workflow_state = 'published', published_at = COALESCE(published_at, now()), updated_at = now()
       WHERE workflow_state = 'scheduled' AND scheduled_for <= now()`
    );
    const exp = await client.query(
      `UPDATE announcements SET workflow_state = 'archived', updated_at = now()
       WHERE workflow_state = 'published' AND expires_at IS NOT NULL AND expires_at <= now()`
    );
    const archivedPolls = await client.query(
      `UPDATE polls SET workflow_state = 'archived'
       WHERE workflow_state = 'published' AND closes_at <= now()`
    );
    return {
      publishedAnnouncements: pub.rowCount ?? 0,
      expiredAnnouncements: exp.rowCount ?? 0,
      archivedPolls: archivedPolls.rowCount ?? 0,
    };
  });
}

export async function runMonthlyBalanceAggregationJob(
  pool: Pool,
  targetMonthKey?: string
) {
  const now = new Date();
  const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const monthKey = targetMonthKey ?? prevMonthDate.toISOString().slice(0, 7);
  const currentMonthKey = now.toISOString().slice(0, 7);

  if (monthKey >= currentMonthKey) {
    throw new Error(`Refusing to aggregate incomplete month ${monthKey}`);
  }

  return runIdempotentJob(pool, 'monthly_balance_aggregation', monthKey, async (client) => {
    const totalRes = await client.query<{ unique_voters: string; total_votes: string }>(
      `SELECT COUNT(DISTINCT player_id)::text AS unique_voters, COUNT(*)::text AS total_votes
       FROM balance_votes WHERE month_key = $1`,
      [monthKey]
    );
    const uniqueVoters = Number(totalRes.rows[0]?.unique_voters ?? 0);
    const totalVotes = Number(totalRes.rows[0]?.total_votes ?? 0);
    if (totalVotes === 0) {
      return { monthKey, uniqueVoters: 0, published: false };
    }

    const [topBuffRes, topNerfRes] = await Promise.all([
      client.query<{ id: string; name: string; role: string; portrait_base_path: string; cnt: string }>(
        `SELECT c.id, c.name, c.role, c.portrait_base_path, COUNT(*)::text AS cnt
         FROM balance_votes bv JOIN characters c ON c.id = bv.buff_character_id
         WHERE bv.month_key = $1
         GROUP BY c.id, c.name, c.role, c.portrait_base_path ORDER BY COUNT(*) DESC LIMIT 5`,
        [monthKey]
      ),
      client.query<{ id: string; name: string; role: string; portrait_base_path: string; cnt: string }>(
        `SELECT c.id, c.name, c.role, c.portrait_base_path, COUNT(*)::text AS cnt
         FROM balance_votes bv JOIN characters c ON c.id = bv.nerf_character_id
         WHERE bv.month_key = $1
         GROUP BY c.id, c.name, c.role, c.portrait_base_path ORDER BY COUNT(*) DESC LIMIT 5`,
        [monthKey]
      ),
    ]);

    const format = (rows: typeof topBuffRes.rows) =>
      rows.map((r) => ({
        characterId: r.id,
        characterName: r.name,
        role: r.role,
        portraitUrl: `${r.portrait_base_path}.webp`,
        sharePercent: Math.round((Number(r.cnt) / totalVotes) * 100),
      }));

    const monthLabel = new Date(`${monthKey}-01T00:00:00Z`).toLocaleString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });

    await client.query(
      `INSERT INTO balance_monthly_reports
         (month_key, month_label, total_unique_voters, participation_tier, top_buffs, top_nerfs, workflow_state, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,'published',now())
       ON CONFLICT (month_key) DO UPDATE SET
         total_unique_voters = EXCLUDED.total_unique_voters,
         top_buffs = EXCLUDED.top_buffs,
         top_nerfs = EXCLUDED.top_nerfs,
         workflow_state = 'published',
         published_at = now()`,
      [
        monthKey,
        monthLabel,
        uniqueVoters,
        uniqueVoters > 10000 ? 'High Participation' : 'Standard Participation',
        JSON.stringify(format(topBuffRes.rows)),
        JSON.stringify(format(topNerfRes.rows)),
      ]
    );

    return { monthKey, uniqueVoters, totalVotes, published: true };
  });
}

export async function runClaimReconciliationJob(
  pool: Pool,
  economy: GameEconomyPort,
  runKey = new Date().toISOString().slice(0, 16)
) {
  return runIdempotentJob(pool, 'claim_reconciliation', runKey, async (client) => {
    const pending = await client.query<{ id: string; idempotency_key: string }>(
      `SELECT id, idempotency_key FROM milestone_claims
       WHERE status IN ('pending_grant', 'pending_reconciliation')
         AND created_at < now() - interval '5 seconds'
       FOR UPDATE SKIP LOCKED`
    );

    let reconciledCount = 0;
    for (const row of pending.rows) {
      const receipt = await economy.reconcileGrant(client, row.idempotency_key);
      if (receipt && receipt.status === 'granted') {
        await client.query(
          `UPDATE milestone_claims
           SET status = 'claimed', receipt_id = $2, claimed_at = $3, reconciled_at = now()
           WHERE id = $1`,
          [row.id, receipt.receiptId, receipt.grantedAt]
        );
        reconciledCount++;
      }
    }
    return { checked: pending.rows.length, reconciledCount };
  });
}

export async function runSessionCleanupJob(pool: Pool, runKey = new Date().toISOString().slice(0, 13)) {
  return runIdempotentJob(pool, 'session_cleanup', runKey, async (client) => {
    const grants = await client.query(`DELETE FROM session_grants WHERE expires_at < now() - interval '1 day'`);
    const sessions = await client.query(`DELETE FROM player_sessions WHERE expires_at < now() - interval '7 days'`);
    return { purgedGrants: grants.rowCount ?? 0, purgedSessions: sessions.rowCount ?? 0 };
  });
}

export async function handler(event: { job?: string; monthKey?: string }) {
  const config = loadConfig();
  const pool = createDbPool(config.DATABASE_URL);
  const economy = createEconomyAdapter(config);
  try {
    switch (event.job) {
      case 'monthly_balance_aggregation':
        return await runMonthlyBalanceAggregationJob(pool, event.monthKey);
      case 'claim_reconciliation':
        return await runClaimReconciliationJob(pool, economy);
      case 'session_cleanup':
        return await runSessionCleanupJob(pool);
      case 'content_lifecycle':
      default:
        return await runContentLifecycleJob(pool);
    }
  } finally {
    await pool.end();
  }
}
