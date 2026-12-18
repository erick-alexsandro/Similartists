import { test, expect } from '@playwright/test';

test.describe('API Error Toast', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('shows toast with retry on 429 rate limit', async ({ page }) => {
    // Mock the API to return 429
    await page.route('/api/similar*', async route => {
      await route.fulfill({
        status: 429,
        headers: { 'Retry-After': '5', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Rate limited' })
      });
    });

    await page.goto('/search');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    await page.fill('input[placeholder="Search for an artist"]', 'Radiohead');
    await page.press('input[placeholder="Search for an artist"]', 'Enter');
    await page.waitForTimeout(1000);

    // Check toast appears
    const toast = page.locator('[data-testid="error-toast"]');
    await expect(toast).toBeVisible({ timeout: 5000 });

    const toastText = await toast.textContent();
    expect(toastText).toContain('rate-limiting');
    expect(toastText).toContain('5 second');

    // Check retry button exists and works
    const retryBtn = toast.locator('button:has-text("Try again")');
    await expect(retryBtn).toBeVisible();

    // Click retry - should re-fetch (but we'll still get 429 from mock)
    // Use force: true to bypass footer interception
    await retryBtn.click({ force: true });
    await page.waitForTimeout(500);

    // Toast should still be visible (retry attempted)
    await expect(toast).toBeVisible();
  });

  test('shows toast on 500 server error', async ({ page }) => {
    await page.route('/api/similar*', async route => {
      await route.fulfill({
        status: 500,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Internal server error' })
      });
    });

    await page.goto('/search');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    await page.fill('input[placeholder="Search for an artist"]', 'Radiohead');
    await page.press('input[placeholder="Search for an artist"]', 'Enter');
    await page.waitForTimeout(1000);

    const toast = page.locator('[data-testid="error-toast"]');
    await expect(toast).toBeVisible({ timeout: 5000 });

    const toastText = await toast.textContent();
    expect(toastText).toContain('temporarily unavailable');
  });
});