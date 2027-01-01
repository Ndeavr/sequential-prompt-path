import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";

const base = "/media/immobilier-";
export default function ListingVideoDemo({ en = false }: { en?: boolean }) {
  const container = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [error, setError] = useState(false);
  const t = (fr: string, eng: string) => en ? eng : fr;

  useEffect(() => {
    const v = video.current;
    const box = container.current;
    if (!v || !box) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(media.matches);
    if (media.matches) return;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      v.muted = true;
      void v.play().catch(() => setPlaying(false));
    };
    if (!("IntersectionObserver" in window)) { start(); return; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { start(); io.disconnect(); }
    }, { threshold: 0.25 });
    io.observe(box);
    return () => io.disconnect();
  }, []);

  const replay = () => {
    const v = video.current;
    if (!v) return;
    if (error) v.load();
    setError(false); setReduced(false); setEnded(false); setTime(0);
    v.currentTime = 0; v.muted = true;
    void v.play().catch(() => setPlaying(false));
  };
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (ended || reduced || error) { replay(); return; }
    if (v.paused) { v.muted = true; void v.play().catch(() => setPlaying(false)); }
    else v.pause();
  };
  const after = ended || reduced || time >= 4;
  return (
    <figure ref={container} className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#111820] text-white shadow-2xl">
      <div className="relative aspect-video overflow-hidden bg-black">
        <video ref={video} muted playsInline preload="metadata" poster={base + "before.jpg"}
          src={base + "demo-web.mp4"} className="h-full w-full object-contain"
          aria-label={t("Démonstration animée à partir de deux photos fictives", "Animated demonstration using two fictional listing photos")}
          onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onEnded={() => { setEnded(true); setPlaying(false); }}
          onError={() => { setError(true); setPlaying(false); }} />
        {(ended || reduced || error) && <img src={base + "after.jpg"} alt={t("Résultat : salon de la propriété fictive", "Result: living room of the fictional property")} className="absolute inset-0 h-full w-full object-contain" />}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent p-3 sm:p-5">
          <span className="rounded-md bg-black/65 px-3 py-1.5 text-xs font-bold tracking-widest sm:text-sm">{after ? t("APRÈS", "AFTER") : t("AVANT", "BEFORE")}</span>
          <span className="rounded-md bg-black/65 px-2 py-1 text-[10px] sm:text-xs">{t("Exemple fictif", "Fictional example")}</span>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-center text-xs font-medium sm:p-5 sm:text-base">
          {after ? t("Présentation cinématographique", "Cinematic presentation") : t("Deux photos statiques", "Two still photos")}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-5">
        <figcaption className="min-w-0 flex-1 text-sm text-white/85 sm:text-base">
          {t("Les mêmes photos. Une expérience différente.", "Same photos. A different experience.")}
        </figcaption>
        <button type="button" onClick={toggle} className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm font-semibold hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          {ended || reduced || error ? <RotateCcw size={16} aria-hidden /> : playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {ended || reduced || error ? t("Rejouer", "Replay") : playing ? t("Pause", "Pause") : t("Lire", "Play")}
        </button>
      </div>
      <p className="px-3 pb-3 text-xs leading-relaxed text-white/65 sm:px-5">{error ? t("Vidéo indisponible. Vous pouvez réessayer.", "Video unavailable. You can retry.") : t("Illustration avec photos générées. Animation 2D, pas une visite 3D mesurable.", "Illustration with generated photos. 2D animation, not a measurable 3D tour.")}</p>
    </figure>
  );
}
