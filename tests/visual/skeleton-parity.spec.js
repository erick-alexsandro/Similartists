import { test, expect } from "@playwright/test";

const result = {
  matched: { name: "Radiohead" },
  artist: { description: "An English rock band formed in Abingdon, Oxfordshire." },
  similar: Array.from({ length: 10 }, (_, i) => ({ name: `Similar artist ${i + 1}` })),
};

const viewports = [
  { width: 320, height: 568 },
  { width: 393, height: 852 },
  { width: 1024, height: 768 },
  { width: 1366, height: 450 },
  { width: 1920, height: 500 },
  { width: 1920, height: 1080 },
];

async function expectCenteredMobilePanel(panel, description, viewportWidth) {
  const panelBox = await panel.boundingBox();
  const imageBox = await panel.locator('[class*="finderArtistImage"]').boundingBox();
  const descriptionBox = await description.boundingBox();
  expect(panelBox.x).toBeCloseTo(0, 0);
  expect(panelBox.width).toBeCloseTo(viewportWidth, 0);
  await expect(panel).toHaveCSS("border-bottom-width", "2px");
  await expect(description).toHaveCSS("text-align", "center");
  for (const box of [imageBox, descriptionBox]) {
    expect(Math.abs(box.x + box.width / 2 - viewportWidth / 2)).toBeLessThanOrEqual(1);
  }
}

for (const viewport of viewports) {
  test(`frames the skeleton at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });

    let releaseResponse;
    const responseReady = new Promise((resolve) => { releaseResponse = resolve; });
    await page.route("**/api/similar?*", async (route) => {
      await responseReady;
      await route.fulfill({ json: result });
    });

    try {
      await page.goto("/search");
      const input = page.getByRole("textbox", { name: "Search for an artist" });
      await input.fill("Radiohead");
      await input.press("Enter");

      const skeleton = page.getByTestId("finder-result-loading");
      const panel = page.getByTestId("searched-artist-loading");
      const description = page.getByTestId("artist-description-loading");
      const cards = page.getByTestId("finder-result-artists-loading").locator(":scope > div");

      await expect(page.getByRole("status")).toHaveText("Loading similar artists for Radiohead.");
      await expect(page.getByTestId("finder-page")).toHaveAttribute("aria-busy", "true");
      await expect(skeleton).toHaveAttribute("aria-hidden", "true");
      await expect(input).toHaveCount(0);
      await expect(description).toBeInViewport();
      await expect(description.locator("div")).toHaveCount(3);
      await expect(description.locator("div").first()).toHaveCSS("animation-name", "none");
      await expect(cards).toHaveCount(10);
      await expect(cards.first()).toHaveCSS("animation-name", "none");

      const nav = await page.getByTestId("navbar").boundingBox();
      const panelBox = await panel.boundingBox();
      const descriptionBox = await description.boundingBox();
      const firstCard = await cards.first().boundingBox();
      expect(Math.abs(panelBox.y - (nav.y + nav.height))).toBeLessThanOrEqual(4);
      expect(descriptionBox.height).toBeGreaterThan(0);
      expect(descriptionBox.x + descriptionBox.width).toBeLessThanOrEqual(viewport.width);
      expect(firstCard.x + firstCard.width).toBeLessThanOrEqual(viewport.width);
      expect(await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth
      )).toBeLessThanOrEqual(1);

      if (viewport.width <= 768) {
        await expectCenteredMobilePanel(panel, description, viewport.width);
        const placeholders = skeleton.locator('[class*="skeleton"]');
        await expect(placeholders).toHaveCount(25);
        for (const placeholder of await placeholders.all()) {
          await expect(placeholder).toHaveCSS("border-top-width", "0px");
          await expect(placeholder).toHaveCSS("box-shadow", /(?:1px inset|inset .*1px)/);
        }
      }

      await cards.last().scrollIntoViewIfNeeded();
      await expect(cards.last()).toBeInViewport();
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await page.evaluate(() => window.scrollTo(0, 0));

      releaseResponse();
      await expect(page.getByRole("heading", { name: "Radiohead" })).toBeVisible();
      await expect(skeleton).toHaveCount(0);
      await expect(page.getByRole("status")).toBeEmpty();
      await expect(page.getByTestId("finder-page")).toHaveAttribute("aria-busy", "false");

      if (viewport.width <= 768) {
        await expectCenteredMobilePanel(
          page.getByTestId("searched-artist"),
          page.getByText(result.artist.description),
          viewport.width,
        );
      }

      if (viewport.width === 1920) {
        const loadedCard = await page.getByTestId("artistCard").first().boundingBox();
        for (const property of ["x", "y", "width", "height"]) {
          expect(Math.abs(firstCard[property] - loadedCard[property])).toBeLessThanOrEqual(2);
        }
      }
    } finally {
      releaseResponse();
    }
  });
}
