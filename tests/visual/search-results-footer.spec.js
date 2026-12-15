import { test, expect } from '@playwright/test';

// Regression: results sat ~214px below the navbar (main padding-top for the
// fixed navbar PLUS the legacy .finderPage margin-top: 8rem), and the footer
// vanished on /search because it only renders inside the (with-footer) group.

const similarArtist = (name, i) => ({
  name,
  mbid: `mbid-${i}`,
  image: '',
  imageWidth: null,
  imageHeight: null,
  spotifyUrl: 'https://example.com',
});

test.describe('Search results layout and footer', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/similar?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          matched: { name: 'Radiohead' },
          artist: {
            image: '',
            imageWidth: null,
            imageHeight: null,
            description: 'A band.',
          },
          similar: Array.from({ length: 12 }, (_, i) =>
            similarArtist(`Similar ${i}`, i)
          ),
        }),
      });
    });
  });

  test('no footer while searching, results start under navbar, footer covers searched artist on scroll', async ({ page }) => {
    await page.goto('/search');
    await page.waitForLoadState('networkidle');

    // While searching (input only), there is no footer.
    await expect(page.getByTestId('footer')).toHaveCount(0);
    await expect(page.getByTestId('search-input')).toBeVisible();

    await page.fill('[data-testid="search-input"]', 'Radiohead');
    await page.press('[data-testid="search-input"]', 'Enter');
    await page.getByTestId('artistCard').first().waitFor({ timeout: 15000 });

    // No wide gap: first result starts right below the fixed navbar.
    const gap = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="navbar"]')?.getBoundingClientRect();
      const first = document.querySelector('[data-testid="artistCard"]')?.getBoundingClientRect();
      return { navBottom: nav?.bottom ?? 0, firstTop: first?.top ?? 0 };
    });
    expect(gap.firstTop - gap.navBottom).toBeLessThanOrEqual(4);

    // With results, the footer is present in the page flow.
    const footer = page.getByTestId('footer');
    await expect(footer).toBeVisible();

    // Searched artist stays fixed in place while the list scrolls...
    const artistBefore = await page.getByTestId('searched-artist').boundingBox();
    await page.evaluate(() => window.scrollBy(0, 400));
    await page.waitForTimeout(300);
    const artistAfter = await page.getByTestId('searched-artist').boundingBox();
    expect(Math.abs(artistAfter.y - artistBefore.y)).toBeLessThanOrEqual(2);

    // ...and scrolling to the bottom brings the footer up over it (footer
    // reaches the searched artist's box and paints above it).
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    const cover = await page.evaluate(() => {
      const footerEl = document.querySelector('[data-testid="footer"]');
      const artistEl = document.querySelector('[data-testid="searched-artist"]');
      const f = footerEl.getBoundingClientRect();
      const a = artistEl.getBoundingClientRect();
      const overlapY = Math.min(f.bottom, a.bottom) - Math.max(f.top, a.top);
      const artistCenter = document.elementFromPoint(
        a.left + a.width / 2,
        a.top + a.height / 2
      );
      return {
        overlapY,
        footerCoversArtistCenter: footerEl.contains(artistCenter),
        footerTop: f.top,
        artistBottom: a.bottom,
      };
    });
    expect(cover.overlapY).toBeGreaterThan(0);
    expect(cover.footerCoversArtistCenter).toBe(true);
  });

  test('mobile: footer present with results and follows the list', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto('/search');
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('footer')).toHaveCount(0);

    await page.fill('[data-testid="search-input"]', 'Radiohead');
    await page.press('[data-testid="search-input"]', 'Enter');
    await page.getByTestId('artistCard').first().waitFor({ timeout: 15000 });

    await expect(page.getByTestId('footer')).toBeVisible();
    const gap = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="navbar"]')?.getBoundingClientRect();
      const artist = document.querySelector('[data-testid="searched-artist"]')?.getBoundingClientRect();
      return { navBottom: nav?.bottom ?? 0, artistTop: artist?.top ?? 0 };
    });
    expect(Math.abs(gap.artistTop - gap.navBottom)).toBeLessThanOrEqual(4);
  });
});
