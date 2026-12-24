/** Existing broker route; synthetic answers and intercepted remote services only. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { chromium } from '@playwright/test';

const server = await createServer({ configFile: false, plugins: [react()], resolve: { alias: { '@': path.resolve('src') } }, optimizeDeps: { entries: [] }, server: { host: '127.0.0.1', port: 8080, strictPort: true } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
let checks = 0;
const check = (condition, label) => { assert.ok(condition, label); checks++; };
const answers = ['Courtier Exemple, Agence Exemple', 'résidentiel', 'Ville Exemple', 'les deux', 'Condo', '12 ans', 'environ 20', 'Oui', 'Chaque année', 'Accompagner mes clients', 'J12345', 'courtier@example.test, lundi au vendredi'];
try {
  for (const width of [360, 390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce', locale: 'fr-CA' });
    let writes = 0;
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.hostname === '127.0.0.1') return route.continue();
      if (url.pathname.includes('/rest/v1/') && request.method() !== 'GET') writes++;
      if (url.searchParams.get('route') === 'broker-intake-prompt') {
        const body = request.postDataJSON();
        check(Object.keys(body).every(key => ['field', 'lang', 'intro'].includes(key)), 'voice ticket request excludes personal answers');
        return route.fulfill({ json: { reply: 'Question synthétique de contrôle.', audioTicket: { payload: 'synthetic', signature: 'synthetic' } } });
      }
      // Do not call a real voice provider, analytics service, authentication service or database.
      if (url.pathname.includes('/functions/')) return route.fulfill({ status: 503, json: { error: 'synthetic_offline' } });
      return route.fulfill({ json: [] });
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:8080/courtiers/onboarding', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Votre fiche de courtier avec Clara' }).waitFor({ timeout: 90000 });
    check(page.url().includes('/courtiers/onboarding'), `${width}: guest reaches the broker intake`);
    check(await page.locator('#broker-answer').isVisible(), `${width}: first question visible`);
    check(await page.getByRole('button', { name: 'Activer le micro avec mon accord', exact: true }).isVisible(), `${width}: microphone remains an explicit choice`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: no initial horizontal overflow`);
    for (const answer of answers) {
      await page.locator('#broker-answer').fill(answer);
      await page.getByRole('button', { name: 'Continuer', exact: true }).click();
    }
    await page.getByRole('heading', { name: 'Courtier Exemple', exact: true }).waitFor();
    const save = page.getByRole('button', { name: 'Me connecter pour enregistrer ma fiche', exact: true });
    check(await save.isEnabled(), `${width}: guest can proceed to authentication`);
    check(await page.getByLabel('Code promotionnel').inputValue() === 'AGENT01', `${width}: promotion is preserved`);
    check(await page.getByText('Déclaré, vérification en attente', { exact: false }).isVisible(), `${width}: licence is not shown as verified`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: no review overflow`);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Courtier Exemple', exact: true }).waitFor();
    check(await save.isEnabled(), `${width}: same-tab reload restores the completed answers`);
    if (width < 500) {
      await page.setViewportSize({ width, height: 480 });
      await page.getByLabel('Code promotionnel').fill('AGENT01');
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: keyboard-height viewport retains controls`);
      await save.scrollIntoViewIfNeeded();
      const box = await save.boundingBox();
      check(box && box.x >= 0 && box.x + box.width <= width + 1 && box.height >= 44, `${width}: save touch target fits`);
      await page.setViewportSize({ width, height: 850 });
    }
    if (process.env.BROKER_QA_SCREENSHOT && width === 390) await page.screenshot({ path: process.env.BROKER_QA_SCREENSHOT, fullPage: true });
    await save.click();
    await page.getByRole('dialog').first().waitFor();
    check(writes === 0, `${width}: guest review performs no database mutation`);
    check(errors.length === 0, `${width}: no runtime errors: ${errors.join('; ')}`);
    await context.close();
  }
  console.log(`PASS ${checks} broker real-DOM checks`);
} finally {
  await browser.close();
  await server.close();
}
