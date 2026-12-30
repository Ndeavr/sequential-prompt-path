import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { RotateCcw } from "lucide-react";
import "./ProfileDrawAnimation.css";

export type ProfileDrawLabels = {
  label: string; aria: string; profileTag: string; name: string; trade: string;
  modules: [string, string, string, string]; pending: string;
  strategies: [string, string, string]; ecosystem: string;
  signature: string; note: string; replay: string;
};
/** Three complementary strategies fed by one structured profile; all three reach the same ecosystem.
 *  Platform names are plain text inside one shared band: none is tied to a single strategy, none is an integration. */
export const PROFILE_DRAW_PILLARS = ["SEO", "AEO", "GEO"] as const;
export const PROFILE_DRAW_ENGINES = ["Google", "ChatGPT", "Gemini", "Claude", "Perplexity"] as const;

const at = (d: number, t?: number) => ({ "--d": d + "s", ...(t ? { "--t": t + "s" } : {}) }) as CSSProperties;
const MODULES = [[30, 142, 2.9], [176, 142, 3.4], [30, 244, 3.9], [176, 244, 4.4]] as const;
const NODE_X = [62, 170, 278], ENGINE_X = [42, 106, 169, 229, 293];
/** Every strategy ends at the same point: the entry of the shared search and AI ecosystem. */
export const PROFILE_DRAW_CONVERGE = ["M62 450 C62 478 170 468 170 492", "M170 450 V492", "M278 450 C278 478 170 468 170 492"] as const;

