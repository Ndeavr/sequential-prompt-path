// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const app = readFileSync('public/reno-bulles/reno-app.js', 'utf8');
const engine = readFileSync('public/reno-bulles/clara-engine.js', 'utf8');
const address = readFileSync('public/reno-bulles/address-gate.js', 'utf8');
const ticketCode = engine.slice(engine.indexOf('function currentReplyAudioTicket('), engine.indexOf('function saveDialogue('));
const resumeCode = engine.slice(engine.indexOf('function resumeClaraQuestion('), engine.indexOf('async function runClaraTurn('));
const introCode = address.slice(address.indexOf('async function autoIntro('), address.indexOf('// A microphone gesture'));
const audioCode = app.slice(app.indexOf('function fixedClaraSpeechKey('), app.indexOf('// Keep a blocked response'));
const question = 'Dans quelle ville se trouve votre projet?';

function harness(reply = question, ticket: unknown = null) {
  const saved = new Map<string, string>();
  if (ticket) saved.set('clara-reply-audio-v1', JSON.stringify(ticket));
  const dialogue = {
    history: [{ role: 'user', content: 'Des travaux de peinture intérieure.' }],
    facts: { service: 'Peinture intérieure' }, reply,
    choices: [{ label: 'Ville de test', value: 'Ville de test' }], ready: false,
  };
  const c = {
    dialogue, lastAudioTicket: null,
    window: { claraVoicePaused: false, bubbleView: 'home' }, document: { hidden: false },
    intro: { started: false, cancelled: false }, introduced: false, spoken: false,
    currentLine: null, currentRecognition: null, recording: null,
    MAUDE_LINES: { intro: 'Bonjour, moi c’est Clara.', '0': question },
    sessionStorage: { getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) },
    setBubbleView: vi.fn((view: string) => { c.window.bubbleView = view; }),
    retryClaraSpeech: vi.fn(() => false), speakClara: vi.fn(), playReply: vi.fn(),
    introduce: vi.fn(), listen: vi.fn(), paintDialogue: vi.fn(),
    fetch: vi.fn(), setTimeout, clearTimeout, Date,
  };
  const context = vm.createContext(c);
  vm.runInContext(audioCode + ticketCode + resumeCode + introCode, context);
  return { c, context, saved };
}

const ticket = (text: string, expires = Date.now() + 60000) => ({
  payload: JSON.stringify({ text, expires }), signature: 'synthetic-not-a-valid-provider-ticket',
});

afterEach(() => vi.useRealTimers());

describe('Réno-Bulles voice startup and remembered conversations', () => {
  it('restores the conversation screen and speaks before opening the microphone', async () => {
    const { c, context } = harness();
    const before = structuredClone(c.dialogue);
    await vm.runInContext('autoIntro()', context);
    expect(c.window.bubbleView).toBe('search');
    expect(c.speakClara).toHaveBeenCalledWith(question, c.listen);
    expect(c.listen).not.toHaveBeenCalled();
    expect(c.introduced).toBe(false); // only real playback may establish this
    expect(c.dialogue).toEqual(before);
  });

  it('replays only the current unexpired server-issued ticket without creating a new turn', async () => {
    const reply = 'Quelle pièce souhaitez-vous rénover?';
    const current = ticket(reply);
    const { c, context } = harness(reply, current);
    const before = structuredClone(c.dialogue);
    await vm.runInContext('autoIntro()', context);
    expect(c.playReply).toHaveBeenCalledWith(current);
    expect(c.introduce).not.toHaveBeenCalled();
    expect(c.dialogue).toEqual(before);
    expect(c.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['expired', ticket(question, Date.now() - 1000)],
    ['different question', ticket('Une autre question?')],
    ['malformed', { payload: '{', signature: 'invalid' }],
  ])('does not replay a %s ticket', async (_name, invalid) => {
    const { c, context } = harness(question, invalid);
    await vm.runInContext('resumeClaraQuestion()', context);
    expect(c.playReply).not.toHaveBeenCalled();
    expect(c.speakClara).toHaveBeenCalledWith(question, c.listen);
  });

  it('welcomes an older conversation without resetting its question, choices or facts', async () => {
    const { c, context } = harness('Quel est votre besoin pour ce projet?');
    const before = structuredClone(c.dialogue);
    await vm.runInContext('autoIntro()', context);
    expect(c.introduce).toHaveBeenCalledWith(true);
    expect(c.dialogue).toEqual(before);
    expect(c.listen).not.toHaveBeenCalled();
  });

  it('does not schedule a second startup or interrupt an explicitly paused session', async () => {
    const { c, context } = harness();
    c.window.claraVoicePaused = true;
    await vm.runInContext('autoIntro()', context);
    expect(c.speakClara).not.toHaveBeenCalled();
    c.window.claraVoicePaused = false;
    await vm.runInContext('autoIntro(); autoIntro()', context);
    expect(c.speakClara).toHaveBeenCalledTimes(1);
  });

  it('retries an already downloaded response without asking for another ticket or audio', () => {
    const { c, context } = harness();
    c.retryClaraSpeech.mockReturnValue(true);
    vm.runInContext('resumeClaraQuestion()', context);
    expect(c.playReply).not.toHaveBeenCalled();
    expect(c.speakClara).not.toHaveBeenCalled();
    expect(c.introduce).not.toHaveBeenCalled();
  });
});

describe('bounded Maude audio requests', () => {
  it('accepts actual audio and an older gateway that omits the voice header', async () => {
    const { c, context } = harness();
    c.fetch.mockResolvedValue(new Response(new Uint8Array([73, 68, 51]), { headers: { 'Content-Type': 'audio/mpeg' } }));
    Object.assign(c, { controller: new AbortController() });
    const blob = await vm.runInContext("requestClaraAudio('/audio', {key:'intro'}, controller)", context);
    expect(blob.size).toBe(3);
    expect(c.fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ 'Content-Type': 'audio/mpeg', 'X-Clara-Voice': 'wrong-voice' }, 'ID3', 'wrong_voice'],
    [{ 'Content-Type': 'application/json' }, '{}', 'invalid_audio'],
    [{ 'Content-Type': 'audio/mpeg' }, '', 'empty_audio'],
  ])('refuses invalid audio instead of showing a speaking state', async (headers, body, error) => {
    const { c, context } = harness();
    c.fetch.mockResolvedValue(new Response(body, { headers }));
    Object.assign(c, { controller: new AbortController() });
    await expect(vm.runInContext("requestClaraAudio('/audio', {}, controller)", context)).rejects.toThrow(error);
  });

  it('aborts a stalled request after 30 seconds without an automatic retry', async () => {
    vi.useFakeTimers();
    const { c, context } = harness();
    c.setTimeout = setTimeout; c.clearTimeout = clearTimeout;
    c.fetch.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    const controller = new AbortController();
    Object.assign(c, { controller });
    const promise = vm.runInContext("requestClaraAudio('/audio', {}, controller)", context);
    const assertion = expect(promise).rejects.toThrow('audio_timeout');
    await vi.advanceTimersByTimeAsync(30000);
    await assertion;
    expect(controller.signal.aborted).toBe(true);
    expect(c.fetch).toHaveBeenCalledTimes(1);
  });
});
