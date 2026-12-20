import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });

test("reveals the existing page and remembers the visit across entry points", async ({ page }) => {
  await page.goto("/?utm_source=intro-test", { waitUntil: "domcontentloaded" });
  const intro = page.locator("#unpro-intro");
  await expect(intro).toBeVisible();
  await expect(intro).toHaveCount(0);
  await expect(page).toHaveURL(/utm_source=intro-test/);
  await expect(page.locator("#root")).toBeVisible();
  await page.goto("/reno-bulles/");
  await expect(intro).toHaveCount(0);
});

test("reduced motion skips the intro", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/reno-bulles/");
  await expect(page.locator("#unpro-intro")).toHaveCount(0);
});
