import { useEffect, useRef, useState } from 'react';
import { isInCooldown, recordDeny, clearDeny } from '@/lib/permissionManager';

export type SpeechTicket = { payload: string; signature: string };
export const growthGatewayUrl = (route: string) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reno-bulles-gateway?route=${route}`;
export async function growthRequest(route: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch(growthGatewayUrl(route), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` }, body: JSON.stringify(body), signal });
  if (!response.ok) throw new Error('conversation_unavailable');
  return response;
}
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null; onend: (() => void) | null; onerror: ((event: { error: string }) => void) | null; start(): void; abort(): void };
type VoiceWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

export function useGrowthVoice(lang: 'fr' | 'en', onAnswer: (text: string) => void) {
  const [state, setState] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [enabled, setEnabled] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [notice, setNotice] = useState('');
  const runtime = useRef({ enabled: false, busy: false, alive: true, generation: 0, recognition: null as Recognition | null, audio: null as HTMLAudioElement | null, controller: null as AbortController | null, stream: null as MediaStream | null, recorder: null as MediaRecorder | null, context: null as AudioContext | null, timer: 0, raf: 0, url: '', spokenText: '', discarded: false });
  const answer = useRef(onAnswer); answer.current = onAnswer;
  const language = useRef(lang); language.current = lang;
  const readableFallback = () => language.current === 'fr' ? 'Je continue ici avec vous. Vous pouvez écrire votre réponse.' : 'I’m here with you. You can type your answer.';
  function stopPlayback() {
    const r = runtime.current; r.generation++; r.controller?.abort(); r.controller = null;
    r.audio?.pause(); if (r.url) URL.revokeObjectURL(r.url); r.url = ''; setState('idle');
  }
  function stopCapture() {
    const r = runtime.current; r.recognition?.abort(); r.recognition = null;
    r.discarded = true; if (r.recorder?.state === 'recording') r.recorder.stop(); r.recorder = null;
    r.stream?.getTracks().forEach(t => t.stop()); r.stream = null;
    clearTimeout(r.timer); cancelAnimationFrame(r.raf);
  }
  function consume(text: string) {
    if (!text.trim()) return;
    const r = runtime.current; r.busy = true; stopPlayback(); stopCapture(); setTranscript(text); setState('thinking'); answer.current(text);
  }
  function listen() {
    const r = runtime.current;
    if (!r.alive || !r.enabled || r.busy || document.hidden || r.recognition || r.recorder) return;
    const ctor = (window as VoiceWindow).SpeechRecognition || (window as VoiceWindow).webkitSpeechRecognition;
    if (ctor) {
      const rec = new ctor(); r.recognition = rec; rec.lang = language.current === 'fr' ? 'fr-CA' : 'en-CA'; rec.continuous = false; rec.interimResults = true;
      rec.onresult = event => {
        if (r.recognition !== rec || !r.enabled || r.busy) return;
        const result = event.results[event.resultIndex]; if (!result) return;
        const text = result[0].transcript.trim();
        // Ignore a verbatim echo of the current Maude question, not a different answer.
        const normalize = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        if (r.audio && !r.audio.paused && normalize(r.spokenText).includes(normalize(text))) return;
        setTranscript(text);
        if (text && r.audio && !r.audio.paused) stopPlayback();
        if (result.isFinal) consume(text);
      };
      rec.onerror = event => {
        if (['no-speech', 'aborted'].includes(event.error)) return;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') recordDeny('mic');
        r.enabled = false; setEnabled(false); setState('idle'); setNotice(readableFallback());
      };
      rec.onend = () => { if (r.recognition === rec) r.recognition = null; if (r.enabled && !r.busy && r.alive) r.timer = window.setTimeout(listen, 500); };
      try { rec.start(); if (!r.audio || r.audio.paused) setState('listening'); } catch { r.recognition = null; setNotice(readableFallback()); }
      return;
    }
    void recordFallback();
  }
  async function recordFallback() {
    const r = runtime.current; const generation = r.generation;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
      if (!r.alive || !r.enabled || r.busy || generation !== r.generation) { stream.getTracks().forEach(t => t.stop()); return; }
      clearDeny('mic'); r.stream = stream; r.discarded = false;
      const type = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined); r.recorder = recorder;
      const chunks: Blob[] = []; let source: MediaStreamAudioSourceNode | null = null; recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = async () => {
        cancelAnimationFrame(r.raf); clearTimeout(r.timer); source?.disconnect(); stream.getTracks().forEach(t => t.stop()); r.stream = null; r.recorder = null;
        if (r.discarded || !r.alive) return;
        r.busy = true; setState('thinking');
        try {
          const response = await fetch(growthGatewayUrl('growth-transcribe') + `&lang=${language.current}`, { method: 'POST', headers: { 'Content-Type': recorder.mimeType, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` }, body: new Blob(chunks, { type: recorder.mimeType }) });
          if (!response.ok) throw new Error('transcription');
          const data = await response.json(); if (!r.alive || !r.enabled || generation !== r.generation) return;
          if (typeof data.text === 'string' && data.text.trim()) consume(data.text); else { r.busy = false; setState('idle'); listen(); }
        } catch { if (!r.alive || generation !== r.generation) return; r.busy = false; setState('idle'); setNotice(readableFallback()); }
      };
      r.context ??= new AudioContext(); await r.context.resume();
      source = r.context.createMediaStreamSource(stream); const analyser = r.context.createAnalyser(); analyser.fftSize = 512; source.connect(analyser);
      const bytes = new Uint8Array(analyser.fftSize); let voiceAt = 0;
      const sample = () => {
        if (recorder.state !== 'recording') { source?.disconnect(); return; }
        analyser.getByteTimeDomainData(bytes); const rms = Math.sqrt(bytes.reduce((sum, x) => sum + ((x - 128) / 128) ** 2, 0) / bytes.length);
        if (rms > .025) voiceAt = performance.now();
        if (voiceAt && performance.now() - voiceAt > 1400) { recorder.stop(); source?.disconnect(); return; }
        r.raf = requestAnimationFrame(sample);
      };
      recorder.start(); setState('listening'); sample(); r.timer = window.setTimeout(() => { if (!voiceAt) { r.discarded = true; r.enabled = false; setEnabled(false); setState('idle'); } if (recorder.state === 'recording') recorder.stop(); }, 15000);
    } catch { recordDeny('mic'); r.enabled = false; setEnabled(false); setState('idle'); setNotice(readableFallback()); }
  }
  async function speak(ticket: SpeechTicket | null, text: string) {
    const r = runtime.current; stopPlayback(); r.busy = false; r.spokenText = text;
    if (!ticket || !r.alive) { setState('idle'); listen(); return; }
    const generation = r.generation; const controller = new AbortController(); r.controller = controller; setState('thinking');
    try {
      const response = await growthRequest('clara-reply-audio', { ticket }, controller.signal);
      const blob = await response.blob(); if (!r.alive || generation !== r.generation) return;
      r.audio ??= new Audio(); const audio = r.audio; r.url = URL.createObjectURL(blob); audio.src = r.url;
      audio.onplaying = () => { if (r.alive && generation === r.generation) { setBlocked(false); setState('speaking'); listen(); } };
      audio.onended = () => { if (r.alive && generation === r.generation) { setState('idle'); listen(); } };
      audio.onerror = () => { if (r.alive && generation === r.generation) { setState('idle'); setNotice(readableFallback()); } };
      await audio.play();
    } catch (error) {
      if (!r.alive || generation !== r.generation) return;
      setState('idle');
      if (error instanceof DOMException && error.name === 'NotAllowedError') setBlocked(true);
      else setNotice(readableFallback());
      listen();
    }
  }
  function activate() {
    const r = runtime.current;
    if (r.enabled) { r.enabled = false; setEnabled(false); stopCapture(); stopPlayback(); return; }
    if (isInCooldown('mic')) { setNotice(readableFallback()); return; }
    if (r.controller && !r.audio?.src) stopPlayback();
    r.enabled = true; setEnabled(true); setNotice(''); r.audio ??= new Audio();
    // Play an already prepared response within this exact user gesture.
    if (blocked && r.audio.src) { void r.audio.play().then(() => setBlocked(false)).catch(() => setNotice(readableFallback())); }
    else if (!r.audio.src) {
      // A real 50ms PCM WAV; never mutate another response when play resolves.
      const wav = new ArrayBuffer(844), v = new DataView(wav); const write = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
      write(0, 'RIFF'); v.setUint32(4, 836, true); write(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); write(36, 'data'); v.setUint32(40, 800, true);
      const audio = r.audio, generation = r.generation, url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })); audio.src = url;
      void audio.play().catch(() => {}).finally(() => { URL.revokeObjectURL(url); if (generation === r.generation && audio.src === url) audio.removeAttribute('src'); });
    }
    listen();
  }
  function preparing() { const r = runtime.current; r.busy = true; stopPlayback(); stopCapture(); setBlocked(false); setState('thinking'); }
  function fail() { runtime.current.busy = false; setState('idle'); setNotice(readableFallback()); }
  useEffect(() => {
    const r = runtime.current; r.alive = true;
    const hide = () => { if (document.hidden) { r.enabled = false; setEnabled(false); stopCapture(); stopPlayback(); } };
    document.addEventListener('visibilitychange', hide);
    return () => { r.alive = false; r.enabled = false; stopCapture(); stopPlayback(); void r.context?.close(); r.context = null; document.removeEventListener('visibilitychange', hide); };
  }, []);
  return { state, enabled, blocked, transcript, notice, activate, speak, preparing, fail, clearTranscript: () => setTranscript('') };
}
