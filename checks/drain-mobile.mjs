import { chromium } from "playwright";
import assert from "node:assert/strict";
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:8080";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || undefined,
  args: ["--disable-gpu"],
});
try {
  for (const [width, height] of [
    [360, 740],
    [390, 844],
    [412, 915],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      reducedMotion: width === 360 ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/") &&
      !r.request().url().includes("/api/") &&
      r.request().method() === "GET"
        ? r.continue()
        : r.abort(),
    );
    await page.goto(origin + "/reno-bulles/index.html#drain-francais");
    const tour = page.locator("#isrTour");
    await page.waitForFunction(
      () => !!document.querySelector("#isrTour canvas")?.onpointerdown,
    );
    assert.equal(await tour.locator("h2").innerText(), "Le drain français");
    await page.locator("#tourListen").tap();
    await page.waitForFunction(() =>
      document.querySelector("#tourListen").textContent.includes("Arrêter"),
    );
    await page.waitForFunction(
      () => document.querySelector("#isrTour").dataset.mode === "3",
    );
    await page.waitForTimeout(1300);
    const canvas = tour.locator("canvas");
    const digest = () => canvas.evaluate((c) => c.toDataURL());
    const a = await digest();
    await page.waitForTimeout(450);
    assert.equal(a !== (await digest()), width !== 360);
    await page.waitForFunction(() =>
      document.querySelector("#tourListen").textContent.includes("Écouter"),
    );
    const calc = tour.locator("#drainEstimate");
    const fields = calc.locator("input");
    for (const [i, v] of ["40", "30", "10,50"].entries())
      await fields.nth(i).fill(v);
    assert.match(await calc.locator("output").innerText(), /140 pi/);
    const query = async () =>
      new URL(await tour.locator("a").evaluate((a) => a.href)).searchParams.get(
        "q",
      );
    assert.match(await query(), /140 pi/);
    await calc.locator("select").selectOption({ index: 1 });
    assert.match(await query(), /40 pi/);
    await fields.first().fill("-1");
    assert.doesNotMatch(await query(), / pi/);
    assert.ok(await tour.evaluate((d) => d.scrollWidth <= d.clientWidth));
    await tour.locator(".modes button").nth(2).tap();
    assert.equal(await tour.getAttribute("data-mode"), "2");
    await page.locator("#tourClose").tap();
    await page.goto(origin + "/reno-bulles/index.html#maison-isr");
    await page.waitForFunction(
      () =>
        document.querySelector("#tourTitle").textContent === "Sous votre toit",
    );
    assert.equal(
      await tour.locator("a").getAttribute("href"),
      "/subventions/renoclimat#isr",
    );
    assert.deepEqual(errors, []);
    console.log(width, height, "OK");
    await page.close();
  }
} finally {
  await browser.close();
}
