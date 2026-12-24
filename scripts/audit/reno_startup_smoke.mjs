/** Real static-runtime regression; every remote request and audio/mic device is mocked. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const { chromium, expect } = await import(process.env.PLAYWRIGHT_MODULE || '@playwright/test');
const publicRoot = path.resolve('public');
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://local').pathname;
    // The real app serves /login via its SPA. This static-only fixture must serve
    // an offline navigation target so we can verify the actual login URL.
    if (pathname === '/login') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><html lang="fr"><title>UNPRO login fixture</title><main id="login-fixture">Connexion UNPRO</main></html>');
      return;
    }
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

const savedDialogue = {
  history: [
    { role: 'user', content: 'Je souhaite repeindre une pièce.' },
    { role: 'assistant', content: 'Quelle pièce souhaitez-vous peindre?' },
  ],
  facts: { service: 'Peinture',city:'Laval',confirmedLocation:true },
  reply: 'Quelle pièce souhaitez-vous peindre?',
  choices: ['Salon', 'Cuisine', 'Chambre'].map(label => ({ label, value: label })),
  ready: false,
};
// One PCM silence sample. The simulated Audio never sends it to a device.
const silence = Buffer.alloc(46);
silence.write('RIFF'); silence.writeUInt32LE(38, 4); silence.write('WAVEfmt ', 8);
silence.writeUInt32LE(16, 16); silence.writeUInt16LE(1, 20); silence.writeUInt16LE(1, 22);
silence.writeUInt32LE(8000, 24); silence.writeUInt32LE(16000, 28);
silence.writeUInt16LE(2, 32); silence.writeUInt16LE(16, 34);
silence.write('data', 36); silence.writeUInt32LE(2, 40);

function installSyntheticDevices({ saved, ticket, blockFirst, decodeErrorFirst, anonymous }) {
  localStorage.clear(); sessionStorage.clear();
  if(!anonymous)localStorage.setItem('sb-clmaqdnphbndvmmqvpff-auth-token',JSON.stringify({access_token:'synthetic-offline-session',user:{id:'00000000-0000-4000-8000-000000000002'},expires_at:Math.floor(Date.now()/1000)+3600}));
  localStorage.setItem('unpro-choice-sound', 'off');
  if (saved) sessionStorage.setItem('clara-dialogue-v1', JSON.stringify(saved));
  if (saved && ticket) sessionStorage.setItem('clara-reply-audio-v1', JSON.stringify({
    payload: JSON.stringify({ text: saved.reply, expires: Date.now() + (ticket === 'expired' ? -60000 : 300000) }),
    signature: 'synthetic-offline-ticket',
  }));
  const qa = window.__renoStartupQA = {
    plays: [], blobs: [], revoked: [], microphoneRequests: 0, recognitions: 0, stoppedTracks: 0,
  };
  const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = blob => {
    const url = create(blob);
    qa.blobs.push({ url, size: blob.size, type: blob.type });
    return url;
  };
  URL.revokeObjectURL = url => { qa.revoked.push(url); revoke(url); };
  let nextAudio = 0, activeAudio = null;
  window.Audio = class SyntheticAudio extends EventTarget {
    constructor(src = '') { super(); this.src = src; this.paused = true; this.id = ++nextAudio; }
    play() {
      // address-gate's silent user-gesture priming stays in memory too.
      if (!this.src.startsWith('blob:')) return Promise.resolve();
      qa.plays.push({ id: this.id, src: this.src });
      if (blockFirst && qa.plays.length === 1) return Promise.reject(new DOMException('Synthetic autoplay refusal', 'NotAllowedError'));
      if (decodeErrorFirst && qa.plays.length === 1) {
        queueMicrotask(() => this.onerror?.(new Event('error')));
        return Promise.resolve();
      }
      this.paused = false; activeAudio = this;
      this.onplaying?.(); this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    }
    pause() { this.paused = true; }
  };
  qa.finishAudio = () => {
    if (!activeAudio || activeAudio.paused) throw new Error('No synthetic speech is playing');
    const audio = activeAudio; activeAudio = null; audio.paused = true;
    audio.onended?.(); audio.dispatchEvent(new Event('ended'));
  };
  // Both permission preflight and recognition are synthetic; no browser permission is granted.
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
    async getUserMedia() {
      qa.microphoneRequests++;
      const track = { readyState: 'live', stop() { this.readyState = 'ended'; qa.stoppedTracks++; } };
      return { getTracks: () => [track], getAudioTracks: () => [track] };
    },
  } });
  // Decorative audio meters have no native sound device in this fixture.
  window.AudioContext = undefined;
  window.webkitAudioContext = undefined;
  class SyntheticRecognition {
    start() { qa.recognitions++; this.onaudiostart?.(); }
    stop() { this.onend?.(); }
    abort() {}
  }
  window.SpeechRecognition = SyntheticRecognition;
  window.webkitSpeechRecognition = SyntheticRecognition;
  // If recorder fallback is introduced, it must fail locally rather than reach a device.
  window.MediaRecorder = class { constructor() { throw new Error('Unexpected recorder fallback in startup regression'); } };
}

let browser;
const results = [];
async function scenario(width, name, options, verify) {
  const context = await browser.newContext({
    viewport: { width, height: 844 }, hasTouch: true, isMobile: true,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const audioRequests = [], unexpected = [], runtimeErrors = [];
  let failedResponses = options.failAudioResponses || 0;
  const cors = {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, apikey, content-type, prefer',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin && request.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.continue();
    // Fulfil locally; none of these URLs is ever sent to the remote host.
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const apiRoute = url.searchParams.get('route') || (url.pathname.startsWith('/api/reno-bulles/') ? url.pathname.split('/').pop() : '');
    if (apiRoute === 'clara-speech' || apiRoute === 'clara-reply-audio') {
      audioRequests.push({ route: apiRoute, body: request.postDataJSON() });
      if (failedResponses-- > 0) return route.fulfill({ status: 502, headers: cors, json: { error: 'synthetic_unavailable' } });
      return route.fulfill({ headers: { ...cors, 'content-type': 'audio/wav' }, body: silence });
    }
    if (apiRoute === 'popular-work') return route.fulfill({ headers: cors, json: [] });
    if (apiRoute === 'bubble-popularity') return route.fulfill({ headers: cors, json: {} });
    if(url.pathname==='/rest/v1/profiles'||url.pathname==='/rest/v1/properties'){
      assert.equal(request.method(),'GET');assert.equal(request.headers()['authorization'],'Bearer synthetic-offline-session');
      return route.fulfill({headers:cors,json:url.pathname.endsWith('/profiles')?[{full_name:'Synthetic homeowner'}]:[{id:'00000000-0000-4000-8000-000000000001',address:'12 Test',city:'Laval'}]});
    }
    if (url.pathname === '/rest/v1/contractor_public_pages' && request.method() === 'GET') return route.fulfill({ headers: cors, json: [] });
    unexpected.push({ method: request.method(), path: url.pathname, route: apiRoute });
    return route.abort();
  });
  await context.addInitScript(installSyntheticDevices, {
    saved: options.saved ? savedDialogue : null,
    ticket: options.ticket || null,
    blockFirst: !!options.blockFirst,
    decodeErrorFirst: !!options.decodeErrorFirst,anonymous:!!options.anonymous,
  });
  const page = await context.newPage();
  page.on('pageerror', error => runtimeErrors.push(error.message));
  page.setDefaultTimeout(8000);
  try {
    // Freeze before navigation so a manual start cannot race the one-second startup timer.
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 100);
    await page.goto(origin + '/reno-bulles/');
    await page.clock.runFor(32);
    if(!options.anonymous)await expect(page.locator('#claraVoicePause')).toBeVisible();
    await verify({ page, audioRequests });
    assert.deepEqual(unexpected, [], `${name}: no unmocked API, LLM, lead, booking or remote request`);
    assert.deepEqual(runtimeErrors, [], `${name}: no browser runtime error`);
    results.push({ width, name, audioRequests: audioRequests.length });
    console.log(`PASS ${width}px: ${name}`);
  } catch (error) {
    // Only synthetic fixture state: never store browser tokens or real records.
    const state = await page.evaluate(() => ({
      question: document.querySelector('#question')?.textContent,
      choices: [...document.querySelectorAll('#answers button')].map(node => node.textContent),
      control: document.querySelector('#claraVoicePause')?.outerHTML,
      feedback: document.querySelector('#feedback')?.textContent,
      plays: window.__renoStartupQA?.plays.length,
    })).catch(() => null);
    console.error(JSON.stringify({ width, name, state, audioRequests, unexpected, runtimeErrors }));
    throw error;
  } finally {
    await context.close();
  }
}

async function assertSavedQuestion(page) {
  await expect(page.locator('#question')).toHaveText(savedDialogue.reply);
  await expect(page.locator('#answers button')).toHaveText(savedDialogue.choices.map(choice => choice.label));
  for (const button of await page.locator('#answers button').all()) await expect(button).toBeVisible();
  const geometry = await page.locator('.crystal-transcript').evaluate(box => {
    const question = box.querySelector('#question');
    const b = box.getBoundingClientRect(), q = question.getBoundingClientRect();
    return {
      height: box.clientHeight,
      visible: q.top >= b.top - 1 && q.bottom <= b.bottom + 1,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  assert.ok(geometry.height > 50, 'The reading area remains open');
  assert.equal(geometry.visible, true, 'The full saved question is readable');
  assert.equal(geometry.horizontalOverflow, false, 'No horizontal overflow');
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('clara-dialogue-v1')));
  assert.deepEqual(saved.history, savedDialogue.history, 'Startup must not invent a user turn');
  assert.deepEqual(saved.facts, savedDialogue.facts, 'Startup preserves qualification facts');
}

async function waitForSpeech(page) {
  await expect(page.locator('#crystal')).toHaveAttribute('data-state', 'speaking');
  await expect(page.locator('#claraVoicePause')).toHaveText('Mettre en pause');
  await expect(page.locator('#claraVoicePause')).toHaveAttribute('aria-pressed', 'false');
  assert.equal(await page.evaluate(() => window.__renoStartupQA.microphoneRequests), 0, 'No capture while Clara speaks');
}

async function finishIntoSyntheticListening(page) {
  await page.evaluate(() => window.__renoStartupQA.finishAudio());
  await expect(page.locator('#crystal')).toHaveAttribute('data-state', 'listening');
  assert.equal(await page.evaluate(() => window.__renoStartupQA.recognitions), 1, 'One simulated listener follows speech');
  assert.equal(await page.evaluate(() => window.__renoStartupQA.stoppedTracks), 1, 'Preflight stops its synthetic track');
}

try {
  browser = await chromium.launch({
    headless: true, executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  for (const width of [320, 390]) {
    for (const ticket of ['valid', null, 'expired']) {
      await scenario(width, `saved session resumes (${ticket || 'no'} ticket)`, { saved: true, ticket }, async ({ page, audioRequests }) => {
        await assertSavedQuestion(page);
        await page.clock.runFor(1200);
        await waitForSpeech(page);
        await assertSavedQuestion(page);
        assert.equal(audioRequests.length, 1, 'Exactly one startup audio request');
        assert.equal(audioRequests[0].route, ticket === 'valid' ? 'clara-reply-audio' : 'clara-speech');
        if (ticket === 'valid') assert.equal(JSON.parse(audioRequests[0].body.ticket.payload).text, savedDialogue.reply);
        else assert.equal(audioRequests[0].body.key, 'intro', 'Missing/expired ticket resumes without a fabricated LLM turn');
        await finishIntoSyntheticListening(page);
      });
    }
    await scenario(width, 'anonymous arrival has exactly one sign-in action and no speech', {anonymous:true}, async ({page,audioRequests})=>{
      await expect(page.locator('#renoEntryGate')).toBeVisible();
      await expect(page.locator('#renoEntryActions button')).toHaveText('Se connecter');
      await expect(page.locator('#renoEntryActions button')).toHaveCount(1);
      await expect(page.locator('#claraPanel')).toBeHidden();
      await page.clock.runFor(1500);assert.equal(audioRequests.length,0);
      await page.locator('#renoEntryActions button').click();
      await expect(page).toHaveURL(/\/login\?returnTo=%2Freno-bulles/);
      await expect(page.locator('#login-fixture')).toHaveText('Connexion UNPRO');
    });
    await scenario(width, 'authenticated arrival starts Clara automatically once', {}, async ({ page, audioRequests }) => {
      await page.clock.runFor(1200);
      await waitForSpeech(page);
      assert.equal(audioRequests.length, 1);assert.equal(audioRequests[0].body.key, 'intro');
      assert.ok(await page.locator('#answers button').count() > 0, 'Choices survive automatic startup');
      await page.clock.runFor(1500);assert.equal(audioRequests.length,1);
      await finishIntoSyntheticListening(page);
    });
    await scenario(width, 'autoplay retry reuses one downloaded reply', { saved: true, ticket: 'valid', blockFirst: true }, async ({ page, audioRequests }) => {
      await page.clock.runFor(1200);
      await expect(page.locator('#claraAutoplay')).toBeVisible();
      await expect(page.locator('#claraVoicePause')).toHaveText('Écouter Clara');
      await assertSavedQuestion(page);
      assert.equal(audioRequests.length, 1);
      assert.equal(await page.evaluate(() => window.__renoStartupQA.microphoneRequests), 0);
      await page.locator('#claraAutoplay').click();
      await waitForSpeech(page);
      await expect(page.locator('#claraAutoplay')).toHaveCount(0);
      const audio = await page.evaluate(() => ({ plays: window.__renoStartupQA.plays, blobs: window.__renoStartupQA.blobs }));
      assert.equal(audioRequests.length, 1, 'A gesture does not generate or download speech twice');
      assert.equal(audio.blobs.length, 1, 'Only one blob URL is allocated');
      assert.equal(audio.plays.length, 2, 'One refused play and one gesture retry');
      assert.deepEqual(audio.plays[0], audio.plays[1], 'The same audio element and blob are retried');
      await assertSavedQuestion(page);
      await finishIntoSyntheticListening(page);
      assert.equal(await page.evaluate(() => window.__renoStartupQA.revoked.length), 1, 'Completed blob is released');
    });
    for (const decodeErrorFirst of [false, true]) {
      await scenario(width, decodeErrorFirst ? 'audio decode failure leaves a working start control' : 'audio HTTP failure leaves a working start control', {
        decodeErrorFirst, failAudioResponses: decodeErrorFirst ? 0 : 1,
      }, async ({ page, audioRequests }) => {
        await page.clock.runFor(1200);
        await expect(page.locator('#feedback')).toContainText('indisponible');
        const control = page.locator('#claraVoicePause');
        await expect(control).toHaveText('Démarrer Clara');
        await expect(control).toHaveAttribute('data-state', 'idle');
        await expect(control).toBeEnabled();
        assert.equal(audioRequests.length, 1);
        assert.equal(await page.evaluate(() => window.__renoStartupQA.microphoneRequests), 0);
        await control.click();
        await waitForSpeech(page);
        assert.equal(audioRequests.length, 2, 'Explicit retry makes one new attempt after an unusable response');
        await finishIntoSyntheticListening(page);
      });
    }
  }
  console.log(JSON.stringify({ scenarios: results, network: 'Local files and fulfilled synthetic responses only', devices: 'Simulated Audio, getUserMedia and SpeechRecognition; no real TTS or microphone' }));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
