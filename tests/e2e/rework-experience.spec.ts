import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const URL = 'http://127.0.0.1:4178';
const GALLERY_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/51adc610-5fca-4996-9d9f-e6af12809ad0/rework_gallery';

let previewServer: ChildProcess;

function shotPath(filename: string): string {
  return path.join(GALLERY_DIR, filename);
}

async function waitForCommunityReady(page: Page): Promise<void> {
  await expect(page.getByTestId('pick-buff-slot')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('featured-video-thumb')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('go-to-home-event')).toBeVisible({ timeout: 15_000 });
}

async function dispatchHorizontalDrag(
  page: Page,
  selector: string,
  dx: number,
  options: { release?: boolean; steps?: number } = {}
): Promise<number[]> {
  const release = options.release ?? true;
  const steps = options.steps ?? 8;
  const box = (await page.locator(selector).first().boundingBox())!;
  const startX = Math.round(box.x + box.width * 0.72);
  const startY = Math.round(box.y + box.height * 0.5);
  const cdp = await page.context().newCDPSession(page);
  const trackSamples: number[] = [];

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: startX, y: startY }],
  });

  for (let i = 1; i <= steps; i++) {
    const curX = Math.round(startX + (dx * i) / steps);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: curX, y: startY }],
    });
    const tx = await page.evaluate((sel) => {
      const track = document.querySelector(sel)?.querySelector('.mm-carousel-track');
      if (!track) return 0;
      const matrix = window.getComputedStyle(track).transform;
      if (!matrix || matrix === 'none') return 0;
      const parsed = new DOMMatrixReadOnly(matrix);
      return parsed.m41;
    }, selector);
    trackSamples.push(tx);
  }

  if (release) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  }
  await cdp.detach();
  return trackSamples;
}

