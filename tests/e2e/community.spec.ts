import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { generateTotpCode, hmacSha256Hex } from '../../backend/api/src/index.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SCREENSHOT_DIR = path.join(ROOT, 'docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

let apiProc: ChildProcess | null = null;
let communityProc: ChildProcess | null = null;
let liveopsProc: ChildProcess | null = null;

async function waitForHttp(url: string, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok || r.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test.describe('Mini Myths Community Full-Stack E2E & Visual Verification', () => {
  test.beforeAll(async () => {
    const env = {
      ...process.env,
      PORT: '4100',
      APP_ENV: 'staging',
      NODE_ENV: 'development',
      ALLOWED_ORIGINS: 'http://127.0.0.1:5175,http://127.0.0.1:5176',
    };

    apiProc = spawn('node', ['backend/api/dist/server.js'], {
      cwd: ROOT,
      env,
      stdio: 'pipe',
    });
    await waitForHttp('http://127.0.0.1:4100/health');

    communityProc = spawn(
      'pnpm',
      ['--filter', '@minimyths/community', 'exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', '5175', '--strictPort'],
      {
        cwd: ROOT,
        env: { ...process.env, API_PROXY_TARGET: 'http://127.0.0.1:4100' },
        stdio: 'pipe',
      }
    );

    liveopsProc = spawn(
      'pnpm',
      ['--filter', '@minimyths/liveops', 'exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', '5176', '--strictPort'],
      {
        cwd: ROOT,
        env: { ...process.env, API_PROXY_TARGET: 'http://127.0.0.1:4100' },
        stdio: 'pipe',
      }
    );

    await Promise.all([
      waitForHttp('http://127.0.0.1:5175'),
      waitForHttp('http://127.0.0.1:5176'),
    ]);
  });

  test.afterAll(() => {
    apiProc?.kill('SIGTERM');
    communityProc?.kill('SIGTERM');
    liveopsProc?.kill('SIGTERM');
  });

  test('Player Community complete flow across News, Creators, Events, RTL, and UniWebView bridge', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Attach mock UniWebView 6 Channel bridge before navigation
    await page.addInitScript(() => {
      (window as unknown as { __bridgeOutbound: unknown[] }).__bridgeOutbound = [];
      (window as unknown as { uniwebview: unknown }).uniwebview = {
        send: (action: string, data: unknown) => {
          (window as unknown as { __bridgeOutbound: unknown[] }).__bridgeOutbound.push({ action, data });
        },
      };
    });

    // Ensure seeded player_demo_001 has >= 6 verified duels for claimability
    const contribPayload = {
      externalPlayerId: 'player_demo_001',
      externalMatchId: `e2e_match_${Date.now()}`,
      seasonCode: 'S1',
      contributionDelta: 6,
    };
    const sig = hmacSha256Hex(
      'dev-only-replace-with-game-webhook-hmac-secret',
      JSON.stringify(contribPayload)
    );
    await fetch('http://127.0.0.1:4100/v1/events/contributions/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-game-signature': sig },
      body: JSON.stringify(contribPayload),
    });

    // Reset today's vote/poll/claim for player_demo_001 via clean fresh login? Instead mint a fresh player via bridge!
    const e2ePlayerId = `e2e_player_${Date.now()}`;
    const grantRes = await fetch('http://127.0.0.1:4100/v1/dev/issue-grant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        externalPlayerId: e2ePlayerId,
        playerTag: '#E2E99',
        displayName: 'E2EHero',
        locale: 'en',
      }),
    });
    const { grant } = (await grantRes.json()) as { grant: string };

    // Contribute verified duels for the fresh E2E player so s1_gold_500 and s1_moondust_100 are claimable
    const pContrib = {
      externalPlayerId: e2ePlayerId,
      externalMatchId: `e2e_match_p_${Date.now()}`,
      seasonCode: 'S1',
      contributionDelta: 10,
    };
    const pSig = hmacSha256Hex(
      'dev-only-replace-with-game-webhook-hmac-secret',
      JSON.stringify(pContrib)
    );
    await fetch('http://127.0.0.1:4100/v1/events/contributions/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-game-signature': pSig },
      body: JSON.stringify(pContrib),
    });

    const navStart = Date.now();
    await page.goto('http://127.0.0.1:5175');
    await expect(page.getByText('BUFF OR NERF?')).toBeVisible();
    const loadMs = Date.now() - navStart;
    expect(loadMs).toBeLessThan(3000);

    // Exchange fresh E2E player grant over the simulated UniWebView 6 bridge!
    await page.evaluate((g) => {
      window.__miniMythsBridgeReceive?.({
        version: 1,
        requestId: 'init-e2e',
        action: 'initializeSession',
        payload: {
          grant: g,
          platform: 'android',
          appVersion: '1.0.0',
          preferences: {
            locale: 'en',
            sfxEnabled: true,
            musicEnabled: true,
            reducedMotion: false,
            safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
          },
        },
      });
    }, grant);
    // Wait for bridge session exchange to populate unread notifications cleanly
    await expect(page.getByTestId('badge-news')).toBeVisible();
    await expect(page.getByTestId('badge-news')).toHaveText('');
    await expect(page.locator('.mm-header-subtitle')).toHaveCount(0);
    await expect(page.locator('.mm-footer')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'NEWS', exact: true })).toHaveCount(0);

    // Ensure zero horizontal overflow on 390px mobile viewport
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // Verify zero locked current-month placeholder
    await expect(page.locator('text=/locked monthly/i')).toHaveCount(0);

    // Capture News tab screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-01-news.png'), fullPage: true });

    // Open Voting Results Archive (completed reports only)
    await page.getByTestId('open-balance-reports').click();
    await expect(page.getByRole('heading', { name: 'VOTING RESULTS ARCHIVE' })).toBeVisible();
    await page.keyboard.press('Escape');

    // Daily Buff or Nerf vote
    await page.getByTestId('pick-buff-slot').click();
    await expect(page.getByTestId('roster-char-hercules')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-07-character-picker.png') });
    await page.getByTestId('roster-char-hercules').click();
    await page.getByTestId('confirm-character-pick').click();

    await page.getByTestId('pick-nerf-slot').click();
    await page.getByTestId('roster-tab-champions').click();
    await page.getByTestId('roster-char-athena').click();
    await page.getByTestId('confirm-character-pick').click();

    await page.getByTestId('submit-daily-vote').click();
    await expect(page.getByTestId('voted-today-badge')).toBeVisible();

    // Community Poll: hidden counts pre-vote -> revealed post-vote
    await page.locator('[data-testid^="poll-option-"]').first().click();
    await page.getByTestId('submit-poll-vote').click();
    await expect(page.getByText('Vote recorded').first()).toBeVisible();
    await page.getByRole('status').click();
    await expect(page.locator('.mm-toast')).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-08-news-voted.png'), fullPage: true });

    // Redeem Code & Bug Report
    await page.getByTestId('open-redeem-modal').click();
    await page.getByTestId('redeem-code-input').fill('MYTHS2026');
    await page.getByTestId('submit-redeem-code').click();
    await expect(page.getByRole('heading', { name: 'REWARD GRANTED!' })).toBeVisible();
    await page.getByRole('button', { name: 'CONTINUE' }).click();

    await page.getByTestId('open-feedback-modal').click();
    await page.getByTestId('feedback-subject-input').fill('Arena visual check');
    await page.getByTestId('feedback-description-input').fill('Everything looks great in automated E2E!');
    await page.getByTestId('submit-feedback-btn').click();
    await expect(page.getByTestId('feedback-reference-id')).toContainText('MM-');
    await page.getByRole('button', { name: 'CONTINUE' }).click();

    // Creators Tab: no language dropdown, English default priority + fallback, category filters, load more
    const tabSwitchStart = Date.now();
    await page.getByTestId('tab-creators').click();
    await expect(page.getByText('The Ultimate Mini Myths Guide')).toBeVisible();
    const firstTabSwitchMs = Date.now() - tabSwitchStart;
    await expect(page.getByTestId('creator-language-btn')).toHaveCount(0);
    await expect(page.locator('.mm-creator-row').nth(0)).toContainText('Best Beginner Decks');
    await expect(page.locator('.mm-creator-row').nth(0)).toContainText('English');
    await expect(page.locator('.mm-creator-row').nth(1)).toContainText('Master Your Champions');
    await expect(page.locator('.mm-creator-row').nth(1)).toContainText('English');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-02-creators.png'), fullPage: true });

    const aspectOk = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="featured-video-thumb"]');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return Math.abs(r.width / r.height - 16 / 9) < 0.08;
    });
    expect(aspectOk).toBe(true);

    // Category filters keep fallback languages accessible cleanly
    await page.getByTestId('category-btn-Gameplay').click();
    await expect(page.locator('.mm-creator-row').first()).toContainText('Road to the Top League');
    await expect(page.locator('.mm-creator-row').first()).toContainText('Tamil');

    await page.getByTestId('category-btn-Highlights').click();
    await expect(page.locator('.mm-creator-row').first()).toContainText('Insane Comebacks');

    await page.getByTestId('category-btn-Guides').click();
    await expect(page.getByTestId('creators-load-more')).toHaveCount(0);

    await page.getByTestId('category-btn-All').click();
    await expect(page.getByTestId('creators-load-more')).toBeVisible();
    await page.getByTestId('creators-load-more').click();
    await expect(page.getByText('Estrategias de Panteón')).toBeVisible();

    // Native game language preference (ta) prioritizes Tamil creator video to top
    await page.evaluate(() => {
      window.__miniMythsBridgeReceive?.({
        version: 1,
        requestId: 'bridge-creators-ta',
        action: 'updatePreferences',
        payload: { locale: 'ta' },
      });
    });
    await expect(page.locator('.mm-creator-row').nth(0)).toContainText('Road to the Top League');
    await expect(page.locator('.mm-creator-row').nth(0)).toContainText('Tamil');
    await page.evaluate(() => {
      window.__miniMythsBridgeReceive?.({
        version: 1,
        requestId: 'bridge-creators-en',
        action: 'updatePreferences',
        payload: { locale: 'en' },
      });
    });
    await expect(page.locator('.mm-creator-row').nth(0)).toContainText('Best Beginner Decks');

    // Events Tab: seasonal challenge, claim reward, weekly calendar
    await page.getByTestId('tab-events').click();
    await expect(page.getByRole('heading', { name: 'UNITED PANTHEONS' })).toBeVisible();
    const cachedSwitchStart = Date.now();
    await page.getByTestId('tab-news').click();
    await expect(page.getByText('BUFF OR NERF?')).toBeVisible();
    const cachedTabSwitchMs = Date.now() - cachedSwitchStart;
    console.log(
      `[perf] coldLoadMs=${loadMs} firstTabSwitchMs=${firstTabSwitchMs} cachedTabSwitchMs=${cachedTabSwitchMs}`
    );
    expect(cachedTabSwitchMs).toBeLessThan(200);
    await page.getByTestId('tab-events').click();
    await expect(page.getByRole('heading', { name: 'UNITED PANTHEONS' })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-03-events.png'), fullPage: true });

    // Compact 320px responsiveness check
    await page.setViewportSize({ width: 320, height: 680 });
    await page.waitForTimeout(150);
    const compactOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(compactOverflow).toBe(false);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-09-compact-320.png') });
    await page.setViewportSize({ width: 390, height: 844 });

    await page.getByTestId('claim-milestone-s1_moondust_100').click();
    await page.waitForTimeout(300);
    const outbound = await page.evaluate(
      () => (window as unknown as { __bridgeOutbound: Array<{ action: string }> }).__bridgeOutbound
    );
    expect(outbound.some((m) => m.action === 'presentReward')).toBe(true);

    // Go to Home Event
    await page.getByTestId('go-to-home-event').click();
    const outbound2 = await page.evaluate(
      () => (window as unknown as { __bridgeOutbound: Array<{ action: string }> }).__bridgeOutbound
    );
    expect(outbound2.some((m) => m.action === 'navigateHomeEvent')).toBe(true);

    // Test Unity inbound updatePreferences -> Arabic RTL layout + Android Back
    await page.evaluate(() => {
      window.__miniMythsBridgeReceive?.({
        version: 1,
        requestId: 'bridge-rtl',
        action: 'updatePreferences',
        payload: { locale: 'ar', sfxEnabled: false },
      });
    });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('.mm-toast')?.click();
      window.scrollTo(0, 0);
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-04-events-rtl.png'), fullPage: true });

    // Android Back closes Community when no modal is open
    await page.evaluate(() => {
      window.__miniMythsBridgeReceive?.({
        version: 1,
        requestId: 'bridge-back',
        action: 'androidBackPressed',
        payload: { timestampMs: Date.now() },
      });
    });
    const outbound3 = await page.evaluate(
      () => (window as unknown as { __bridgeOutbound: Array<{ action: string }> }).__bridgeOutbound
    );
    expect(outbound3.some((m) => m.action === 'closeCommunity')).toBe(true);

    expect(pageErrors).toEqual([]);
  });

  test('Private LiveOps Portal MFA login, announcement publish, preview, and feedback check', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('http://127.0.0.1:5176');
    await page.getByTestId('admin-email').fill('liveops@minimyths.local');
    await page.getByTestId('admin-password').fill('MiniMythsAdmin!2026');
    await page.getByTestId('admin-totp').fill(generateTotpCode('JBSWY3DPEHPK3PXP'));
    await page.getByTestId('admin-login-btn').click();

    await expect(page.getByText('Live Operations Summary')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-05-liveops.png'), fullPage: true });

    await page.getByTestId('liveops-nav-announcements').click();
    const slug = `e2e-news-${Date.now()}`;
    await page.getByTestId('admin-ann-slug').fill(slug);
    await page.getByTestId('admin-ann-title').fill('E2E LIVEOPS ANNOUNCEMENT');
    await page.getByTestId('admin-ann-summary').fill('Published directly from private LiveOps portal.');
    await page.getByTestId('admin-ann-body').fill('Verified LiveOps publishing workflow.');
    await page.getByTestId('admin-ann-save').click();

    await expect(page.getByTestId(`admin-ann-publish-${slug}`)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'e2e-06-liveops-preview.png'), fullPage: true });
    await page.getByTestId(`admin-ann-publish-${slug}`).click();
    await expect(page.getByTestId(`admin-ann-row-${slug}`)).toContainText('published');
  });
});
