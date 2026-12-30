export declare function sha256Hex(value: string): string;
export declare function hmacSha256Hex(secret: string, payload: string): string;
export declare function timingSafeEqualHex(a: string, b: string): boolean;
export declare function hashPassword(password: string): string;
export declare function verifyPassword(password: string, stored: string): boolean;
export declare function signHmacToken(payload: Record<string, unknown>, secret: string): string;
export declare function verifyHmacToken<T extends Record<string, unknown>>(token: string, secret: string): T | null;
export declare function decodeBase32(input: string): Buffer;
export declare function generateTotpCode(secretBase32: string, timeMs?: number, stepOffset?: number): string;
export declare function verifyTotpCode(secretBase32: string, candidate: string, timeMs?: number): boolean;
export declare function sanitizeMarkdownText(text: string): string;
//# sourceMappingURL=security.d.ts.map