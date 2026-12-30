import { z } from 'zod';
declare const EnvSchema: z.ZodObject<{
    NODE_ENV: z.ZodDefault<z.ZodEnum<{
        development: "development";
        test: "test";
        production: "production";
    }>>;
    APP_ENV: z.ZodDefault<z.ZodEnum<{
        production: "production";
        local: "local";
        preview: "preview";
        staging: "staging";
    }>>;
    PORT: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    DATABASE_URL: z.ZodDefault<z.ZodString>;
    ALLOWED_ORIGINS: z.ZodDefault<z.ZodString>;
    SESSION_SIGNING_SECRET: z.ZodDefault<z.ZodString>;
    GRANT_HMAC_SECRET: z.ZodDefault<z.ZodString>;
    GAME_WEBHOOK_SECRET: z.ZodDefault<z.ZodString>;
    ADMIN_JWT_SECRET: z.ZodDefault<z.ZodString>;
    GAME_ECONOMY_MODE: z.ZodDefault<z.ZodEnum<{
        local_verified_ledger: "local_verified_ledger";
        authoritative_http: "authoritative_http";
    }>>;
    GAME_BACKEND_URL: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    GAME_BACKEND_API_KEY: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    ASSET_CDN_BASE_URL: z.ZodDefault<z.ZodString>;
    CLOUDWATCH_NAMESPACE: z.ZodDefault<z.ZodString>;
    ADMIN_BOOTSTRAP_EMAIL: z.ZodDefault<z.ZodString>;
    ADMIN_BOOTSTRAP_PASSWORD: z.ZodDefault<z.ZodString>;
    ADMIN_BOOTSTRAP_TOTP_SECRET: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export type AppConfig = z.infer<typeof EnvSchema> & {
    allowedOriginsList: string[];
};
export declare function loadConfig(overrides?: Partial<Record<string, string>>): AppConfig;
export {};
//# sourceMappingURL=config.d.ts.map