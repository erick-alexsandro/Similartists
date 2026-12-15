import { test, expect } from '@playwright/test';

const viewports = [
  { name: 'iPhone 15', width: 393, height: 852, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { name: 'Pixel 8', width: 412, height: 915, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  { name: 'Desktop 1920', width: 1920, height: 1080, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: 'Desktop 1366', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
];

for (const vp of viewports) {
  test.describe(`Command Palette Fill: ${vp.name} (${vp.width}x${vp.height})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: vp.isMobile, hasTouch: vp.hasTouch });

    test('finderBox fills usable viewport exactly', async ({ page }) => {
      await page.goto('/search');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);

      const metrics = await page.evaluate(() => {
        const vv = window.visualViewport;
        const searchContainer = document.querySelector('[data-testid="search-container"]');
        const finderBox = searchContainer?.querySelector('[class*="finderBox"]');
        const searchInput = document.querySelector('[data-testid="search-input"]');
        const nav = document.querySelector('[data-testid="navbar"]');

        if (!finderBox || !nav || !searchInput) return null;

        const navHeight = nav.getBoundingClientRect().height;
        const boxRect = finderBox.getBoundingClientRect();
        const inputRect = searchInput.getBoundingClientRect();
        const vvHeight = vv?.height ?? window.innerHeight;
        const vvWidth = vv?.width ?? window.innerWidth;
        const computed = getComputedStyle(searchInput);

        return {
          navHeight: Math.round(navHeight),
          boxTop: Math.round(boxRect.top),
          boxLeft: Math.round(boxRect.left),
          boxRight: Math.round(boxRect.right),
          boxBottom: Math.round(boxRect.bottom),
          boxWidth: Math.round(boxRect.width),
          boxHeight: Math.round(boxRect.height),
          inputTop: Math.round(inputRect.top),
          inputBottom: Math.round(inputRect.bottom),
          inputWidth: Math.round(inputRect.width),
          inputHeight: Math.round(inputRect.height),
          appearance: computed.appearance || computed.webkitAppearance,
          borderTopWidth: computed.borderTopWidth,
          boxShadow: computed.boxShadow,
          vvHeight: Math.round(vvHeight),
          vvWidth: Math.round(vvWidth),
          topMatch: Math.abs(boxRect.top - navHeight) <= 2,
          leftMatch: Math.abs(boxRect.left - 0) <= 2,
          rightMatch: Math.abs(boxRect.right - vvWidth) <= 2,
          bottomMatch: Math.abs(boxRect.bottom - vvHeight) <= 2,
          inputFillsBox:
            Math.abs(inputRect.top - boxRect.top) <= 2 &&
            Math.abs(inputRect.bottom - boxRect.bottom) <= 2 &&
            Math.abs(inputRect.left - boxRect.left) <= 2 &&
            Math.abs(inputRect.right - boxRect.right) <= 2,
        };
      });

      console.log(`\n=== ${vp.name} COMMAND PALETTE FILL ===\n`, JSON.stringify(metrics, null, 2));

      expect(metrics).not.toBeNull();
      expect(metrics.topMatch).toBe(true);
      expect(metrics.leftMatch).toBe(true);
      expect(metrics.rightMatch).toBe(true);
      expect(metrics.bottomMatch).toBe(true);
      expect(metrics.inputFillsBox).toBe(true);
      expect(metrics.appearance).toBe('none');
      expect(metrics.borderTopWidth).toBe('0px');
      expect(metrics.boxShadow === 'none' || metrics.boxShadow === '').toBe(true);
    });
  });
}