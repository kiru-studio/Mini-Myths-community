import { z } from 'zod';
const EnvSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ENV: z.enum(['local', 'preview', 'staging', 'production']).default('local'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z
        .string()
        .min(1)
        .default('postgres://minimyths:minimyths_dev@127.0.0.1:5432/minimyths_community'),
    ALLOWED_ORIGINS: z
        .string()
        .default('http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174'),
    SESSION_SIGNING_SECRET: z
        .string()
        .min(16)
        .default('dev-only-replace-with-32-byte-secret-minimyths'),
    GRANT_HMAC_SECRET: z
        .string()
        .min(16)
        .default('dev-only-replace-with-game-backend-shared-hmac-secret'),
    GAME_WEBHOOK_SECRET: z
        .string()
        .min(16)
        .default('dev-only-replace-with-game-webhook-hmac-secret'),
    ADMIN_JWT_SECRET: z
        .string()
        .min(16)
        .default('dev-only-replace-with-admin-jwt-secret-key'),
    GAME_ECONOMY_MODE: z
        .enum(['local_verified_ledger', 'authoritative_http'])
        .default('local_verified_ledger'),
    GAME_BACKEND_URL: z.string().optional().default(''),
    GAME_BACKEND_API_KEY: z.string().optional().default(''),
    ASSET_CDN_BASE_URL: z.string().default('/assets'),
    CLOUDWATCH_NAMESPACE: z.string().default('MiniMyths/Community'),
    ADMIN_BOOTSTRAP_EMAIL: z.string().email().default('liveops@minimyths.local'),
    ADMIN_BOOTSTRAP_PASSWORD: z.string().min(8).default('MiniMythsAdmin!2026'),
    ADMIN_BOOTSTRAP_TOTP_SECRET: z.string().min(16).default('JBSWY3DPEHPK3PXP'),
});
export function loadConfig(overrides = {}) {
    const parsed = EnvSchema.parse({ ...process.env, ...overrides });
    if (parsed.APP_ENV === 'production') {
        if (parsed.SESSION_SIGNING_SECRET.startsWith('dev-only') ||
            parsed.GRANT_HMAC_SECRET.startsWith('dev-only') ||
            parsed.ADMIN_JWT_SECRET.startsWith('dev-only')) {
            throw new Error('Production environment cannot boot with development signing secrets.');
        }
        if (parsed.GAME_ECONOMY_MODE === 'authoritative_http' && !parsed.GAME_BACKEND_URL) {
            throw new Error('GAME_BACKEND_URL is required when GAME_ECONOMY_MODE=authoritative_http.');
        }
    }
    return {
        ...parsed,
        allowedOriginsList: parsed.ALLOWED_ORIGINS.split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    };
}
//# sourceMappingURL=config.js.map