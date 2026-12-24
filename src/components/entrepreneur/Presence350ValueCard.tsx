import type { ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, Loader2 } from "lucide-react";
import { ENTRY_350 } from "@/lib/copy/offer350";
import ActivationDailyPrice from "@/components/entrepreneur/ActivationDailyPrice";

interface Props {
  onActivate: () => void;
  onDecline?: () => void;
  loading?: boolean;
  error?: string | null;
  theme?: "light" | "dark";
  nextStep?: string;
  footer?: ReactNode;
}

/** Shared value presentation; the caller owns the existing profile/checkout flow. */
export function Presence350ValueCard({ onActivate, onDecline, loading, error, theme = "light", nextStep, footer }: Props) {
  const copy = ENTRY_350.fallback;
  const dark = theme === "dark";
  const muted = dark ? "text-white/75" : "text-muted-foreground";
  const accent = dark ? "text-amber-300" : "text-primary";

  return (
    <section
      data-testid="presence-fallback-card"
      aria-label="Votre présence UNPRO pour 12 mois"
      className={`w-full min-w-0 rounded-[28px] border p-5 sm:p-6 ${dark ? "border-amber-400/30 bg-white/[0.05] text-white" : "border-primary/25 bg-card text-card-foreground"}`}
    >
      <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${accent}`}>Votre présence IA commence ici</p>
      <h3 className="mt-2 text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{copy.headline}</h3>
      <p className={`mt-3 text-sm leading-relaxed ${muted}`} data-testid="presence-fallback-body">{copy.body}</p>

      <div className={`mt-5 rounded-2xl p-4 ${dark ? "bg-white/5" : "bg-primary/5"}`}>
        <ActivationDailyPrice lang="fr" className="mb-3" />
        <p className="text-2xl font-bold tracking-tight">{copy.price}</p>
        <p className="mt-1 text-sm font-semibold">{copy.scope}</p>
        <p className={`mt-2 text-xs leading-relaxed ${muted}`}>{copy.payment}</p>
      </div>

      <ul className="mt-5 space-y-4">
        {copy.benefits.map((benefit) => (
          <li key={benefit.title} className="flex items-start gap-3">
            <Check className={`mt-0.5 h-5 w-5 shrink-0 ${accent}`} aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{benefit.title}</p>
              <p className={`mt-1 text-sm leading-relaxed ${muted}`}>{benefit.body}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className={`mt-5 border-l-2 pl-4 ${dark ? "border-amber-400/60" : "border-primary/50"}`}>
        <h4 className="text-base font-semibold leading-snug">{copy.whyNowTitle}</h4>
        <p className={`mt-2 text-sm leading-relaxed ${muted}`}>{copy.whyNow}</p>
        <p className="mt-2 text-sm font-medium">{copy.whyNowHighlight}</p>
      </div>

      <details className={`group mt-5 rounded-2xl border px-4 py-1 ${dark ? "border-white/15" : "border-border"}`}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {copy.aiTitle}
          <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
        </summary>
        <div className={`space-y-2 pb-3 text-sm leading-relaxed ${muted}`}>
          <p>{copy.aiBody}</p>
          <p>{copy.aiLimit}</p>
        </div>
      </details>

      <div className={`mt-5 rounded-2xl p-4 text-sm ${dark ? "bg-white/5" : "bg-muted/60"}`} data-testid="presence-appointments-disclosure">
        <p className="font-semibold">{copy.appointments}</p>
        <p className={`mt-1 leading-relaxed ${muted}`}>{copy.appointmentsHelp}</p>
      </div>

      {error && <p role="alert" className={`mt-4 text-sm ${dark ? "text-red-300" : "text-destructive"}`}>{error}</p>}
      <button
        type="button"
        onClick={onActivate}
        disabled={loading}
        className={`mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-center text-sm font-semibold transition-transform hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60 motion-reduce:transform-none motion-reduce:transition-none ${dark ? "bg-amber-500 text-black" : "bg-primary text-primary-foreground"}`}
      >
        {loading ? <><Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />Ouverture…</> : <><span>{error ? "Réessayer" : copy.cta}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></>}
      </button>
      <p className={`mt-2 text-center text-xs leading-relaxed ${muted}`}>{nextStep ?? copy.nextStep}</p>
      {onDecline && <button type="button" onClick={onDecline} className={`mt-2 min-h-11 w-full rounded-full text-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${muted}`}>Pas maintenant</button>}
      {footer}
    </section>
  );
}