async function waitForTabSettled(
  page: Page,
  tab: 'news' | 'creators' | 'events'
): Promise<void> {
  await expect(page.getByTestId(`tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
  await expect
    .poll(async () => {
      return page.evaluate((name) => {
        const section = document.getElementById(`community-section-${name}`);
        const header = document.querySelector('.mm-header');
        if (!section || !header) return 999;
        return Math.abs(section.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 10);
      }, tab);
    })
    .toBeLessThan(6);
  const headerOffsetError = await page.evaluate(() => {
    const bar = document.querySelector('[data-testid="standalone-preview-bar"]');
    const barRect = bar?.getBoundingClientRect();
    const expectedTop = barRect && barRect.bottom > 0 ? barRect.bottom : 0;
    const header = document.querySelector('.mm-header');
    return header ? Math.abs(header.getBoundingClientRect().top - expectedTop) : 999;
  });
  expect(headerOffsetError).toBeLessThan(2);
}

test.describe.serial('Reworked Community Immersive Experience & Visual Audit', () => {
  test.beforeAll(async () => {
    fs.mkdirSync(GALLERY_DIR, { recursive: true });
    for (const f of fs.readdirSync(GALLERY_DIR)) {
      if (f.startsWith('_diag_')) {
        fs.unlinkSync(path.join(GALLERY_DIR, f));
      }
    }
    previewServer = spawn(
      'pnpm',
      [
        '--filter',
        '@minimyths/community',
        'exec',
        'vite',
        'preview',
        '--outDir',
        'dist-vercel',
        '--host',
        '127.0.0.1',
        '--port',
        '4178',
        '--strictPort',
      ],
      { cwd: ROOT, stdio: 'ignore' }
    );

    const started = Date.now();
    while (Date.now() - started < 25_000) {
      try {
        if ((await fetch(URL)).ok) return;
      } catch {
        // Wait for preview server
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('Standalone preview server failed to start on 4178');
  });

  test.afterAll(() => {
    previewServer?.kill('SIGTERM');
  });

  test('three environments, adaptive header slider, boundary transitions, and 320px responsiveness', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(URL);
    await waitForCommunityReady(page);

    // Normal player-facing URL must never expose debug bar
    await expect(page.getByTestId('standalone-preview-bar')).toHaveCount(0);

    // Initial environment is Divine Archives (News)
    await expect(page.locator('.mm-shell')).toHaveAttribute('data-env', 'news');
    await expect(page.locator('.mm-header')).toHaveAttribute('data-env', 'news');
    await expect(page.locator('.mm-env-header--news')).toBeVisible();
    await expect(page.locator('.mm-env-header--creators')).toBeVisible();
    await expect(page.locator('.mm-env-header--events')).toBeVisible();
    await page.screenshot({ path: shotPath('rework_01_news_top.png') });

    const sliderXNews = await page
      .locator('.mm-tabs-slider')
      .evaluate((el) => el.getBoundingClientRect().x);

    // Navigate to Creators (Creator's Agora)
    await page.getByTestId('tab-creators').click();
    await waitForTabSettled(page, 'creators');
    await expect(page.locator('.mm-shell')).toHaveAttribute('data-env', 'creators');
    await expect(page.locator('.mm-header')).toHaveAttribute('data-env', 'creators');
    const sliderXCreators = await page
      .locator('.mm-tabs-slider')
      .evaluate((el) => el.getBoundingClientRect().x);
    expect(sliderXCreators).toBeGreaterThan(sliderXNews + 40);
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_02_creators_agora.png') });

    // Capture News <-> Creators environmental transition seam
    await page.evaluate(() => {
      const div = document.querySelector('.mm-env-header--creators');
      const header = document.querySelector('.mm-header');
      if (div && header) {
        const y = window.scrollY + div.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 140;
        window.scrollTo(0, Math.max(0, y));
      }
    });
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_05_env_transition.png') });

    // Navigate to Events (Olympian Arena)
    await page.getByTestId('tab-events').click();
    await waitForTabSettled(page, 'events');
    await expect(page.locator('.mm-shell')).toHaveAttribute('data-env', 'events');
    await expect(page.locator('.mm-header')).toHaveAttribute('data-env', 'events');
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_03_events_arena.png') });

    await page.locator('[data-testid="weekly-event-2"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_04_events_weekly.png') });

    // Check 320px compact layout without horizontal overflow
    await page.setViewportSize({ width: 320, height: 680 });
    await page.getByTestId('tab-news').click();
    await waitForTabSettled(page, 'news');
    await expect(page.locator('.mm-shell')).toHaveAttribute('data-env', 'news');
    await page.waitForTimeout(160);
    const newsOverflow320 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(newsOverflow320).toBe(false);
    await page.screenshot({ path: shotPath('rework_06_news_320.png') });

    await page.getByTestId('tab-events').click();
    await waitForTabSettled(page, 'events');
    await expect(page.locator('.mm-shell')).toHaveAttribute('data-env', 'events');
    await page.waitForTimeout(160);
    const eventsOverflow320 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(eventsOverflow320).toBe(false);
    await page.screenshot({ path: shotPath('rework_07_events_320.png') });
  });

  test('true physical horizontal carousels on News and Featured Creators', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(URL);
    await waitForCommunityReady(page);

    const newsHeroSelector = '#community-section-news .mm-hero-media';
    const activeSlideDot = page.locator('#community-section-news .mm-dot-btn.is-active');
    const firstSlideLabel = await activeSlideDot.getAttribute('aria-label');

    // Short cancelled drag moves finger track but springs back cleanly to slide 1
    const cancelSamples = await dispatchHorizontalDrag(page, newsHeroSelector, -32, { steps: 6 });
    expect(cancelSamples.some((tx) => tx < -8)).toBe(true);
    await page.waitForTimeout(260);
    await expect(activeSlideDot).toHaveAttribute('aria-label', firstSlideLabel!);

    // Full swipe drag advances to slide 2
    const advanceSamples = await dispatchHorizontalDrag(page, newsHeroSelector, -150, { steps: 8 });
    expect(advanceSamples.some((tx) => tx < -50)).toBe(true);
    await expect(activeSlideDot).not.toHaveAttribute('aria-label', firstSlideLabel!);
    await page.waitForTimeout(280);
    await page.screenshot({ path: shotPath('rework_08_news_carousel_slide2.png') });

    // Scroll to Creators and verify Featured Creators multi-slide physical carousel
    await page.getByTestId('tab-creators').click();
    await expect(page.locator('.mm-shell')).toHaveAttribute('data-env', 'creators');
    const creatorDots = page.locator('#community-section-creators .mm-dot-btn');
    const dotCount = await creatorDots.count();
    expect(dotCount).toBeGreaterThan(1);

    const featuredViewport = '#community-section-creators .mm-carousel-viewport';
    await page.locator(featuredViewport).first().scrollIntoViewIfNeeded();
    await dispatchHorizontalDrag(page, featuredViewport, -150, { steps: 8 });
    await page.waitForTimeout(280);
    await expect(page.getByText('Bridge Ambush & Synergy Secrets')).toBeVisible();
    await page.screenshot({ path: shotPath('rework_09_creators_featured_slide2.png') });
  });

  test('full-screen archive, editorial balance patch cards, reports, poll, weekly event, and picker', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(URL);
    await waitForCommunityReady(page);

    // 1) Scroll halfway to News Archive -> open News Archive -> scroll archive -> open Patch Notes article
    const openArchiveBtn = page.getByTestId('open-news-archive');
    await openArchiveBtn.scrollIntoViewIfNeeded();
    const savedRootY = await page.evaluate(() => window.scrollY);

    await openArchiveBtn.click();
    const archiveScreen = page.getByTestId('news-archive-screen');
    await expect(archiveScreen).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/mm-has-fullscreen-overlay/);
    await page.waitForTimeout(240);
    await page.screenshot({ path: shotPath('rework_10_news_archive.png') });

    // Scroll inside archive, open Season 1 Patch Notes v1.0
    await archiveScreen.locator('.mm-screen-scroll').evaluate((el) => {
      el.scrollTop = 75;
    });
    const archiveScrollBeforeArticle = await archiveScreen
      .locator('.mm-screen-scroll')
      .evaluate((el) => el.scrollTop);

    await page.getByTestId('archive-item-season-one-victory-hunt').click();
    const reader = page.getByTestId('article-reader-screen');
    await expect(reader).toBeVisible();
    await expect(reader.locator('.mm-balance-patch-card')).toHaveCount(3);
    await expect(reader.locator('.mm-ed-list.is-ordered')).toBeVisible();
    await expect(reader.locator('.mm-ed-video-card')).toBeVisible();
    await page.waitForTimeout(220);
    await page.screenshot({ path: shotPath('rework_11_article_patch_notes.png') });

    await reader.locator('.mm-screen-scroll').evaluate((el) => {
      el.scrollTop = 320;
    });
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_12_article_patch_detail.png') });

    // Back returns to News Archive preserving archive scrollTop
    await page.getByTestId('screen-back-btn').click();
    await expect(archiveScreen).toBeVisible();
    await expect
      .poll(() => archiveScreen.locator('.mm-screen-scroll').evaluate((el) => el.scrollTop))
      .toBeCloseTo(archiveScrollBeforeArticle, 0);

    // Open Age of Myths article to verify Markdown Table + Developer Callout
    await page.getByTestId('archive-item-a-new-age-of-myths').click();
    const tableReader = page.getByTestId('article-reader-screen');
    await expect(tableReader.locator('.mm-ed-table')).toBeVisible();
    await expect(tableReader.locator('.mm-ed-callout.is-dev')).toBeVisible();
    await tableReader.locator('.mm-screen-scroll').evaluate((el) => {
      el.scrollTop = 440;
    });
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_13_article_table_devnote.png') });

    // Back to Archive, then Escape back to main Community preserving exact root scrollY
    await page.getByTestId('screen-back-btn').click();
    await expect(archiveScreen).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(archiveScreen).toHaveCount(0);
    await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), savedRootY)).toBeLessThan(3);

    // 2) Buff or Nerf color-matched wells & full-screen Collection picker
    const buffSlot = page.getByTestId('pick-buff-slot');
    await buffSlot.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.screenshot({ path: shotPath('rework_14_buff_nerf_slots.png') });

    await buffSlot.click();
    const picker = page.getByTestId('character-picker-screen');
    await expect(picker).toBeVisible();
    await page.screenshot({ path: shotPath('rework_15_character_picker.png') });
    await page.getByTestId('roster-char-hercules').click();
    await page.getByTestId('confirm-character-pick').click();

    await page.getByTestId('pick-nerf-slot').click();
    await page.getByTestId('roster-tab-champions').click();
    await page.getByTestId('roster-char-athena').click();
    await page.getByTestId('confirm-character-pick').click();
    await page.screenshot({ path: shotPath('rework_16_balance_selected.png') });

    await page.getByTestId('submit-daily-vote').click();
    await expect(page.getByTestId('voted-today-badge')).toBeVisible();
    await page.waitForTimeout(340);
    await page.screenshot({ path: shotPath('rework_17_balance_submitted.png') });

    // 3) Voting Results Archive -> Monthly Report full-screen stack
    await page.getByTestId('open-balance-reports').click();
    await expect(page.getByTestId('balance-reports-screen')).toBeVisible();
    await page.locator('[data-testid^="report-item-"]').first().click();
    await expect(page.getByRole('heading', { name: /TOP BUFFS/i })).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: shotPath('rework_18_monthly_balance_report.png') });
    await page.getByTestId('screen-back-btn').click();
    await expect(page.locator('[data-testid^="report-item-"]').first()).toBeVisible();
    await page.getByTestId('screen-back-btn').click();
    await expect(page.getByTestId('balance-reports-screen')).toHaveCount(0);

    // 4) Poll vote + Poll Archive full-screen
    await page.locator('[data-testid^="poll-option-"]').first().click();
    await page.getByTestId('submit-poll-vote').click();
    await expect(page.getByText('Vote recorded').first()).toBeVisible();
    await page.getByTestId('open-poll-archive').click();
    await expect(page.getByTestId('poll-archive-screen')).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: shotPath('rework_19_poll_archive.png') });
    await page.keyboard.press('Escape');

    // 5) Weekly Event full-screen briefing
    await page.locator('[data-testid="weekly-event-2"] button').first().click();
    await expect(page.getByTestId('weekly-event-screen')).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: shotPath('rework_20_weekly_event_screen.png') });
    await page.getByTestId('screen-back-btn').click();
    await expect(page.getByTestId('weekly-event-screen')).toHaveCount(0);
  });

  test('card-free multi-tier Mystery Box opening and currency reward stage', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(URL);
    await waitForCommunityReady(page);

    // 1) Redeem OLYMPUSBOX (3 taps, 5-star tier) & verify strict card-free 3D reward reveal
    await page.getByTestId('open-redeem-modal').scrollIntoViewIfNeeded();
    await page.getByTestId('open-redeem-modal').click();
    await page.getByTestId('redeem-code-input').fill('OLYMPUSBOX');
    await page.getByTestId('submit-redeem-code').click();

    const overlay = page.getByTestId('reward-opening-overlay');
    await expect(overlay).toBeVisible();
    await page.screenshot({ path: shotPath('rework_21_box_olympus_idle.png') });

    const tapTarget = page.getByTestId('myth-box-tap-target');
    await tapTarget.click();
    await page.waitForTimeout(140);
    await tapTarget.click();
    await page.waitForTimeout(140);
    await tapTarget.click();

    await expect(page.getByTestId('reward-revealed-heading')).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('reward-objects-reveal')).toBeVisible();
    await expect(overlay.locator('.mm-card-back, [class*="card-flip"], .mm-flip-card')).toHaveCount(0);
    await page.waitForTimeout(340);
    // Verify heading and Collect button fit cleanly inside viewport without clipping
    const headingTop = await page
      .getByTestId('reward-revealed-heading')
      .evaluate((el) => el.getBoundingClientRect().top);
    const collectBottom = await page
      .getByTestId('collect-reward-btn')
      .evaluate((el) => el.getBoundingClientRect().bottom);
    expect(headingTop).toBeGreaterThanOrEqual(8);
    expect(collectBottom).toBeLessThanOrEqual(840);
    await page.screenshot({ path: shotPath('rework_22_box_olympus_revealed.png') });
    await page.getByTestId('collect-reward-btn').click();
    await expect(overlay).toHaveCount(0);

    // 2) Redeem GIFTBOX (2-tap tier) & verify 2 taps trigger reveal cleanly
    await page.getByTestId('open-redeem-modal').click();
    await page.getByTestId('redeem-code-input').fill('GIFTBOX');
    await page.getByTestId('submit-redeem-code').click();
    await expect(overlay).toBeVisible();
    await tapTarget.click();
    await page.waitForTimeout(140);
    await tapTarget.click();
    await expect(page.getByTestId('reward-revealed-heading')).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: shotPath('rework_23_box_gift_revealed.png') });
    await page.getByTestId('collect-reward-btn').click();

    // 3) Events Claim Currency Milestone -> card-free direct 3D reward stage + scroll restoration
    const claimBtn = page.getByTestId('claim-milestone-s1_moondust_100');
    await claimBtn.scrollIntoViewIfNeeded();
    await claimBtn.click();
    await expect(page.getByTestId('reward-revealed-heading')).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: shotPath('rework_24_currency_claim_revealed.png') });
    await page.getByTestId('collect-reward-btn').click();
    await expect(overlay).toHaveCount(0);
    await expect(page.getByTestId('milestone-card-s1_moondust_100')).toContainText(/Claimed/i);
  });

  test('debug scenarios (ineligible, grace period, offline error) and AR RTL layout', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${URL}/?debug=1`);
    await waitForCommunityReady(page);
    await expect(page.getByTestId('standalone-preview-bar')).toBeVisible();

    const select = page.getByTestId('preview-scenario-select');
    await select.selectOption('ineligible');
    await page.getByTestId('tab-events').click();
    await waitForTabSettled(page, 'events');
    await expect(page.locator('#community-section-events')).toContainText(
      /Contribute 3 more duels to qualify/i
    );
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_25_debug_ineligible.png') });

    await select.selectOption('grace_period');
    await expect(page.locator('#community-section-events')).toContainText(/Claim window closes in/i);
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_26_debug_grace.png') });

    await select.selectOption('offline_error');
    await page.getByTestId('tab-news').click();
    await waitForTabSettled(page, 'news');
    await expect(page.getByText(/Connection interrupted|Try Again/i).first()).toBeVisible();
    await page.waitForTimeout(160);
    await page.screenshot({ path: shotPath('rework_27_debug_offline.png') });

    await select.selectOption('active');
    await waitForCommunityReady(page);

    // AR RTL verification + slider alignment + 0px horizontal overflow
    await page.getByTestId('preview-locale-ar').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await page.getByTestId('tab-news').click();
    await waitForTabSettled(page, 'news');
    await page.waitForTimeout(160);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
      true
    );
    await page.screenshot({ path: shotPath('rework_28_rtl_ar_news.png') });

    await page.getByTestId('tab-events').click();
    await waitForTabSettled(page, 'events');
    await expect(page.locator('.mm-shell')).toHaveAttribute('data-env', 'events');
    await page.waitForTimeout(160);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
      true
    );
    await page.screenshot({ path: shotPath('rework_29_rtl_ar_events.png') });
  });
});
