/** CSS cascade regression; jsdom checks computed styles, not browser geometry. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

const root = path.resolve('public/reno-bulles');
const source = new JSDOM(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
const document = source.window.document;
const css = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map(node => {
  if (node.tagName === 'STYLE') return node.textContent;
  const file = path.basename(new URL(node.getAttribute('href'), 'https://example.test').pathname);
  return fs.readFileSync(file === 'identity.css' && process.env.RENO_IDENTITY_CSS
    ? process.env.RENO_IDENTITY_CSS : path.join(root, file), 'utf8');
}).join('\n');
const dom = new JSDOM(`<!doctype html><style>${css}</style>
  <body class="orbit-experience"><main id="bubblePage"><section id="claraPanel">
  <div id="claraUniverse" class="has-choice-bubbles">${document.querySelector('.crystal-stage').outerHTML}</div>
  <button id="claraAutoplay" class="voice-session-control">Écouter Clara</button>
  </section></main></body>`, { runScripts: 'outside-only', virtualConsole: new VirtualConsole() });

try {
  const { window } = dom;
  window.matchMedia = () => ({ matches: true, addEventListener() {} });
  // The actual glass controller inserts its decoration; drawing itself is outside this check.
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
    get: (target, name) => target[name] ?? (name === 'createLinearGradient'
      ? () => ({ addColorStop() {} }) : () => {}),
  });
  const stage = window.document.querySelector('.crystal-stage');
  const label = window.document.createElement('span');
  label.className = 'clara-name';
  label.textContent = 'Clara';
  stage.prepend(label);
  window.eval(fs.readFileSync(path.join(root, 'clara-glass.js'), 'utf8'));
  for (const selector of ['.glass-ribbons', '.glass-shine']) {
    const layer = stage.querySelector(selector);
    assert.ok(layer, `The glass controller creates ${selector}`);
    const style = window.getComputedStyle(layer);
    assert.equal(style.position, 'absolute', `${selector} must not consume the reading area's flex height`);
    assert.equal(style.zIndex, '-1', `${selector} stays behind Clara's text`);
    assert.equal(style.pointerEvents, 'none', `${selector} must not intercept the microphone`);
  }
  const box = stage.querySelector('.crystal-transcript');
  const question = stage.querySelector('#question');
  const transcript = stage.querySelector('#transcript');
  question.textContent = 'Quel type de bâtiment souhaitez-vous faire peindre?';
  transcript.textContent = 'Vous · Je souhaite faire repeindre les murs du salon et le plafond de la cuisine.';
  transcript.hidden = false;
  const boxStyle = window.getComputedStyle(box);
  const questionStyle = window.getComputedStyle(question);
  const transcriptStyle = window.getComputedStyle(transcript);
  assert.equal(boxStyle.display, 'flex');
  assert.equal(boxStyle.overflowY, 'auto', 'Long text remains reachable by scrolling');
  assert.equal(questionStyle.flexShrink, '0', 'The question must not collapse inside the scroll area');
  assert.ok(Number(questionStyle.order) < Number(transcriptStyle.order), 'The current question appears before the live answer');
  assert.equal(transcriptStyle.display, 'block');
  assert.equal(transcriptStyle.overflow, 'visible', 'Do not truncate the live answer to one line');
  transcript.hidden = true;
  assert.equal(window.getComputedStyle(transcript).display, 'none', 'An absent transcript consumes no space');
  assert.equal(window.getComputedStyle(stage.querySelector('#voice')).display, 'flex');
  assert.equal(window.getComputedStyle(window.document.querySelector('#claraAutoplay')).display, 'block');
  console.log('PASS computed CSS cascade: decorative layers stay absolute, question and full transcript remain readable/scrollable, microphone and audio recovery stay visible.');
} finally {
  dom.window.close();
  source.window.close();
}
