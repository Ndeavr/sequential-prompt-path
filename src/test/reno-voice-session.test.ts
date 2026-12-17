// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { JSDOM } from "jsdom";

const source = readFileSync("public/reno-bulles/voice-session.js", "utf8");
const markup = readFileSync("public/reno-bulles/index.html", "utf8");
const engine = readFileSync("public/reno-bulles/clara-engine.js", "utf8");
const replyPlayback = engine.slice(engine.indexOf("async function playReply("), engine.indexOf("function resumeClaraQuestion("));
const documents: JSDOM[] = [];

function harness(savedMuted = false) {
  // Use the actual page markup so new controls and required mount points cannot
  // drift out of the test harness. Scripts and remote resources stay disabled.
  const dom = new JSDOM(markup, { pretendToBeVisual: true, url: "https://example.test/reno-bulles/" });
  if (savedMuted) dom.window.localStorage.setItem("reno-clara-muted", "true");
  documents.push(dom);
  const get = (id: string) => dom.window.document.getElementById(id)!;
  const timers = new Map<number, () => void>();
  let sequence = 0;
  const stopped = vi.fn(() => {
    context.currentLine = null;
    context.currentRecognition = null;
    context.recording = null;
    context.pendingClaraPlayback = null;
  });
  const listen = vi.fn(() => {
    context.currentRecognition = {};
    context.crystalState("listening");
  });
  const context = vm.createContext({
    window: dom.window, document: dom.window.document, MutationObserver: dom.window.MutationObserver,
    localStorage: dom.window.localStorage,
    get, spoken: false, introduced: false, turnVersion: 1, turnController: null,
    currentLine: null, currentRecognition: null, recording: null,
    transcribing: false, openingMicrophone: false, pendingClaraPlayback: null,
    stopVoiceCapture: stopped, listen,
    crystalState(state: string) {
      get("crystal").setAttribute("data-state", state);
      get("voiceLabel").textContent = state;
    },
    setTimeout(callback: () => void) { const id = ++sequence; timers.set(id, callback); return id; },
    clearTimeout(id: number) { timers.delete(id); },
    addEventListener: dom.window.addEventListener.bind(dom.window),
  });
  const voiceClick = vi.fn();
  get("voice").addEventListener("click", voiceClick);
  vm.runInContext(source, context);
  const control = get("claraVoicePause") as HTMLButtonElement;
  function runTimer() {
    const [id, callback] = timers.entries().next().value!;
    timers.delete(id); callback();
  }
  return { context, dom, get, timers, runTimer, control, voiceClick, stopped, listen };
}

async function mutations() { await Promise.resolve(); await Promise.resolve(); }
afterEach(() => { for (const document of documents.splice(0)) document.window.close(); });

