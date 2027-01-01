import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const URL = 'http://127.0.0.1:5181';
let server: ChildProcess;
const tabs = ['news', 'creators', 'events'] as const;
type Tab = typeof tabs[number];

async function atSection(page: Page, tab: Tab) {
  await expect(page.getByTestId(`tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => page.evaluate((name) => {
    const section = document.getElementById(`community-section-${name}`)!;
    const header = document.querySelector('.mm-header')!;
    return Math.abs(section.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 10);
  }, tab)).toBeLessThan(5);
}

async function manualScroll(page: Page, tab: Tab) {
  await page.evaluate((name) => {
    const section = document.getElementById(`community-section-${name}`)!;
    const header = document.querySelector('.mm-header')!;
    window.scrollTo(0, window.scrollY + section.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 10);
  }, tab);
  await atSection(page, tab);
}

test.describe('Standalone Community continuous navigation', () => {
  test.beforeAll(async () => {
    server = spawn('pnpm', ['--filter', '@minimyths/community', 'exec', 'vite', '--host', '127.0.0.1', '--port', '5181', '--strictPort'], {
      cwd: ROOT, env: { ...process.env, VITE_STANDALONE_MOCK: 'true' }, stdio: 'ignore',
    });
    const start = Date.now();
    while (Date.now() - start < 25000) {
      try { if ((await fetch(URL)).ok) return; } catch { /* wait for dev server */ }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error('Standalone Community dev server did not start');
  });
  test.afterAll(() => server?.kill('SIGTERM'));

  for (const width of [320, 360, 390, 430, 500]) {
    test(`continuous scrolling and state retention at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(URL);
      await expect(page.getByTestId('featured-video-thumb')).toBeVisible();
      await expect(page.getByTestId('go-to-home-event')).toBeVisible();
      await expect(page.getByTestId('pick-buff-slot')).toBeVisible();
      await expect(page.locator('.mm-continuous-section')).toHaveCount(3);
      expect(await page.locator('.mm-continuous-section').evaluateAll(nodes => nodes.map(n => n.id))).toEqual(tabs.map(t => `community-section-${t}`));
      await page.getByTestId('tab-events').click();
      await atSection(page, 'events');
      expect(await page.locator('.mm-header').evaluate(node => node.getBoundingClientRect().top)).toBeCloseTo(0, 0);
      await manualScroll(page, 'creators');
      await page.getByTestId('category-btn-Guides').click();
      await expect(page.getByTestId('category-btn-Guides')).toHaveClass(/mm-btn--gold/);
      await manualScroll(page, 'news');
      await manualScroll(page, 'creators');
      await expect(page.getByTestId('category-btn-Guides')).toHaveClass(/mm-btn--gold/);
      await page.getByTestId('tab-events').click();
      await page.getByTestId('tab-news').click();
      await page.getByTestId('tab-creators').click();
      await atSection(page, 'creators');
      await page.getByTestId('tab-news').click();
      await atSection(page, 'news');
      const archive = page.getByTestId('open-news-archive');
      await archive.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => window.scrollY);
      await archive.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect.poll(() => page.evaluate((saved) => Math.abs(window.scrollY - saved), before)).toBeLessThan(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath(`continuous-${width}.png`) });
    });
  }
  test('an external scroll interrupts an in-flight tab animation without snapping back', async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByTestId('featured-video-thumb')).toBeVisible();
    await expect(page.getByTestId('go-to-home-event')).toBeVisible();
    await page.getByTestId('tab-events').click();
    await expect(page.getByTestId('tab-events')).toHaveAttribute('aria-selected', 'true');
    await manualScroll(page, 'creators');
    await expect(page.locator('html')).not.toHaveClass(/mm-scroll-navigating/);
    // Observe multiple frames after the original animation would have completed.
    await page.waitForTimeout(650);
    await atSection(page, 'creators');
    await manualScroll(page, 'news');
  });

  test('tab animation keeps one stable selection and settles without overshoot', async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByTestId('featured-video-thumb')).toBeVisible();
    await expect(page.getByTestId('go-to-home-event')).toBeVisible();
    await page.getByTestId('tab-news').click();
    await atSection(page, 'news');
    await page.getByTestId('tab-events').click();
    const trace = await page.evaluate(async () => {
      const samples: { y: number; active: string[] }[] = [];
      const deadline = performance.now() + 1100;
      while (performance.now() < deadline) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        samples.push({
          y: window.scrollY,
          active: Array.from(document.querySelectorAll('.mm-tab[aria-selected="true"]'), n => n.id),
        });
      }
      return samples;
    });
    await atSection(page, 'events');
    expect(trace.length).toBeGreaterThan(3);
    expect(trace.every(sample => sample.active.length === 1 && sample.active[0] === 'community-tab-events')).toBe(true);
    expect(trace.every((sample, index) => index === 0 || sample.y >= trace[index - 1]!.y - 2)).toBe(true);
    expect(Math.abs(trace.at(-1)!.y - trace.at(-2)!.y)).toBeLessThan(2);
  });

  test('small boundary movements do not flicker the active tab', async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByTestId('featured-video-thumb')).toBeVisible();
    await expect(page.getByTestId('go-to-home-event')).toBeVisible();
    const placeCreators = async (delta: number) => {
      await page.evaluate((d) => {
        const section = document.getElementById('community-section-creators')!;
        const header = document.querySelector('.mm-header')!.getBoundingClientRect().height + 10;
        const line = header + Math.min(72, Math.max(32, (window.innerHeight - header) * .08));
        window.scrollTo(0, window.scrollY + section.getBoundingClientRect().top - line - d);
      }, delta);
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    };
    await placeCreators(24);
    await expect(page.getByTestId('tab-news')).toHaveAttribute('aria-selected', 'true');
    await placeCreators(-3);
    await expect(page.getByTestId('tab-news')).toHaveAttribute('aria-selected', 'true');
    await placeCreators(-24);
    await expect(page.getByTestId('tab-creators')).toHaveAttribute('aria-selected', 'true');
    await placeCreators(3);
    await expect(page.getByTestId('tab-creators')).toHaveAttribute('aria-selected', 'true');
    await placeCreators(24);
    await expect(page.getByTestId('tab-news')).toHaveAttribute('aria-selected', 'true');
  });

  test('real touch gestures preserve vertical navigation and horizontal carousel controls', async ({ page }) => {
    await page.goto(URL);
    await expect(page.getByTestId('featured-video-thumb')).toBeVisible();
    const media = page.locator('#community-section-news .mm-hero-media');
    await expect(media).toBeInViewport();
    const slide = page.locator('#community-section-news .mm-dot-btn.is-active');
    const beforeSlide = await slide.getAttribute('aria-label');
    const bounds = (await media.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const x = Math.round(bounds.x + bounds.width * .75);
    const y = Math.round(bounds.y + bounds.height * .5);
    async function swipe(dx: number, dy: number) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(x + dx * i / 8), y: Math.round(y + dy * i / 8) }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await swipe(-100, 0);
    await expect(slide).not.toHaveAttribute('aria-label', beforeSlide!);
    const currentSlide = await slide.getAttribute('aria-label');
    await swipe(0, -80);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(slide).toHaveAttribute('aria-label', currentSlide!);
    await cdp.detach();
  });

  test('reduced motion jumps directly to the requested section', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(URL);
    await expect(page.getByTestId('featured-video-thumb')).toBeVisible();
    await expect(page.getByTestId('go-to-home-event')).toBeVisible();
    await page.getByTestId('tab-events').click();
    await atSection(page, 'events');
    await page.getByTestId('tab-news').click();
    await atSection(page, 'news');
  });
});
