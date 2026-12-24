/**
 * Carte d'activation entrepreneur standard : même récapitulatif canonique 350 $
 * (auth, taxes, promos et webhook gérés par le serveur). Aucun paiement ici.
 */
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { STANDARD_ACTIVATION_COPY } from "@/lib/contractor/standardActivationCopy";
import ActivationDailyPrice from "@/components/entrepreneur/ActivationDailyPrice";
import { buildActivation350Links } from "@/lib/activation350Links";

export default function StandardActivationCard() {
  const { lang } = useLanguage();
  const act = STANDARD_ACTIVATION_COPY[lang === "en" ? "en" : "fr"];
  const links = buildActivation350Links(new URLSearchParams());
  return (
    <div data-testid="standard-activation-card" className="rounded-2xl border border-primary/40 bg-card p-4 space-y-2 text-foreground">
      <p className="text-xs uppercase tracking-wide text-primary font-semibold">{act.eyebrow}</p>
      <ActivationDailyPrice lang={lang} />
      <p className="text-lg font-semibold">{act.title}</p>
      <p className="text-2xl font-semibold">{act.price}</p>
      <p className="text-sm text-muted-foreground">{act.priceNote}</p>
      <p className="text-sm">{act.total}</p>
      <p className="text-sm" data-testid="standard-activation-appointments">{act.appointments}</p>
      <Link to={links.activate} data-testid="standard-activation-cta" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {act.cta} <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
      <Link to={links.more} className="flex min-h-11 w-full items-center justify-center rounded-xl border border-border px-4 py-3 text-center text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {act.more}
      </Link>
      <p className="text-xs text-muted-foreground">{act.recap}</p>
    </div>
  );
}