/** Illustrative only: a fictitious company profile draws itself once, then stays complete. No data is read or sent. */
export default function ProfileDrawAnimation({ labels: l, className = "" }: { labels: ProfileDrawLabels; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [run, setRun] = useState(0), [paused, setPaused] = useState(false);
  // Hold the first frame until the picture is on screen, so a visitor on a phone sees it from the start.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    setPaused(true);
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { setPaused(false); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <figure ref={ref} className={"pd " + className} data-paused={paused} data-testid="profile-draw">
      <p className="mb-3 text-center text-xs font-medium uppercase tracking-wider text-muted-foreground">{l.label}</p>
      <svg key={run} viewBox="0 0 340 562" role="img" aria-label={l.aria} data-testid="profile-draw-stage">
        <g aria-hidden="true">
          <g opacity="0.3" className="pd-fade" style={at(0, 0.8)}>
            <path className="pd-guide" d="M0 24 H340 M0 354 H340 M10 0 V380 M330 0 V380 M170 354 V402" />
          </g>
          <text className="pd-soft pd-rise pd-caps" style={at(0.1)} x="170" y="13" fontSize="10.5" fontWeight="600" textAnchor="middle" data-testid="profile-draw-source">{l.profileTag}</text>
          <rect className="pd-glass pd-fade" style={at(1.1, 0.8)} x="10" y="24" width="320" height="330" rx="28" />
          <rect className="pd-stroke pd-draw" style={at(0.2, 1.4)} pathLength={1} x="10" y="24" width="320" height="330" rx="28" />

          <circle className="pd-stroke pd-draw" style={at(1.3, 0.7)} pathLength={1} cx="58" cy="82" r="26" />
          <path className="pd-stroke pd-draw" style={at(1.7, 0.6)} pathLength={1} d="M45 86 L58 73 L71 86 M49 83 V95 H67 V83" />
          <text className="pd-ink pd-rise" style={at(2.0)} x="98" y="79" fontSize="17" fontWeight="600">{l.name}</text>
          <text className="pd-soft pd-rise" style={at(2.3)} x="98" y="101" fontSize="13">{l.trade}</text>
          <path className="pd-stroke pd-thin pd-draw" style={at(2.6)} pathLength={1} d="M30 126 H310" />

          {MODULES.map(([x, y, d], i) => <g key={i}>
            <rect className="pd-stroke pd-thin pd-draw" style={at(d)} pathLength={1} x={x} y={y} width="134" height="88" rx="14" />
            <text className="pd-ink pd-rise" style={at(d + 0.25)} x={x + 12} y={y + 24} fontSize="12.5" fontWeight="600">{l.modules[i]}</text>
            {i === 0 && [70, 96, 54].map((w, k) => <rect key={k} className="pd-bar pd-grow" style={at(d + 0.45 + k * 0.15)} x={x + 12} y={y + 36 + k * 16} width={w} height="10" rx="5" />)}
            {i === 1 && <>
              <circle className="pd-stroke pd-draw" style={at(d + 0.45)} pathLength={1} cx={x + 22} cy={y + 52} r="7" />
              <circle className="pd-accent pd-fade" style={at(d + 0.8)} cx={x + 22} cy={y + 52} r="2.5" />
              {[78, 56].map((w, k) => <rect key={k} className="pd-bar pd-grow" style={at(d + 0.55 + k * 0.15)} x={x + 40} y={y + 42 + k * 16} width={w} height="8" rx="4" />)}
            </>}
            {i === 2 && <>
              <rect className="pd-bar pd-grow" style={at(d + 0.45)} x={x + 12} y={y + 36} width="88" height="8" rx="4" />
              <g className="pd-rise" style={at(d + 0.65)}>
                <rect className="pd-pending" x={x + 12} y={y + 54} width="92" height="22" rx="11" />
                <text className="pd-soft" x={x + 58} y={y + 69} fontSize="11.5" textAnchor="middle">{l.pending}</text>
              </g>
            </>}
            {i === 3 && [0, 1, 2].map(k => <rect key={k} className="pd-bar pd-rise" style={at(d + 0.45 + k * 0.15)} x={x + 12 + k * 38} y={y + 36} width="32" height="38" rx="7" />)}
          </g>)}

          {["M170 354 C170 384 62 372 62 402", "M170 354 V402", "M170 354 C170 384 278 372 278 402"].map((p, i) => <path key={p} className="pd-stroke pd-draw" style={at(5.1 + i * 0.1, 0.7)} pathLength={1} d={p} />)}
          {PROFILE_DRAW_PILLARS.map((name, i) => <g key={name} className="pd-rise" style={at(5.6 + i * 0.15)}>
            <rect className="pd-node" x={NODE_X[i] - 50} y="402" width="100" height="48" rx="18" />
            <text className="pd-ink" x={NODE_X[i]} y="422" fontSize="15" fontWeight="700" textAnchor="middle">{name}</text>
            <text className="pd-soft" x={NODE_X[i]} y="439" fontSize="10.5" textAnchor="middle">{l.strategies[i]}</text>
          </g>)}
          {PROFILE_DRAW_CONVERGE.map((p, i) => <path key={p} className="pd-stroke pd-draw" style={at(6.1 + i * 0.1, 0.7)} pathLength={1} d={p} />)}
          <g data-testid="profile-draw-ecosystem">
            <rect className="pd-glass pd-fade" style={at(6.6, 0.6)} x="10" y="492" width="320" height="62" rx="20" />
            <rect className="pd-stroke pd-thin pd-draw" style={at(6.5, 0.8)} pathLength={1} x="10" y="492" width="320" height="62" rx="20" />
            <text className="pd-ink pd-rise pd-caps" style={at(6.8)} x="170" y="513" fontSize="10.5" fontWeight="600" textAnchor="middle">{l.ecosystem}</text>
            {PROFILE_DRAW_ENGINES.map((name, i) => <text key={name} className="pd-soft pd-rise" style={at(7.0 + i * 0.1)} x={ENGINE_X[i]} y="538" fontSize="12" textAnchor="middle">{name}</text>)}
          </g>
        </g>
      </svg>
      <figcaption className="mt-4 text-center">
        <p key={run} className="pd-rise text-balance text-base font-semibold" style={at(7.6, 0.8)}>
          <span className="block text-xs font-bold uppercase tracking-[0.3em] text-primary">UNPRO</span>
          <span className="mt-1 block">{l.signature}</span>
        </p>
        <p className="mx-auto mt-3 max-w-sm text-pretty text-xs leading-relaxed text-muted-foreground">{l.note}</p>
        <button type="button" onClick={() => { setPaused(false); setRun(n => n + 1); }} data-testid="profile-draw-replay"
          className="pd-replay mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />{l.replay}
        </button>
      </figcaption>
    </figure>
  );
}
