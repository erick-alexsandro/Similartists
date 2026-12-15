import { test, expect } from '@playwright/test';

const viewports = [
  { name: 'iPhone 15', width: 393, height: 852, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { name: 'Pixel 8', width: 412, height: 915, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  { name: 'Desktop 1920', width: 1920, height: 1080, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: 'Desktop 1366', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: 'iPad Pro', width: 1024, height: 1366, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

async function captureMetrics(page) {
  return await page.evaluate(() => {
    const vv = window.visualViewport;
    const docEl = document.documentElement;
    const navbar = document.querySelector('[data-testid="navbar"]');
    const searchContainer = document.querySelector('[data-testid="search-container"]');
    const finderPage = document.querySelector('[data-testid="finder-page"]');
    const footer = document.querySelector('[data-testid="footer"]');
    const hasFooter = Boolean(footer);
    const video = document.querySelector('video');

    // Find the relevant content container for search page
    const contentContainer = searchContainer || finderPage;

    let videoRatio = null;
    if (video && video.videoWidth && video.videoHeight) {
      videoRatio = (video.videoWidth / video.videoHeight).toFixed(3);
    }

    const navHeight = navbar ? navbar.getBoundingClientRect().height : 0;
    const contentBottom = contentContainer ? contentContainer.getBoundingClientRect().bottom : 0;
    const footerTop = footer ? footer.getBoundingClientRect().top : 0;
    const footerGap = footerTop - contentBottom;
    const horizontalOverflow = docEl.scrollWidth - docEl.clientWidth;

    return {
      vvWidth: vv?.width ?? window.innerWidth,
      vvHeight: vv?.height ?? window.innerHeight,
      vvScale: vv?.scale ?? 1,
      vvOffsetTop: vv?.offsetTop ?? 0,
      scrollWidth: docEl.scrollWidth,
      clientWidth: docEl.clientWidth,
      navHeight: Math.round(navHeight),
      contentBottom: Math.round(contentBottom),
      footerTop: Math.round(footerTop),
      videoRatio,
      hasFooter,
      footerGap: Math.round(footerGap),
      horizontalOverflow: Math.round(horizontalOverflow),
    };
  });
}

for (const vp of viewports) {
  test.describe(`Viewport: ${vp.name} (${vp.width}x${vp.height})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: vp.isMobile, hasTouch: vp.hasTouch });

    test('homepage metrics', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);

      const metrics = await captureMetrics(page);
      console.log(`\n=== ${vp.name} HOME ===\n`, JSON.stringify(metrics, null, 2));

      expect(metrics.horizontalOverflow).toBeLessThanOrEqual(1);
      expect(metrics.navHeight).toBeGreaterThan(0);
      expect(metrics.hasFooter).toBe(true);
      expect(metrics.videoRatio).toBe('1.778');
    });

    test('search page metrics (initial)', async ({ page }) => {
      await page.goto('/search');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);

      const metrics = await captureMetrics(page);
      console.log(`\n=== ${vp.name} SEARCH INITIAL ===\n`, JSON.stringify(metrics, null, 2));

      expect(metrics.horizontalOverflow).toBeLessThanOrEqual(1);
      expect(metrics.navHeight).toBeGreaterThan(0);
      expect(metrics.hasFooter).toBe(false);
    });

    test('search page metrics (loading)', async ({ page }) => {
      await page.goto('/search');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);

      await page.fill('input[placeholder="Search for an artist"]', 'Radiohead');
      await page.press('input[placeholder="Search for an artist"]', 'Enter');
      await page.waitForTimeout(500);

      const metrics = await captureMetrics(page);
      console.log(`\n=== ${vp.name} SEARCH LOADING ===\n`, JSON.stringify(metrics, null, 2));

      expect(metrics.horizontalOverflow).toBeLessThanOrEqual(10);
    });

    test('search page metrics (results)', async ({ page }) => {
      await page.goto('/search');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);

      await page.fill('input[placeholder="Search for an artist"]', 'Radiohead');
      await page.press('input[placeholder="Search for an artist"]', 'Enter');
      await page.waitForSelector('[data-testid="artistCard"]', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(500);

      const metrics = await captureMetrics(page);
      console.log(`\n=== ${vp.name} SEARCH RESULTS ===\n`, JSON.stringify(metrics, null, 2));

      expect(metrics.horizontalOverflow).toBeLessThanOrEqual(1);
    });
  });
}