import crypto from 'node:crypto';
import { hmacSha256Hex } from '../../security.js';
export class AuthoritativeHttpEconomyAdapter {
    baseUrl;
    apiKey;
    webhookSecret;
    constructor(baseUrl, apiKey, webhookSecret) {
        this.baseUrl = baseUrl;
        this.apiKey = apiKey;
        this.webhookSecret = webhookSecret;
    }
    async grantReward(_client, input) {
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
            const json = (await res.json());
            return {
                status: 'granted',
                receiptId: json.receiptId,
                grantedAt: json.grantedAt ?? new Date().toISOString(),
            };
        }
        catch (err) {
            if (err.name === 'AbortError') {
                return {
                    status: 'pending_reconciliation',
                    receiptId: `pending_${input.idempotencyKey}`,
                    grantedAt: new Date().toISOString(),
                };
            }
            throw err;
        }
        finally {
            clearTimeout(timer);
        }
    }
    async reconcileGrant(_client, idempotencyKey) {
        const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/internal/economy/receipts/${encodeURIComponent(idempotencyKey)}`, {
            headers: { 'x-api-key': this.apiKey },
        });
        if (res.status === 404)
            return null;
        if (!res.ok)
            throw new Error(`Reconciliation check failed (${res.status})`);
        const json = (await res.json());
        return {
            status: 'granted',
            receiptId: json.receiptId,
            grantedAt: json.grantedAt,
        };
    }
}
export class VerifiedLedgerEconomyAdapter {
    async grantReward(client, input) {
        // Support deterministic fault-injection header/key ONLY in test/local mode to verify reconciliation
        const simulateTimeout = process.env.NODE_ENV !== 'production' && input.idempotencyKey.startsWith('simulate-timeout:');
        const existing = await client.query(`SELECT receipt_id, claimed_at, status FROM milestone_claims WHERE idempotency_key = $1 LIMIT 1`, [input.idempotencyKey]);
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
    async reconcileGrant(client, idempotencyKey) {
        const res = await client.query(`SELECT receipt_id, created_at, event_id, milestone_id, player_id
       FROM milestone_claims WHERE idempotency_key = $1 LIMIT 1`, [idempotencyKey]);
        const row = res.rows[0];
        if (!row)
            return null;
        const receiptId = row.receipt_id ??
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
export function createEconomyAdapter(config) {
    if (config.GAME_ECONOMY_MODE === 'authoritative_http') {
        return new AuthoritativeHttpEconomyAdapter(config.GAME_BACKEND_URL, config.GAME_BACKEND_API_KEY, config.GAME_WEBHOOK_SECRET);
    }
    return new VerifiedLedgerEconomyAdapter();
}
//# sourceMappingURL=port.js.map