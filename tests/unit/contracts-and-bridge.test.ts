import { describe, expect, it } from 'vitest';
import {
  BalanceVoteStatusSchema,
  parseUnityToWebMessage,
  parseWebToUnityMessage,
  SubmitBalanceVoteRequestSchema,
} from '../../packages/contracts/src/index.js';
import { formatCountdownDuration, isRtlLocale } from '../../packages/localization/src/index.js';
import { MiniMythsUnityBridge } from '../../packages/unity-bridge/src/index.js';

describe('Unity Bridge & Contracts Security', () => {
  it('accepts approved versioned UnityToWeb and WebToUnity messages', () => {
    const inbound = parseUnityToWebMessage({
      version: 1,
      requestId: 'req-1',
      action: 'appPaused',
      payload: { timestampMs: 1735580000000 },
    });
    expect(inbound.action).toBe('appPaused');

    const outbound = parseWebToUnityMessage({
      version: 1,
      requestId: 'req-2',
      action: 'presentReward',
      payload: {
        receiptId: 'rcpt_12345678',
        milestoneId: 's1_moondust_100',
        rewardType: 'moondust',
        rewardAmount: 100,
        rewardLabel: '100 Moondust',
      },
    });
    expect(outbound.action).toBe('presentReward');
  });

  it('rejects unapproved economy-mutating bridge actions', () => {
    expect(() =>
      parseWebToUnityMessage({
        version: 1,
        requestId: 'req-evil',
        action: 'grantCurrency',
        payload: { gold: 999999 },
      })
    ).toThrow();

    expect(() =>
      parseUnityToWebMessage({
        version: 1,
        requestId: 'req-evil-2',
        action: 'setTrophies',
        payload: { trophies: 9999 },
      })
    ).toThrow();
  });

  it('rejects non-HTTPS external links in bridge.openExternal', () => {
    const bridge = new MiniMythsUnityBridge({ trustedOrigins: ['https://community.minimyths.example.com'] });
    expect(() => bridge.openExternal('javascript:alert(1)', 'social')).toThrow();
    expect(() => bridge.openExternal('http://insecure.example.com', 'social')).toThrow();
  });

  it('rejects untrusted origins in bridge.isOriginTrusted', () => {
    const bridge = new MiniMythsUnityBridge({ trustedOrigins: ['https://community.minimyths.example.com'] });
    expect(bridge.isOriginTrusted('https://community.minimyths.example.com')).toBe(true);
    expect(bridge.isOriginTrusted('https://evil-phishing.example.com')).toBe(false);
  });
});

describe('Balance Voting Confidentiality & Validation Rules', () => {
  it('enforces strict rejection of current-month aggregate fields in BalanceVoteStatusSchema', () => {
    expect(() =>
      BalanceVoteStatusSchema.parse({
        voteDateUtc: '2026-12-30',
        resetsAtUtc: '2026-12-31T00:00:00.000Z',
        secondsRemaining: 3600,
        hasVotedToday: true,
        todayVote: { buffCharacterId: 'hercules', nerfCharacterId: 'loki' },
        currentMonthLeaderboard: [{ id: 'loki', percent: 45 }],
      })
    ).toThrow();
  });

  it('rejects identical Buff and Nerf character choices', () => {
    const res = SubmitBalanceVoteRequestSchema.safeParse({
      buffCharacterId: 'hercules',
      nerfCharacterId: 'hercules',
    });
    expect(res.success).toBe(false);
  });
});

describe('Localization & Formatting Helpers', () => {
  it('detects RTL locales and formats countdowns accurately', () => {
    expect(isRtlLocale('ar')).toBe(true);
    expect(isRtlLocale('en')).toBe(false);
    expect(formatCountdownDuration(3665)).toBe('01h 01m');
    expect(formatCountdownDuration(90061)).toBe('1d 01h');
  });
});
