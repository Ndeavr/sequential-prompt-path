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
    await context.addInitScript(()=>localStorage.setItem('sb-clmaqdnphbndvmmqvpff-auth-token',JSON.stringify({access_token:'synthetic-offline-session',user:{id:'00000000-0000-4000-8000-000000000002'},expires_at:Math.floor(Date.now()/1000)+3600})));
    let releaseOrbit;const bootGate=new Promise(resolve=>{releaseOrbit=resolve;});
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && !url.pathname.startsWith('/api/')) {
        if(url.pathname.endsWith('/orbit.js'))await bootGate;
        return route.continue();
      }
      // Synthetic account reads only; no real credentials, writes, or paid services.
      const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization, apikey, content-type, prefer','access-control-allow-methods':'GET, OPTIONS'};
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
      if(url.pathname==='/rest/v1/profiles'||url.pathname==='/rest/v1/properties'){
        assert.equal(route.request().method(),'GET');assert.equal(route.request().headers()['authorization'],'Bearer synthetic-offline-session');
        return route.fulfill({headers:cors,json:url.pathname.endsWith('/profiles')?[{full_name:'Synthetic homeowner'}]:[{id:'00000000-0000-4000-8000-000000000001',address:'12 Test',city:'Laval'}]});
      }
      if (url.searchParams.get('route') === 'clara-turn') return route.fulfill({ json: {
        reply: 'Quel type de bâtiment souhaitez-vous faire peindre?', choices: [], ready: false, facts: {},
      } });
      return route.fulfill({ status: 503, json: {} });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/reno-bulles/', { waitUntil:'commit' });
    try {
      await page.locator('#renoEntryGate').waitFor({state:'visible'});
      assert.equal(await page.locator('#claraPanel').isVisible(),false, 'Legacy panel is never painted before orbit initializes');
    } finally {releaseOrbit();}
    await page.waitForFunction(() => Boolean(document.querySelector('.glass-ribbons'))&&document.getElementById('renoEntryGate').hidden);
    // Measure hit targets only once the first-visit cover has actually left the DOM.
    await page.waitForLoadState("load");
    await page.locator("#unpro-intro").waitFor({ state: "detached", timeout: 7500 });
    await page.evaluate(() => {
      window.cancelClaraIntro?.(); window.stopClaraSpeech?.(); window.claraGlass?.stop(); spoken = false;
      get('bubblePage').classList.remove('is-home'); get('orbitCandidates').replaceChildren();
    });
    const cases = [
      ['Bonjour, moi c’est Clara. Parlez-moi de votre projet, je vais vous aider à trouver le bon pro.', ['Isoler', 'Inspection de toiture', 'Faire peindre']],
      ['Quel type de bâtiment souhaitez-vous faire peindre?', ['Maison', 'Condo', 'Appartement']],
      ['Quelle superficie souhaitez-vous faire peindre?', ['Moins de 500 pi²', 'Entre 500 et 1000 pi²', 'Plus de 1000 pi²']],
      ['Quel type d’intervention vous faut-il?', ['Inspection', 'Réparation', 'Remplacement', 'Je ne sais pas']],
      // Restored/open questions have no choice bubbles, but need the same reading area.
      ['Quel type de bâtiment souhaitez-vous faire peindre?', []],
    ];
    for (const [question, choices] of cases) {
      await page.evaluate(({ question, choices }) => {
        // Exercise the real dialogue renderer; asynchronous feed refreshes must
        // not replace a DOM-only test question with the startup greeting.
        dialogue = { ...dialogue, reply: question, choices: choices.map(label => ({ label, value: label })), ready: false };
        get('transcript').hidden = true;
        paintDialogue();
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
          choicesSeparate: [...document.querySelectorAll('#answers button')].every(node => {
            const choice = node.getBoundingClientRect();
            const orb = stage.getBoundingClientRect();
            return choice.top >= orb.bottom - 2;
          }),
          overflow: document.documentElement.scrollWidth > innerWidth,
          textTop: q.top,
          viewport: { width: innerWidth, height: innerHeight },
          stage: { width: stage.getBoundingClientRect().width, height: stage.getBoundingClientRect().height },
          readingArea: { top: b.top, bottom: b.bottom, height: b.height, scrollHeight: box.scrollHeight, scrollTop: box.scrollTop },
          question: { text: question.textContent, top: q.top, bottom: q.bottom, height: q.height, width: q.width, transform: getComputedStyle(question).transform },
        };
      });
      assert.equal(geometry.question.text, question, `${width}: fixture question remains active`);
      assert.equal(geometry.decorationAbsolute, true, `${width}: decorative layers must stay out of flex flow`);
      assert.ok(geometry.boxHeight >= geometry.lineHeight * 2, `${width}: reading area must not collapse`);
      assert.equal(geometry.questionVisible, true, `${width}: the complete current question is visible; ${JSON.stringify(geometry)}`);
      assert.equal(geometry.micExposed, true, `${width}: choice bubbles must not cover the microphone`);
      assert.equal(geometry.choicesSeparate, true, `${width}: choices never enter Clara's reading circle`);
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
    // The rendered, server-confirmed result is dominant; a synthetic public
    // image avoids any outbound request. The real booking route is intercepted.
    const bookingPath = '/book/synthetic-winner?source=reno-bulles&property=00000000-0000-4000-8000-000000000001';
    await page.route('**/book/synthetic-winner?*', route => route.fulfill({ contentType: 'text/html', body: '<p>Booking handoff test</p>' }));
    await page.evaluate(() => {
      window.bubbleView = 'search';
      window.loadRenoMatchLogo = async () => '/reno-bulles/reno-icon.svg';
      home = { propertyId: '00000000-0000-4000-8000-000000000001', city: 'Laval', confirmedLocation: true };
      dialogue = { ...dialogue, ready: true, choices: [], reply: 'Je vous recommande Entreprise synthétique.' };
      window.renoRecommendation = { status: 'matched', match: { id: 'synthetic-winner-id', name: 'Entreprise synthétique', slug: 'synthetic-winner', score: 91 } };
      paintDialogue();
    });
    const winner = page.locator('.recommended-pro');
    await winner.locator('img.satellite-logo').waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
      const winner = document.querySelector('.recommended-pro')?.getBoundingClientRect();
      const clara = document.querySelector('.crystal-stage')?.getBoundingClientRect();
      return winner && clara && winner.width > clara.width * 1.8 && winner.bottom <= clara.top + 2;
    });
    assert.equal(await winner.locator('.recommendation-next').textContent(), '→');
    assert.match(await page.locator('#orbitResult').innerText(), /Je vous recommande/);
    assert.doesNotMatch(await winner.innerText(), /Fiche UNPRO/);
    await winner.click();
    await page.waitForURL(origin + bookingPath);
    assert.deepEqual(errors, [], `${width}: no runtime errors`);
    await context.close();
    console.log(`PASS ${width}×${height}: question, transcript, microphone hit area, anchored text, no overflow.`);
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}