describe("Réno-Bulles foreground voice session", () => {
  it("restores the muted preference and lets the header control resume the current session", () => {
    const h = harness(true);
    const mute = h.get("claraSound") as HTMLButtonElement;
    expect(mute.nextElementSibling).toBe(h.get("fullscreenToggle"));
    expect(mute.textContent).toBe("Muet");
    expect(mute.getAttribute("aria-pressed")).toBe("false");
    expect(h.control.textContent).toBe("Reprendre la conversation");
    expect((h.get("writeAnswer") as HTMLDetailsElement).open).toBe(true);
    expect(h.context.window.resumeClaraListening()).toBe(false);
    mute.click();
    expect(h.dom.window.localStorage.getItem("reno-clara-muted")).toBe("false");
    expect(mute.textContent).toBe("Son");
    expect(mute.getAttribute("aria-pressed")).toBe("true");
    expect(h.voiceClick).toHaveBeenCalledTimes(1);
    mute.click();
    expect(h.dom.window.localStorage.getItem("reno-clara-muted")).toBe("true");
    expect(mute.textContent).toBe("Muet");
    expect(h.stopped).toHaveBeenCalledTimes(1);
  });

  it("starts on the first control click, including restored history that never played audio", () => {
    const h = harness();
    h.context.spoken = true;
    h.context.introduced = true;
    h.context.window.refreshClaraVoiceControl();
    expect(h.control.textContent).toBe("Démarrer Clara");
    expect(h.control.getAttribute("data-state")).toBe("idle");
    h.control.click();
    expect(h.voiceClick).toHaveBeenCalledTimes(1);
    expect(h.context.window.claraVoicePaused).toBe(false);
    expect(h.stopped).not.toHaveBeenCalled();
  });

  it("offers pause only during real runtime activity and resumes through the existing voice button", async () => {
    const h = harness();
    h.context.currentLine = {};
    h.context.crystalState("speaking");
    await mutations();
    expect(h.control.textContent).toBe("Mettre en pause");
    h.control.click();
    expect(h.stopped).toHaveBeenCalledTimes(1);
    expect(h.context.window.claraVoiceEpoch).toBe(1);
    expect(h.control.textContent).toBe("Reprendre la conversation");
    expect(h.voiceClick).not.toHaveBeenCalled();
    h.control.click();
    expect(h.voiceClick).toHaveBeenCalledTimes(1);
    expect(h.context.window.claraVoicePaused).toBe(false);
  });

  it("resumes the coming spoken reply while the voice button is disabled by an unfinished turn", async () => {
    const h = harness();
    const turn = {};
    h.context.turnController = turn;
    h.context.spoken = true;
    const voice = h.get("voice") as HTMLButtonElement;
    voice.disabled = true;
    await mutations();
    h.control.click();
    expect(h.context.spoken).toBe(false);
    expect(h.control.textContent).toBe("Reprendre la conversation");
    h.control.click();
    expect(h.context.spoken).toBe(true);
    expect(h.context.window.claraVoicePaused).toBe(false);
    expect(h.context.turnController).toBe(turn);
    expect(h.voiceClick).not.toHaveBeenCalled();
    expect(h.listen).not.toHaveBeenCalled();
    expect(h.timers.size).toBe(0);

    // Exercise the real reply gate after the existing text turn completes.
    // Media is synthetic; listening must still wait until playback finishes.
    let ended!: () => void;
    const audio = new Promise<void>(resolve => { ended = resolve; });
    const requestAudio = vi.fn(async () => ({ size: 32 }));
    const playAudio = vi.fn(() => audio);
    Object.assign(h.context, {
      AbortController, maudeRequest: null, maudeAudio: null,
      requestClaraAudio: requestAudio, playClaraAudio: playAudio,
      stopClaraSpeech() { h.context.currentLine = null; },
      dialogue: { reply: "Quelle pièce souhaitez-vous peindre?", choices: [{ label: "Salon" }] },
    });
    h.context.turnController = null;
    voice.disabled = false;
    vm.runInContext(replyPlayback, h.context);
    const playing = vm.runInContext("playReply({payload:'synthetic',signature:'synthetic'})", h.context);
    await mutations();
    expect(requestAudio).toHaveBeenCalledTimes(1);
    expect(playAudio).toHaveBeenCalledTimes(1);
    expect(h.listen).not.toHaveBeenCalled();
    ended();
    await playing;
    expect(h.listen).toHaveBeenCalledTimes(1);
  });

  it("keeps blocked downloaded audio actionable and never opens a silent microphone behind it", async () => {
    const h = harness();
    h.context.spoken = true;
    const pending = { retry: vi.fn() };
    h.context.pendingClaraPlayback = pending;
    h.get("voiceLabel").textContent = "Écouter Clara";
    await mutations();
    expect(h.control.textContent).toBe("Écouter Clara");
    expect(h.context.window.resumeClaraListening()).toBe(false);
    expect(h.timers.size).toBe(0);
    h.control.click();
    expect(h.voiceClick).toHaveBeenCalledTimes(1);
    expect(h.context.pendingClaraPlayback).toBe(pending);
    expect(h.listen).not.toHaveBeenCalled();
    expect(h.stopped).not.toHaveBeenCalled();
  });

  it("rechecks autoplay ownership when a previously scheduled microphone retry fires", () => {
    const h = harness();
    h.context.spoken = true;
    expect(h.context.window.resumeClaraListening()).toBe(true);
    h.context.pendingClaraPlayback = {};
    h.runTimer();
    expect(h.listen).not.toHaveBeenCalled();
    expect(h.control.textContent).toBe("Écouter Clara");
    expect(h.context.window.resumeClaraListening()).toBe(false);
    expect(h.timers.size).toBe(0);
  });

  it("does not let an old canceled callback clear or run a newer listening retry", () => {
    const h = harness();
    h.context.spoken = true;
    h.context.window.resumeClaraListening();
    const stale = [...h.timers.values()][0];
    h.context.window.setClaraVoicePaused(true);
    h.context.window.setClaraVoicePaused(false);
    h.context.spoken = true;
    h.context.window.resumeClaraListening();
    stale();
    expect(h.listen).not.toHaveBeenCalled();
    expect(h.timers.size).toBe(1);
    h.runTimer();
    expect(h.listen).toHaveBeenCalledTimes(1);
    expect(h.control.textContent).toBe("Mettre en pause");
  });

  it("drops stale-turn retries and returns to a start action when no owner remains", () => {
    const h = harness();
    h.context.spoken = true;
    h.context.window.resumeClaraListening();
    h.context.turnVersion++;
    h.runTimer();
    expect(h.listen).not.toHaveBeenCalled();
    expect(h.control.textContent).toBe("Démarrer Clara");
  });

  it("reflects microphone completion and permission work through actual DOM state changes", async () => {
    const h = harness();
    h.context.currentRecognition = {};
    h.context.crystalState("listening");
    await mutations();
    expect(h.control.textContent).toBe("Mettre en pause");
    h.context.currentRecognition = null;
    h.context.crystalState("idle");
    await mutations();
    expect(h.control.textContent).toBe("Démarrer Clara");
    h.context.openingMicrophone = true;
    h.get("voiceLabel").textContent = "Ouverture du micro…";
    await mutations();
    expect(h.control.textContent).toBe("Mettre en pause");
    h.context.openingMicrophone = false;
    h.get("voiceLabel").textContent = "Autorisez le micro pour continuer.";
    await mutations();
    expect(h.control.textContent).toBe("Démarrer Clara");
  });

  it("keeps written mode and a hidden page paused even if a retry callback was already retained", () => {
    const h = harness();
    h.context.spoken = true;
    h.context.window.resumeClaraListening();
    const stale = [...h.timers.values()][0];
    (h.get("useTextInstead") as HTMLButtonElement).click();
    stale();
    expect(h.context.window.claraVoicePaused).toBe(true);
    expect(h.listen).not.toHaveBeenCalled();
    expect(h.timers.size).toBe(0);
    h.context.window.setClaraVoicePaused(false);
    h.context.spoken = true;
    h.context.window.resumeClaraListening();
    Object.defineProperty(h.dom.window.document, "hidden", { configurable: true, value: true });
    h.dom.window.document.dispatchEvent(new h.dom.window.Event("visibilitychange"));
    expect(h.context.window.claraVoicePaused).toBe(true);
    expect(h.context.window.resumeClaraListening()).toBe(false);
    expect(h.control.textContent).toBe("Reprendre la conversation");
    expect(h.voiceClick).not.toHaveBeenCalled();
  });
});
