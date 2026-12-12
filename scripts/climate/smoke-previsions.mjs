/**
 * Production-build browser checks, with all application backends isolated.
 * Build dist and SEO snapshots first, then: node scripts/climate/smoke-previsions.mjs
 * Optional PREVISIONS_CHROMIUM_MODULE loads a locally installed Chromium provider.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const output = process.env.PREVISIONS_QA_OUTPUT || path.join(root, '.codex-private/previsions-qa');
await fs.mkdir(output, { recursive: true });
const options = { headless: true };
if (process.env.PREVISIONS_CHROMIUM_MODULE) {
  const provider = (await import(pathToFileURL(process.env.PREVISIONS_CHROMIUM_MODULE).href)).default;
  options.executablePath = await provider.executablePath(); options.args = provider.args;
} else if (process.env.PREVISIONS_CHROMIUM_PATH) {
  options.executablePath = process.env.PREVISIONS_CHROMIUM_PATH;
}
const server = await preview({ root, configFile: false, preview: { host: '127.0.0.1', port: 4175, strictPort: true } });
const browser = await chromium.launch(options);
const report = { checkedAt: new Date().toISOString(), checks: [], pageErrors: [], accessibility: [] };
const base = 'http://127.0.0.1:4175';
// Values checked directly against ECCC 7025251, local date 2025-12-25.
const fixture = {
  type: 'FeatureCollection', numberMatched: 1, numberReturned: 1, features: [{ properties: {
    CLIMATE_IDENTIFIER: '7025251', STN_ID: 51157, STATION_NAME: 'MONTREAL INTL A',
    LOCAL_DATE: '2025-12-25 00:00:00', LOCAL_YEAR: 2025, LOCAL_MONTH: 12, LOCAL_DAY: 25,
    MEAN_TEMPERATURE: -10.7, MIN_TEMPERATURE: -17.1, MAX_TEMPERATURE: -4.2,
    MEAN_TEMPERATURE_FLAG: null, MIN_TEMPERATURE_FLAG: null, MAX_TEMPERATURE_FLAG: null,
  } }],
};
let apiFailure = false;
async function makePage(viewport, extras = {}, blockPlotly = false) {
  const context = await browser.newContext({ viewport, locale: 'fr-CA', ...extras });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') {
      if (blockPlotly && url.pathname.includes('plotly-gl3d')) return route.fulfill({ status: 503, body: '' });
      return route.continue();
    }
    if (url.hostname === 'api.weather.gc.ca' && !apiFailure && url.searchParams.get('CLIMATE_IDENTIFIER') === '7025251' && url.searchParams.get('LOCAL_YEAR') === '2025' && url.searchParams.get('LOCAL_MONTH') === '12' && url.searchParams.get('LOCAL_DAY') === '25') {
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(fixture) });
    }
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"isolated browser test"}' });
  });
  const page = await context.newPage();
  page.on('pageerror', error => report.pageErrors.push(error.message));
  return page;
}
const check = label => { report.checks.push(label); console.log(`PASS ${label}`); };
async function assertFits(page) {
  const dimensions = await page.evaluate(() => ({ width: innerWidth, content: document.documentElement.scrollWidth }));
  assert.ok(dimensions.content <= dimensions.width + 1, JSON.stringify(dimensions));
}

try {
  const page = await makePage({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  await page.goto(`${base}/previsions/montreal?date=1914-07-14`);
  await page.locator('#pv-date').waitFor();
  const observations = page.locator('#observations');
  for (const text of ['23,9 °C', '16,1 °C', '31,7 °C', 'MONTREAL MCGILL']) assert.ok((await observations.innerText()).includes(text), text);
  await assertFits(page); check('390px: verified McGill date, three values, station, no overflow');

  await page.locator('.pv-chart-card').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('.pv-chart-3d canvas') && !document.querySelector('.pv-chart-loading'), { timeout: 30000 });
  await page.getByRole('button', { name: 'Explorer en 3D' }).click();
  assert.equal(await page.locator('.pv-chart-3d').evaluate(node => getComputedStyle(node).pointerEvents), 'auto');
  await page.getByRole('button', { name: 'Terminer la rotation' }).click();
  assert.equal(await page.locator('.pv-chart-3d').evaluate(node => getComputedStyle(node).pointerEvents), 'none');
  await page.locator('.pv-chart-card').screenshot({ path: path.join(output, 'mobile-chart.png') });
  check('3D canvas renders; rotation activation and scroll restoration work');

  await page.getByRole('button', { name: 'Vue 2D', exact: true }).click();
  await page.locator('.pv-chart-2d svg').waitFor();
  await page.getByRole('button', { name: 'Tableau', exact: true }).click();
  const row = page.locator('.pv-data-table tbody tr').filter({ has: page.getByRole('rowheader', { name: '2025', exact: true }) });
  assert.ok((await row.innerText()).includes('−7,7 °C'));
  assert.ok((await row.innerText()).includes('−22,0 °C'));
  assert.ok((await row.innerText()).includes('12,7 °C'));
  await assertFits(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /données|au format CSV/ }).click()]);
  const csv = await fs.readFile(await download.path(), 'utf8');
  assert.equal(csv.trim().split(/\r?\n/).length, 66);
  assert.ok(csv.includes('Moyenne_minimums_C'));
  check('2D, exact-value table, horizontal containment and 65-year CSV download');

  await page.locator('#pv-date').fill('2025-12-25');
  await page.getByRole('button', { name: 'Voir les températures', exact: true }).click();
  await observations.getByText('−10,7 °C', { exact: true }).waitFor();
  assert.ok((await observations.innerText()).includes('MONTREAL INTL A'));
  assert.ok(page.url().includes('date=2025-12-25'));
  check('Date form fetches a new observation and updates shareable URL');

  apiFailure = true;
  await page.getByRole('button', { name: 'Voir les températures', exact: true }).click();
  await observations.getByRole('alert').waitFor();
  assert.ok(!(await observations.innerText()).includes('−10,7 °C'));
  apiFailure = false;
  await page.getByRole('button', { name: 'Réessayer la même recherche' }).click();
  await observations.getByText('−10,7 °C', { exact: true }).waitFor();
  check('Network failure removes old numbers and retry recovers');

  await page.locator('#pv-date').fill('2050-07-14');
  await page.getByRole('button', { name: 'Voir les températures', exact: true }).click();
  await page.getByText(/Cette date est dans le futur/).waitFor();
  assert.ok(!(await observations.innerText()).includes('0,0 °C'));
  await page.locator('#pv-date').fill('1914-07-14');
  await page.getByRole('button', { name: 'Voir les températures', exact: true }).click();
  await page.locator('#pv-city').selectOption('quebec');
  await page.getByText(/Aucune station de notre sélection ne couvre cette date/).waitFor();
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://unpro.ca/previsions/quebec');
  const schemas = await page.locator('script[type="application/ld+json"]').allTextContents();
  assert.ok(!schemas.some(text => text.includes('https://unpro.ca/previsions/montreal#page')));
  check('Future and uncovered dates remain unavailable; SPA city canonical/schema update');

  await page.locator('#pv-city').selectOption('montreal');
  const annualValue = await page.locator('.pv-scenario-value').first().innerText();
  await page.getByRole('button', { name: /Hiver/ }).click();
  assert.notEqual(await page.locator('.pv-scenario-value').first().innerText(), annualValue);
  await page.getByLabel(/^Horizon/).selectOption('2041-2070');
  assert.ok((await page.locator('.pv-projection-context').innerText()).includes('2041–2070'));
  await page.getByRole('button', { name: 'Année entière' }).click();
  await page.getByLabel(/^Horizon/).selectOption('2031-2060');
  check('Source-based winter/annual and horizon controls change projections');
  await page.getByRole('button', { name: 'Vue 3D', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.pv-chart-3d canvas') && !document.querySelector('.pv-chart-loading'));
  await page.screenshot({ path: path.join(output, 'mobile-page.png'), fullPage: true });

  await page.addScriptTag({ path: path.join(root, 'node_modules/axe-core/axe.min.js') });
  const accessibility = await page.evaluate(async () => (await window.axe.run({ include: ['.pv-page'] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations);
  report.accessibility = accessibility.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }));

  const desktop = await makePage({ width: 1440, height: 1000 });
  await desktop.goto(`${base}/previsions/montreal`);
  await desktop.locator('#pv-date').waitFor();
  await desktop.waitForFunction(() => document.querySelector('.pv-chart-3d canvas') && !document.querySelector('.pv-chart-loading'));
  await assertFits(desktop);
  await desktop.screenshot({ path: path.join(output, 'desktop-page.png'), fullPage: true });
  check('1440px production layout and 3D canvas');

  const fallback = await makePage({ width: 390, height: 844 }, {}, true);
  await fallback.goto(`${base}/previsions`);
  await fallback.locator('.pv-chart-2d svg').waitFor();
  check('Blocked 3D engine falls back to the same data in 2D');
  await fallback.goto(`${base}/previsions/unsupported-city`);
  await fallback.getByRole('heading', { name: 'Choisissez une ville du Québec.' }).waitFor();
  assert.equal(await fallback.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
  check('Unknown cities are not invented or indexed');
  assert.deepEqual(report.pageErrors, []);
  await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ checks: report.checks.length, pageErrors: report.pageErrors.length, accessibilityViolations: report.accessibility.length, output }));
} catch (error) {
  const failedPage = browser.contexts()[0]?.pages()[0];
  if (failedPage) { await failedPage.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {}); await fs.writeFile(path.join(output, 'failure.txt'), await failedPage.locator('body').innerText().catch(() => 'Page unavailable')); }
  await fs.writeFile(path.join(output, 'report.json'), JSON.stringify({ ...report, error: error.message }, null, 2));
  throw error;
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
