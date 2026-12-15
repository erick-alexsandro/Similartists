import { test, expect } from '@playwright/test';

test.describe('Skeleton Layout Parity (Desktop 1920)', () => {
  test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });

  test('skeleton cards match loaded cards position and size', async ({ page }) => {
    await page.goto('/search');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    // Trigger search to get loading state
    await page.fill('input[placeholder="Search for an artist"]', 'Radiohead');
    await page.press('input[placeholder="Search for an artist"]', 'Enter');
    await page.waitForTimeout(800); // catch loading state

    // Measure skeleton cards
    const skeletonMetrics = await page.evaluate(() => {
      const container = document.querySelector('[data-testid="finder-result-artists-loading"]');
      const cards = container?.querySelectorAll('[class*="artistCard"]');
      return Array.from(cards || []).map((card, i) => {
        const rect = card.getBoundingClientRect();
        return { index: i, top: Math.round(rect.top), left: Math.round(rect.left), width: Math.round(rect.width), height: Math.round(rect.height) };
      });
    });

    console.log('\n=== SKELETON CARDS ===\n', JSON.stringify(skeletonMetrics, null, 2));

    // Wait for results
    await page.waitForSelector('[data-testid="artistCard"]', { timeout: 15000 });
    await page.waitForTimeout(500);

    // Measure loaded cards
    const loadedMetrics = await page.evaluate(() => {
      const cards = document.querySelectorAll('[data-testid="artistCard"]');
      return Array.from(cards).map((card, i) => {
        const rect = card.getBoundingClientRect();
        return { index: i, top: Math.round(rect.top), left: Math.round(rect.left), width: Math.round(rect.width), height: Math.round(rect.height) };
      });
    });

    console.log('\n=== LOADED CARDS ===\n', JSON.stringify(loadedMetrics, null, 2));

    // Compare first 5 cards (or all available)
    const count = Math.min(skeletonMetrics.length, loadedMetrics.length, 5);
    for (let i = 0; i < count; i++) {
      const sk = skeletonMetrics[i];
      const ld = loadedMetrics[i];
      const topDiff = Math.abs(sk.top - ld.top);
      const leftDiff = Math.abs(sk.left - ld.left);
      const widthDiff = Math.abs(sk.width - ld.width);
      const heightDiff = Math.abs(sk.height - ld.height);

      console.log(`Card ${i}: topDiff=${topDiff}, leftDiff=${leftDiff}, widthDiff=${widthDiff}, heightDiff=${heightDiff}`);

      expect(topDiff).toBeLessThanOrEqual(2);
      expect(leftDiff).toBeLessThanOrEqual(2);
      expect(widthDiff).toBeLessThanOrEqual(2);
      expect(heightDiff).toBeLessThanOrEqual(2);
    }
  });
});