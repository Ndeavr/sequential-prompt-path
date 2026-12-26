import { useEffect, useRef, useState } from "react";
import { Mic, Volume2, VolumeX, Square } from "lucide-react";
import { growthRequest, useGrowthVoice } from "@/hooks/useGrowthVoice";

const clips = new Map<string, Blob>();
export default function ReferralVoice({
  step,
  en,
  answer,
  muted,
  mute,
}: {
  step: string;
  en: boolean;
  answer: (text: string) => boolean;
  muted: boolean;
  mute: (v: boolean) => void;
}) {
  const lang = en ? "en" : "fr";
  const id = "referral-" + lang + "-" + step;
  const player = useRef<HTMLAudioElement>(null);
  const [notice, say] = useState("");
  const [playing, setPlaying] = useState(false);
  const [attempt, retry] = useState(0);
  const active = useRef(false);
  const voice = useGrowthVoice(lang, (text) => {
    voice.activate();
    if (!answer(text))
      say(
        en
          ? "Please check the answer or use the options."
          : "Vérifiez la réponse ou utilisez les choix.",
      );
  });
  const failed = () =>
    say(
      en
        ? "Audio unavailable. You can type."
        : "Audio indisponible. Vous pouvez écrire.",
    );
  function play() {
    const audio = player.current;
    if (!audio?.src) {
      retry((n) => n + 1);
      return;
    }
    active.current = true;
    say("");
    audio.currentTime = 0;
    audio.play().catch((e) => {
      if (active.current && player.current === audio && e.name !== "AbortError")
        e.name === "NotAllowedError"
          ? say(
              en
                ? "Tap Listen to hear Clara."
                : "Touchez Écouter pour entendre Clara.",
            )
          : failed();
    });
  }
  function stop() {
    active.current = false;
    if (player.current && !player.current.paused) player.current.pause();
    setPlaying(false);
  }
  useEffect(() => {
    const audio = player.current!;
    if (muted) return;
    const controller = new AbortController();
    active.current = true;
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    async function prepare() {
      let clip = clips.get(id);
      if (!clip) {
        const result = await growthRequest(
          "clara-speech",
          { key: id, speaker: "mathilde" },
          controller.signal,
        );
        if (result.headers.get("X-Clara-Voice") !== "6DxNjjgC78TfjXZkyocP")
          throw Error("voice");
        clip = await result.blob();
        clips.set(id, clip);
      }
      if (controller.signal.aborted) return;
      audio.src = URL.createObjectURL(clip);
      if (active.current && !document.hidden) play();
    }
    const timer = setTimeout(
      () =>
        prepare().catch(() => {
          if (!controller.signal.aborted && active.current) failed();
        }),
      100,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", hide);
      active.current = false;
      if (!audio.paused) audio.pause();
      if (audio.src) URL.revokeObjectURL(audio.src);
      audio.removeAttribute("src");
    };
  }, [id, muted, attempt]);
  useEffect(() => {
    const form = player.current?.closest("form");
    const cancel = () => {
      stop();
      say("");
      if (voice.enabled) voice.activate();
    };
    form?.addEventListener("input", cancel);
    const choose = (e: Event) => {
      if ((e.target as Element).closest(".lr-options,.lr-suggestions"))
        cancel();
    };
    form?.addEventListener("click", choose);
    return () => {
      form?.removeEventListener("input", cancel);
      form?.removeEventListener("click", choose);
    };
  });
  return (
    <>
      <audio
        ref={player}
        onPlaying={() => setPlaying(true)}
        onEnded={() => setPlaying(false)}
      />
      <div className="lr-speech">
        <button
          type="button"
          onClick={() => {
            if (voice.enabled) voice.activate();
            if (playing) stop();
            else if (muted) mute(false);
            else play();
          }}
        >
          {playing ? <Square size={15} /> : <Volume2 size={17} />}
          {playing ? (en ? "Stop" : "Arrêter") : en ? "Listen" : "Écouter"}
        </button>
        {step !== "attestation" && (
          <button
            type="button"
            aria-pressed={voice.enabled}
            onClick={() => {
              stop();
              say("");
              voice.activate();
            }}
          >
            <Mic size={17} />
            {voice.enabled
              ? en
                ? "Cancel"
                : "Annuler"
              : en
                ? "Dictate"
                : "Dicter"}
          </button>
        )}
        <button
          type="button"
          aria-label={
            muted
              ? en
                ? "Enable voice"
                : "Activer la voix"
              : en
                ? "Mute voice"
                : "Couper la voix"
          }
          onClick={() => {
            stop();
            say("");
            if (voice.enabled) voice.activate();
            mute(!muted);
          }}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      </div>
      {(notice || voice.notice || voice.enabled) && (
        <small role="status">
          {voice.notice ||
            notice ||
            voice.transcript ||
            (en ? "Listening…" : "Je vous écoute…")}
        </small>
      )}
    </>
  );
}

export function matchChoice(text: string, options: Record<string, string>) {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const value = norm(text);
  return Object.keys(options).find((k) => k && norm(options[k]) === value);
}
export function spokenContact(text: string) {
  const address = text
    .toLowerCase()
    .replace(/\s+(arobase?|arobas|at sign|at)\s+/gi, "@")
    .replace(/\s+(point|dot)\s+/gi, ".")
    .replace(/\s+/g, "");
  if (address.includes("@")) return { client_email: address };
  const digits = text.replace(/\D/g, "");
  return digits.length >= 7 ? { client_phone: digits } : null;
}
