import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import type { AppConfig } from '../../config.js';
import { hmacSha256Hex } from '../../security.js';

export type RewardType = 'gold' | 'moondust' | 'myth_box' | 'gems' | 'bundle';

export interface EconomyGrantInput {
  externalPlayerId: string;
  idempotencyKey: string;
  source: 'community_milestone' | 'redeem_code';
  sourceRef: string;
  rewardType: RewardType;
  rewardAmount: number;
  correlationId: string;
}

export interface EconomyGrantResult {
  status: 'granted' | 'pending_reconciliation';
  receiptId: string;
  grantedAt: string;
}

export interface GameEconomyPort {
  grantReward(client: PoolClient, input: EconomyGrantInput): Promise<EconomyGrantResult>;
  reconcileGrant(client: PoolClient, idempotencyKey: string): Promise<EconomyGrantResult | null>;
}

export class AuthoritativeHttpEconomyAdapter implements GameEconomyPort {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly webhookSecret: string
  ) {}

  async grantReward(_client: PoolClient, input: EconomyGrantInput): Promise<EconomyGrantResult> {
    const body = JSON.stringify({
      externalPlayerId: input.externalPlayerId,
      idempotencyKey: input.idempotencyKey,
      source: input.source,
      sourceRef: input.sourceRef,
      rewardType: input.rewardType,
      rewardAmount: input.rewardAmount,
    });
    const sig = hmacSha256Hex(this.webhookSecret, body);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/internal/economy/grant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'x-signature': sig,
          'x-idempotency-key': input.idempotencyKey,
          'x-correlation-id': input.correlationId,
        },
        body,
        signal: controller.signal,
      });
      if (!res.ok) {
        if (res.status >= 500 || res.status === 408) {
          return {
            status: 'pending_reconciliation',
            receiptId: `pending_${input.idempotencyKey}`,
            grantedAt: new Date().toISOString(),
          };
        }
        throw new Error(`Game economy rejected grant with status ${res.status}`);
      }
      const json = (await res.json()) as { receiptId: string; grantedAt: string };
      return {
        status: 'granted',
        receiptId: json.receiptId,
        grantedAt: json.grantedAt ?? new Date().toISOString(),
      };
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        return {
          status: 'pending_reconciliation',
          receiptId: `pending_${input.idempotencyKey}`,
          grantedAt: new Date().toISOString(),
        };
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async reconcileGrant(_client: PoolClient, idempotencyKey: string): Promise<EconomyGrantResult | null> {
    const res = await fetch(
      `${this.baseUrl.replace(/\/$/, '')}/internal/economy/receipts/${encodeURIComponent(idempotencyKey)}`,
      {
        headers: { 'x-api-key': this.apiKey },
      }
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Reconciliation check failed (${res.status})`);
    const json = (await res.json()) as { receiptId: string; grantedAt: string };
    return {
      status: 'granted',
      receiptId: json.receiptId,
      grantedAt: json.grantedAt,
    };
  }
}

export class VerifiedLedgerEconomyAdapter implements GameEconomyPort {
  async grantReward(client: PoolClient, input: EconomyGrantInput): Promise<EconomyGrantResult> {
    // Support deterministic fault-injection header/key ONLY in test/local mode to verify reconciliation
    const simulateTimeout =
      process.env.NODE_ENV !== 'production' && input.idempotencyKey.startsWith('simulate-timeout:');

    const existing = await client.query<{ receipt_id: string; claimed_at: Date; status: string }>(
      `SELECT receipt_id, claimed_at, status FROM milestone_claims WHERE idempotency_key = $1 LIMIT 1`,
      [input.idempotencyKey]
    );
    if (existing.rows[0]?.receipt_id && existing.rows[0].status === 'claimed') {
      return {
        status: 'granted',
        receiptId: existing.rows[0].receipt_id,
        grantedAt: existing.rows[0].claimed_at.toISOString(),
      };
    }

    const receiptId = `rcpt_${crypto
      .createHash('sha256')
      .update(`${input.externalPlayerId}:${input.source}:${input.sourceRef}:${input.idempotencyKey}`)
      .digest('hex')
      .slice(0, 20)}`;

    if (simulateTimeout) {
      return {
        status: 'pending_reconciliation',
        receiptId,
        grantedAt: new Date().toISOString(),
      };
    }

    return {
      status: 'granted',
      receiptId,
      grantedAt: new Date().toISOString(),
    };
  }

  async reconcileGrant(client: PoolClient, idempotencyKey: string): Promise<EconomyGrantResult | null> {
    const res = await client.query<{
      receipt_id: string | null;
      created_at: Date;
      event_id: string;
      milestone_id: string;
      player_id: string;
    }>(
      `SELECT receipt_id, created_at, event_id, milestone_id, player_id
       FROM milestone_claims WHERE idempotency_key = $1 LIMIT 1`,
      [idempotencyKey]
    );
    const row = res.rows[0];
    if (!row) return null;
    const receiptId =
      row.receipt_id ??
      `rcpt_rec_${crypto
        .createHash('sha256')
        .update(`${row.event_id}:${row.milestone_id}:${row.player_id}`)
        .digest('hex')
        .slice(0, 18)}`;
    return {
      status: 'granted',
      receiptId,
      grantedAt: row.created_at.toISOString(),
    };
  }
}

export function createEconomyAdapter(config: AppConfig): GameEconomyPort {
  if (config.GAME_ECONOMY_MODE === 'authoritative_http') {
    return new AuthoritativeHttpEconomyAdapter(
      config.GAME_BACKEND_URL,
      config.GAME_BACKEND_API_KEY,
      config.GAME_WEBHOOK_SECRET
    );
  }
  return new VerifiedLedgerEconomyAdapter();
}
