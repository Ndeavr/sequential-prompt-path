/** Real browser layout regression. Static runtime; all data/audio requests mocked. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const publicRoot = path.resolve('public');
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://local').pathname;
    const file = path.resolve(publicRoot, '.' + pathname, pathname.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(publicRoot + path.sep)) throw new Error('Invalid local path');
    const content = await readFile(file);
    response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript'
      : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html'
        : file.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream');
    response.end(content);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true,
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [480, 800], [753, 900]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true,
      isMobile: width < 600, serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && !url.pathname.startsWith('/api/')) return route.continue();
      // No credentials, microphone, real profiles, writes, or paid audio services.
      if (url.searchParams.get('route') === 'clara-turn') return route.fulfill({ json: {
        reply: 'Quel type de bâtiment souhaitez-vous faire peindre?', choices: [], ready: false, facts: {},
      } });
      return route.fulfill({ status: 503, json: {} });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/reno-bulles/');
    await page.waitForFunction(() => Boolean(document.querySelector('.glass-ribbons')));
    await page.evaluate(() => {
      window.cancelClaraIntro?.(); window.stopClaraSpeech?.(); window.claraGlass?.stop(); spoken = false;
      get('bubblePage').classList.remove('is-home'); get('orbitCandidates').replaceChildren();
    });
    const cases = [
      ['Quel type de bâtiment souhaitez-vous faire peindre?', ['Maison', 'Condo', 'Appartement']],
      ['Quelle superficie souhaitez-vous faire peindre?', ['Moins de 500 pi²', 'Entre 500 et 1000 pi²', 'Plus de 1000 pi²']],
      ['Quel type d’intervention vous faut-il?', ['Inspection', 'Réparation', 'Remplacement', 'Je ne sais pas']],
      // Restored/open questions have no choice bubbles, but need the same reading area.
      ['Quel type de bâtiment souhaitez-vous faire peindre?', []],
    ];
    for (const [question, choices] of cases) {
      await page.evaluate(({ question, choices }) => {
        get('question').textContent = question;
        get('transcript').hidden = true;
        get('answers').replaceChildren(...choices.map(text => {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'answer-orb'; button.textContent = text;
          return button;
        }));
      }, { question, choices });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      // Wait for the real question-arrival animation before measuring its steady reading position.
      await page.locator('#question').evaluate(node => Promise.allSettled(node.getAnimations().map(animation => animation.finished)));
      const geometry = await page.evaluate(() => {
        const stage = document.querySelector('.crystal-stage');
        const box = document.querySelector('.crystal-transcript');
        const question = document.getElementById('question');
        const voice = document.getElementById('voice');
        const b = box.getBoundingClientRect(), q = question.getBoundingClientRect(), v = voice.getBoundingClientRect();
        return {
          boxHeight: box.clientHeight, lineHeight: parseFloat(getComputedStyle(question).lineHeight),
          questionVisible: q.top >= b.top - 1 && q.bottom <= b.bottom + 1,
          decorationAbsolute: [...stage.querySelectorAll('.glass-ribbons,.glass-shine')]
            .every(node => getComputedStyle(node).position === 'absolute'),
          micExposed: voice.contains(document.elementFromPoint(v.x + v.width / 2, v.y + v.height / 2)),
          overflow: document.documentElement.scrollWidth > innerWidth,
          textTop: q.top,
          viewport: { width: innerWidth, height: innerHeight },
          stage: { width: stage.getBoundingClientRect().width, height: stage.getBoundingClientRect().height },
          readingArea: { top: b.top, bottom: b.bottom, height: b.height, scrollHeight: box.scrollHeight, scrollTop: box.scrollTop },
          question: { text: question.textContent, top: q.top, bottom: q.bottom, height: q.height, width: q.width, transform: getComputedStyle(question).transform },
        };
      });
      assert.equal(geometry.decorationAbsolute, true, `${width}: decorative layers must stay out of flex flow`);
      assert.ok(geometry.boxHeight >= geometry.lineHeight * 2, `${width}: reading area must not collapse`);
      assert.equal(geometry.questionVisible, true, `${width}: the complete current question is visible; ${JSON.stringify(geometry)}`);
      assert.equal(geometry.micExposed, true, `${width}: choice bubbles must not cover the microphone`);
      assert.equal(geometry.overflow, false, `${width}: no horizontal page overflow`);
      await page.evaluate(() => {
        const stage = document.querySelector('.crystal-stage');
        stage.style.setProperty('--voice-energy', '1'); stage.style.setProperty('--voice-scale', '1.08');
      });
      const movedTop = await page.locator('#question').evaluate(node => node.getBoundingClientRect().top);
      assert.ok(Math.abs(movedTop - geometry.textTop) < 1, `${width}: speech energy must not move the text`);
    }
    await page.evaluate(() => {
      get('question').textContent = 'Votre projet concerne-t-il l’intérieur ou l’extérieur?';
      get('transcript').textContent = 'Vous · Je souhaite faire repeindre les murs du salon et le plafond de la cuisine.';
      get('transcript').hidden = false;
    });
    const transcript = await page.evaluate(() => {
      const box = document.querySelector('.crystal-transcript'), text = get('transcript');
      box.scrollTop = box.scrollHeight;
      return {
        height: text.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(text).lineHeight),
        lastLineReachable: text.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom + 1,
      };
    });
    assert.ok(transcript.height > transcript.lineHeight * 1.5, `${width}: live transcription wraps instead of one-line clipping`);
    assert.equal(transcript.lastLineReachable, true, `${width}: full live answer remains reachable`);
    assert.deepEqual(errors, [], `${width}: no runtime errors`);
    await context.close();
    console.log(`PASS ${width}×${height}: question, transcript, microphone hit area, anchored text, no overflow.`);
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
