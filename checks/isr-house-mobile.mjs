import { chromium } from "playwright";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:8080";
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
    page.setDefaultTimeout(9000);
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
    await page.goto(
      origin + "/reno-bulles/index.html#pro/isolation-solution-royal",
    );
    await page.locator("#isrPreview").tap();
    const tour = page.locator("#isrTour");
    await page.waitForFunction(
      () => document.querySelector("#isrTour canvas")?.onpointerdown != null,
    );
    const listen = page.locator("#tourListen");
    if (await listen.textContent().then((t) => t.includes("Écouter")))
      await listen.tap();
    await page.waitForFunction(() =>
      document.querySelector("#tourListen").textContent.includes("Arrêter"),
    );
    if (width === 390) {
      await page.waitForFunction(
        () => document.querySelector("#isrTour").dataset.mode === "3",
        null,
        { timeout: 25000 },
      );
    }
    await listen.tap();
    await page.waitForFunction(()=>document.querySelector("#tourListen").textContent.includes("Écouter"));
    await tour.locator(".modes button").first().tap();
    await page.waitForTimeout(1050);
    assert.ok(await tour.evaluate((el) => el.scrollWidth <= el.clientWidth));
    const canvas = tour.locator("canvas");
    const digest = () => canvas.evaluate((el) => el.toDataURL());
    const before = await digest();
    const { x, y } = await canvas.boundingBox();
    const session = await page.context().newCDPSession(page);
    for (const [type, dx] of [
      ["touchStart", 80],
      ["touchMove", 150],
      ["touchEnd", 0],
    ]) {
      await session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: dx ? [{ x: x + dx, y: y + 80 }] : [],
      });
    }
    await page.waitForFunction(
      (start) =>
        document.querySelector("#isrTour canvas").toDataURL() !== start,
      before,
    );
    await page.waitForTimeout(1000);
    const frames = new Set([await digest()]);
    for (let i = 1; i <= 3; i++) {
      await page.locator("#tourNext").tap();
      await page.waitForTimeout(920);
      assert.equal(await tour.getAttribute("data-mode"), String(i));
      frames.add(await digest());
      if (i === 2) {
        const first = await digest();
        await page.waitForTimeout(450);
        assert.equal(first !== (await digest()), width !== 360);
      }
    }
    assert.equal(frames.size, 4);
    await page.locator("#tourClose").tap();
    assert.equal(await tour.isVisible(), false);
    await page.locator("#isrPreview").tap();
    await tour.locator("a").tap();
    await page.locator("#isr").waitFor({ timeout: 30000 });
    await page.locator("#attic-area").fill("1200");
    await page.locator("#attic-current-r").fill("20");
    assert.equal(await page.locator("#attic-target-r").inputValue(), "60");
    assert.match(
      await page.locator("#attic-calculator").innerText(),
      /R-20 \+ R-40 = R-60/,
    );
    assert.deepEqual(errors, []);
    console.log(width, height, "OK");
    await page.close();
  }
} finally {
  await browser.close();
}
