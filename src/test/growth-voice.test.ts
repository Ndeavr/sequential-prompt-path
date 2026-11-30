import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGrowthVoice } from '@/hooks/useGrowthVoice';
class Recognition {
  static instances: Recognition[] = [];
  onresult: ((e: unknown) => void) | null = null; onend: (() => void) | null = null; onerror: ((e: unknown) => void) | null = null;
  start = vi.fn(); abort = vi.fn(); lang = ''; continuous = false; interimResults = false;
  constructor() { Recognition.instances.push(this); }
}
class TestAudio {
  static instances: TestAudio[] = []; static refused = false;
  paused = true; src = ''; onplaying: (() => void) | null = null; onended: (() => void) | null = null;
  constructor() { TestAudio.instances.push(this); }
  pause = vi.fn(() => { this.paused = true; });
  play = vi.fn(async () => { if (TestAudio.refused) throw new DOMException('blocked', 'NotAllowedError'); this.paused = false; this.onplaying?.(); });
  removeAttribute = () => { this.src = ''; };
}
beforeEach(() => {
  Recognition.instances = []; TestAudio.instances = []; TestAudio.refused = false; localStorage.clear();
  vi.stubGlobal('SpeechRecognition', Recognition); vi.stubGlobal('Audio', TestAudio);
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['synthetic-audio']))));
  URL.createObjectURL = vi.fn(() => 'blob:synthetic'); URL.revokeObjectURL = vi.fn();
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe('growth voice lifecycle', () => {
  const ticket = { payload: 'synthetic', signature: 'synthetic' };
  it('never opens a microphone on page load or autoplay', async () => {
    const { result } = renderHook(() => useGrowthVoice('fr', vi.fn()));
    await act(async () => { await result.current.speak(ticket, 'Question'); });
    expect(Recognition.instances).toHaveLength(0); expect(result.current.state).toBe('speaking');
  });
  it('one consenting click resumes blocked audio and starts one recognition', async () => {
    TestAudio.refused = true; const { result } = renderHook(() => useGrowthVoice('fr', vi.fn()));
    await act(async () => { await result.current.speak(ticket, 'Question'); }); expect(result.current.blocked).toBe(true);
    TestAudio.refused = false; await act(async () => { result.current.activate(); });
    expect(Recognition.instances).toHaveLength(1); expect(result.current.enabled).toBe(true); expect(TestAudio.instances).toHaveLength(1);
  });
  it('a final spoken answer interrupts output and uses the text dispatcher', async () => {
    const answer = vi.fn(); const { result } = renderHook(() => useGrowthVoice('fr', answer));
    await act(async () => { result.current.activate(); await result.current.speak(ticket, 'Quelle est votre valeur moyenne?'); });
    act(() => Recognition.instances[0].onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: '15000' } }] }));
    expect(answer).toHaveBeenCalledWith('15000'); expect(TestAudio.instances[0].paused).toBe(true); expect(result.current.transcript).toBe('15000');
  });
  it('permission refusal returns to text and does not retry automatically', async () => {
    const { result } = renderHook(() => useGrowthVoice('fr', vi.fn())); act(() => result.current.activate());
    act(() => Recognition.instances[0].onerror?.({ error: 'not-allowed' }));
    expect(result.current.enabled).toBe(false); expect(result.current.state).toBe('idle'); expect(result.current.notice).toBeTruthy();
  });
  it('ignores late audio when the user has started answering', async () => {
    let release: ((r: Response) => void) | undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { release = resolve; })));
    const { result } = renderHook(() => useGrowthVoice('fr', vi.fn())); let pending: Promise<void> | undefined;
    act(() => { pending = result.current.speak(ticket, 'Question'); });
    act(() => result.current.preparing());
    await act(async () => { release?.(new Response('synthetic')); await pending; });
    expect(TestAudio.instances).toHaveLength(0); expect(result.current.state).toBe('thinking');
  });
  it('cleans recognition and audio on navigation/unmount', async () => {
    const { result, unmount } = renderHook(() => useGrowthVoice('en', vi.fn()));
    await act(async () => { result.current.activate(); await result.current.speak(ticket, 'Question'); });
    unmount(); expect(Recognition.instances[0].abort).toHaveBeenCalled(); expect(TestAudio.instances[0].pause).toHaveBeenCalled();
  });
});