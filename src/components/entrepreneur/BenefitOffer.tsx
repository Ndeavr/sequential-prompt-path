import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { benefitUrl } from "@/lib/benefitIntent";
export function BenefitOffer({ fr }: { fr: boolean }) {
  return (
    <section
      id="garantie"
      aria-labelledby="guarantee-title"
      className="my-8 scroll-mt-20 rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 to-card p-5 sm:p-7"
    >
      <p className="flex items-center gap-2 font-semibold">
        <ShieldCheck aria-hidden className="size-6 shrink-0 text-primary" />
        {fr ? "La Garantie UNPRO" : "The UNPRO Guarantee"}
      </p>
      <h2
        id="guarantee-title"
        className="my-4 text-3xl font-bold tracking-tight"
      >
        {fr
          ? "T’es pas tanné de payer dans l’beurre?"
          : "Tired of paying for leads that go nowhere?"}
      </h2>
      <p className="leading-relaxed">
        {fr
          ? "Tu paies pour des leads qui ne répondent pas, qui ne correspondent pas à tes services ou que plusieurs entrepreneurs ont déjà appelés?"
          : "Paying for leads who never reply, need services you don’t offer or have already heard from several contractors?"}
      </p>
      <p className="my-4 leading-relaxed">
        {fr
          ? "Chez UNPRO, Clara qualifie le projet, évalue ta compatibilité avec le propriétaire et réserve un rendez-vous exclusif directement dans ton agenda."
          : "At UNPRO, Clara qualifies the project, checks how well you and the homeowner match and books an exclusive appointment directly in your calendar."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["guarantee", "buyback"] as const).map((kind) => {
          const buy = kind === "buyback";
          return (
            <article
              className="flex min-w-0 flex-col rounded-2xl border border-border bg-background/60 p-4"
              key={kind}
            >
              <h3 className="text-lg font-bold">
                {buy
                  ? fr
                    ? "Un lead que tu ne peux pas prendre? On peut te le racheter!"
                    : "Can’t take on a lead? We may buy it from you!"
                  : fr
                    ? "Et si ça ne clique pas?"
                    : "What if it’s a mismatch?"}
              </h3>
              <p className="mb-5 mt-3 flex-1 leading-relaxed">
                {buy
                  ? fr
                    ? "Site Web, campagne Facebook, bouche-à-oreille ou autre plateforme… Peu importe d’où vient ton lead. Clara évalue sa valeur équivalente en crédits UNPRO selon le service et le marché. Avec l’accord du propriétaire, elle cherche le bon pro. Aucun achat ni justificatif requis."
                    : "Your website, a Facebook campaign, word of mouth or another platform… Any source qualifies for review. Clara estimates the equivalent value in UNPRO credits based on the service and market. With the homeowner’s permission, she looks for the right pro. No purchase or receipt required."
                  : fr
                    ? "Avec l’accord du propriétaire, Clara reprend le dossier et cherche un autre entrepreneur. Si UNPRO valide l’incompatibilité, tu reçois un crédit pour un rendez-vous de remplacement, même si aucun contrat n’est signé."
                    : "With the homeowner’s consent, Clara looks for another contractor. If UNPRO confirms the mismatch, you get a replacement appointment credit, even if no contract is signed."}
              </p>
              <Button
                asChild
                variant={buy ? "outline" : "default"}
                className="h-auto min-h-12 w-full whitespace-normal px-3 text-center"
              >
                <Link to={benefitUrl(kind, !fr)}>
                  {buy
                    ? fr
                      ? "Demander un rachat"
                      : "Request a buyback"
                    : fr
                      ? "Demander un remplacement"
                      : "Request a replacement"}
                </Link>
              </Button>
            </article>
          );
        })}
      </div>
      <h3 className="mt-5 text-xl font-bold">
        {fr
          ? "Deviens membre pour 96 ¢ par jour."
          : "Become a member for 96¢ a day."}
      </h3>
      <p className="my-2">
        {fr
          ? "350 $ + taxes, paiement unique pour 12 mois. Ton profil inclut la présence dans les recherches assistées par l’IA, le jumelage avec Clara et l’accès aux rendez-vous exclusifs."
          : "One payment of $350 CAD plus tax for 12 months. Your profile includes visibility in AI-assisted searches, matching with Clara and access to exclusive appointments."}
      </p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {fr
          ? "Programmes réservés aux profils UNPRO payés à 350 $ et actifs. Crédit accordé après validation du dossier. Une seule compensation par dossier, en crédits UNPRO non remboursables en argent. Aucun volume de rendez-vous garanti."
          : "Both programs require an active, paid $350 UNPRO profile. Credits are subject to review. One credit award per case, not redeemable for cash. No minimum number of appointments is guaranteed."}
      </p>
      <a
        className="mt-4 inline-block py-2 font-semibold underline"
        href="#contractor-profile-start"
      >
        {fr ? "Activer mon profil UNPRO" : "Activate my UNPRO profile"}
      </a>
    </section>
  );
}
