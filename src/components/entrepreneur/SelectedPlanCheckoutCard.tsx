/**
 * Carte du forfait explicitement choisi dans la conversation avec Clara.
 * Le paiement s'ouvre uniquement pour ce forfait, à ce prix et à ce cycle :
 * le serveur les revérifie au catalogue et refuse toute différence. En cas de
 * refus, aucune autre offre n'est substituée (jamais l'activation 350 $).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Loader2 } from "lucide-react";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { buildActivation350Links } from "@/lib/activation350Links";
import { getContractorCheckoutUrl } from "@/services/alexContractorOnboardingService";
import type { SelectedPlan } from "@/services/clara/claraPlanSelection";

const COPY = {
  fr: {
    eyebrow: "Forfait choisi",
    perMonth: "par mois, plus taxes",
    appointments: (n: number) => `${n} rendez-vous inclus par mois`,
    note: "Option distincte de l'activation de 350 $. Le forfait et le prix sont vérifiés avant tout paiement.",
    cta: "Continuer vers le paiement sécurisé",
    refused: "Ce forfait ne peut pas être payé ici pour le moment. Aucun paiement n'a été créé et aucune autre offre ne l'a remplacé.",
    quote: "Obtenir mon offre personnalisée",
  },
  en: {
    eyebrow: "Selected plan",
    perMonth: "per month, plus taxes",
    appointments: (n: number) => `${n} appointments included per month`,
    note: "Separate from the $350 activation. The plan and price are verified before any payment.",
    cta: "Continue to secure payment",
    refused: "This plan cannot be paid here right now. No payment was created and no other offer replaced it.",
    quote: "Get my personalized offer",
  },
};

export default function SelectedPlanCheckoutCard({ plan }: { plan: SelectedPlan }) {
  const { lang } = useLanguage();
  const en = lang === "en";
  const t = COPY[en ? "en" : "fr"];
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const price = new Intl.NumberFormat(en ? "en-CA" : "fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: plan.priceMonthlyCents % 100 ? 2 : 0 })
    .format(plan.priceMonthlyCents / 100);

  const pay = async () => {
    setBusy(true);
    setRefusal(null);
    const r = await getContractorCheckoutUrl(plan.code, {
      explicitPlanChoice: true, source: "clara_chat", expectedMonthlyPriceCents: plan.priceMonthlyCents,
    });
    if (r.url) { window.location.href = r.url; return; }
    if (r.requiresAuth) {
      window.location.href = `/auth?return=${encodeURIComponent(`/?alex=resume&plan=${encodeURIComponent(plan.code)}`)}`;
      return;
    }
    setRefusal(r.errorCode || "checkout_unavailable");
    setBusy(false);
  };

  return (
    <div data-testid="selected-plan-card" data-plan-code={plan.code} className="rounded-2xl border border-primary/40 bg-card p-4 space-y-2 text-foreground">
      <p className="text-xs uppercase tracking-wide text-primary font-semibold">{t.eyebrow}</p>
      <p className="text-lg font-semibold" data-testid="selected-plan-name">{plan.name}</p>
      <p className="text-2xl font-semibold" data-testid="selected-plan-price">{price} <span className="text-sm font-normal text-muted-foreground">{t.perMonth}</span></p>
      {plan.appointmentsIncluded > 0 && <p className="text-sm">{t.appointments(plan.appointmentsIncluded)}</p>}
      <p className="text-sm text-muted-foreground">{t.note}</p>
      <button type="button" onClick={pay} disabled={busy} data-testid="selected-plan-cta"
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-primary-foreground disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}{t.cta}{busy ? null : <ArrowRight className="h-4 w-4" aria-hidden />}
      </button>
      {refusal && (
        <div role="alert" data-testid="selected-plan-refusal" data-error-code={refusal} className="space-y-2">
          <p className="text-sm">{t.refused}</p>
          <Link to={buildActivation350Links(new URLSearchParams()).more}
            className="flex min-h-11 w-full items-center justify-center rounded-xl border border-border px-4 py-3 text-center text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {t.quote}
          </Link>
        </div>
      )}
    </div>
  );
}
