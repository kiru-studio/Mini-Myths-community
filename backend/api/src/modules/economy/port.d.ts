import type { PoolClient } from 'pg';
import type { AppConfig } from '../../config.js';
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
export declare class AuthoritativeHttpEconomyAdapter implements GameEconomyPort {
    private readonly baseUrl;
    private readonly apiKey;
    private readonly webhookSecret;
    constructor(baseUrl: string, apiKey: string, webhookSecret: string);
    grantReward(_client: PoolClient, input: EconomyGrantInput): Promise<EconomyGrantResult>;
    reconcileGrant(_client: PoolClient, idempotencyKey: string): Promise<EconomyGrantResult | null>;
}
export declare class VerifiedLedgerEconomyAdapter implements GameEconomyPort {
    grantReward(client: PoolClient, input: EconomyGrantInput): Promise<EconomyGrantResult>;
    reconcileGrant(client: PoolClient, idempotencyKey: string): Promise<EconomyGrantResult | null>;
}
export declare function createEconomyAdapter(config: AppConfig): GameEconomyPort;
//# sourceMappingURL=port.d.ts.map