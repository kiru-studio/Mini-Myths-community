import { describe, expect, it } from 'vitest';
import { sanitizeMarkdownText } from '../../backend/api/src/index.js';
import { FeedbackRequestSchema, RedeemCodeRequestSchema } from '../../packages/contracts/src/index.js';

describe('Input Sanitization & Abuse Guards', () => {
  it('escapes raw HTML tags from user and CMS markdown text', () => {
    const clean = sanitizeMarkdownText('Hello <script>alert(1)</script> **world**');
    expect(clean).not.toContain('<script>');
    expect(clean).toContain('&lt;script&gt;');
  });

  it('rejects malformed redeem code injection payloads', () => {
    expect(RedeemCodeRequestSchema.safeParse({ code: "'; DROP TABLE redeem_codes;--" }).success).toBe(false);
    expect(RedeemCodeRequestSchema.safeParse({ code: 'MYTHS2026' }).success).toBe(true);
  });

  it('enforces feedback length and category bounds', () => {
    expect(
      FeedbackRequestSchema.safeParse({
        category: 'bug',
        subject: 'x',
        description: 'short',
      }).success
    ).toBe(false);
  });
});
