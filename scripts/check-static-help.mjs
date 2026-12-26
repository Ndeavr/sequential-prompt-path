import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync('index.html', 'utf8');
for (const mode of ['normal', 'stalled', 'disabled']) {
  const dom = new JSDOM(html, {
    url: 'https://unpro.ca/',
    runScripts: mode === 'disabled' ? undefined : 'dangerously',
    beforeParse(window) {
      window.matchMedia = () => ({ matches: true });
    },
  });
  const { document } = dom.window;
  const help = document.querySelector('#unpro-static-help');
  const visible = () => dom.window.getComputedStyle(help).display !== 'none';
  assert.ok(help?.querySelector('a[href="https://unpro.ca/confidentialite"]'));
  assert.equal(visible(), mode === 'disabled', mode);
  if (mode === 'normal') {
    document.getElementById('root').replaceChildren('Clara');
  }
  if (mode !== 'disabled') {
    await new Promise(resolve => setTimeout(resolve, 3700));
    if (mode === 'normal') assert.equal(document.getElementById('root').textContent, 'Clara');
    else assert.ok(visible());
  }
  dom.window.close();
  console.log(mode, 'OK');
}
