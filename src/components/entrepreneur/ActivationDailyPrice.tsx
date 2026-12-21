/**
 * Présentation réutilisable de l'activation : bénéfice, équivalent par jour en grand,
 * puis paiement unique. Texte et montants : `@/lib/copy/activationDaily` (source serveur).
 * Aucun paiement ici; les couleurs héritent de la carte qui l'accueille.
 */
import { activationDailyCopy } from "@/lib/copy/activationDaily";
import { cn } from "@/lib/utils";

interface Props {
  lang?: string | null;
  /** `hero` pour le haut de page, `card` dans une carte d'offre. */
  size?: "hero" | "card";
  /** Balise du titre; `p` par défaut pour ne pas doubler le titre de la page. */
  headingAs?: "h1" | "h2" | "h3" | "p";
  className?: string;
}

export default function ActivationDailyPrice({ lang, size = "card", headingAs: Heading = "p", className }: Props) {
  const copy = activationDailyCopy(lang);
  const hero = size === "hero";
  return (
    <div data-testid="activation-daily-price" lang={lang === "en" ? "en" : "fr"} className={cn("min-w-0", className)}>
      <Heading className={cn("font-semibold leading-tight tracking-tight", hero ? "text-2xl sm:text-3xl" : "text-base")}>{copy.headline}</Heading>
      <p data-testid="activation-daily-amount" className={cn("font-bold leading-none tracking-tight", hero ? "mt-3 text-5xl sm:text-6xl" : "mt-2 text-4xl")}>{copy.daily}</p>
      <p data-testid="activation-daily-payment" className={cn("font-semibold", hero ? "mt-3 text-lg" : "mt-2 text-sm")}>{copy.payment}</p>
      <p data-testid="activation-daily-note" className="mt-1 text-xs opacity-80">{copy.note}</p>
    </div>
  );
}

/** Condition courte à placer sous un bouton ou un lien « Activer mon profil ». */
export function ActivationDailyInline({ lang, className }: { lang?: string | null; className?: string }) {
  return <p data-testid="activation-daily-inline" lang={lang === "en" ? "en" : "fr"} className={cn("text-xs leading-snug opacity-80", className)}>{activationDailyCopy(lang).inline}</p>;
}
