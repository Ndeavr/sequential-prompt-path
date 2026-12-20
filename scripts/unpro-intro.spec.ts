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

test("resets at Quebec midnight even on a device in another zone", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T04:59:50Z"));
  const intro = page.locator("#unpro-intro");
  await page.goto("/services/peinture-interieure", { waitUntil: "domcontentloaded" });
  await expect(intro).toBeVisible();
  await page.goto("/conversation", { waitUntil: "load" });
  await expect(intro).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-12-21T05:00:01Z"));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(intro).toBeVisible();
});

test("reveals the page progressively after the logo settles", async ({ page }) => {
  await page.goto("/reno-bulles/", { waitUntil: "commit" });
  const cover = page.locator("#unpro-intro");
  await expect(cover).toBeVisible();
  const duration = await cover.evaluate(async node => {
    while (!node.getAnimations().length && node.isConnected) {
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    return node.getAnimations()[0]?.effect?.getTiming().duration;
  });
  expect(Number(duration)).toBeGreaterThanOrEqual(1500);
  await expect(cover).toHaveCount(0);
});
