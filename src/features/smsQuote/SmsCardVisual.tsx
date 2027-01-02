import { useEffect, useState } from "react";
import cardReadyPng from "@/assets/soumission-sms-card.png";
import cardLockedPng from "@/assets/soumission-sms-card-locked.png";
import { SMS_CARD_KEYWORDS, SMS_QUOTE_COPY, smsHref, type SmsQuoteLang } from "@/features/smsQuote/smsQuoteCopy";

const ROTATE_MS = 2600;
const FADE_MS = 260;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

/**
 * Carte Soumission X SMS : PNG transparent + mot-clé superposé en texte HTML animé.
 * En mode verrouillé (`smsReady = false`), utilise la carte neutre sans numéro ni QR et sans lien `sms:`.
 */
export default function SmsCardVisual({ lang, smsReady }: { lang: SmsQuoteLang; smsReady: boolean }) {
  const words = SMS_CARD_KEYWORDS[lang];
  const copy = SMS_QUOTE_COPY[lang];
  const [index, setIndex] = useState(0);
  const [fading, setFading] = useState(false);
  const [reduced, setReduced] = useState(prefersReducedMotion);

  useEffect(() => {
    setIndex(0);
    setFading(false);
  }, [lang]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    if (reduced) return;
    let swapTimer: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      setFading(true);
      swapTimer = setTimeout(() => {
        setIndex(prev => (prev + 1) % words.length);
        setFading(false);
      }, FADE_MS);
    }, ROTATE_MS);
    return () => {
      clearInterval(interval);
      if (swapTimer) clearTimeout(swapTimer);
    };
  }, [reduced, words.length]);

  const activeWord = words[index % words.length] ?? words[0];

  const content = (
    <div className="relative mx-auto w-full max-w-[520px] aspect-[1520/960] select-none">
      <img
        src={smsReady ? cardReadyPng : cardLockedPng}
        alt={smsReady ? copy.cardAltReady : copy.cardAltLocked}
        width={1520}
        height={960}
        draggable={false}
        data-testid="sms-card-img"
        className="block h-full w-full object-contain"
      />
      <div
        className="pointer-events-none absolute flex flex-col justify-center overflow-hidden px-[2.5%]"
        style={{
          left: "14.59%",
          top: "27.28%",
          width: "40.56%",
          height: "30.78%",
          transform: "perspective(1450px) rotateY(-5.5deg) rotateX(3deg) rotateZ(-0.5deg)",
        }}
      >
        <span
          data-testid="sms-card-prefix"
          className="block font-medium uppercase tracking-[0.14em] text-sky-300/90"
          style={{ fontSize: "clamp(9px, 1.8vw, 12px)", lineHeight: 1.2 }}
        >
          {copy.cardPrefix}
        </span>
        <span
          data-testid="sms-card-keyword"
          className={
            "mt-1 block truncate font-mono font-bold tracking-[0.06em] text-slate-50 " +
            (reduced ? "" : "transition-all duration-300 ease-out ") +
            (!reduced && fading ? "translate-y-1 opacity-0" : "translate-y-0 opacity-100")
          }
          style={{ fontSize: "clamp(13px, 3.2vw, 24px)", lineHeight: 1.2 }}
        >
          {activeWord}
        </span>
      </div>
    </div>
  );

  if (smsReady) {
    return (
      <a
        href={smsHref(activeWord)}
        aria-label={copy.cardClickLabel(activeWord)}
        data-testid="sms-card-link"
        className="block rounded-[28px] transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      >
        {content}
      </a>
    );
  }

  return (
    <div data-testid="sms-card-preview" className="block">
      {content}
    </div>
  );
}