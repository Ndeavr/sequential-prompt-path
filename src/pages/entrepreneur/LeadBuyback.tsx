import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, MapPin, Wrench } from "lucide-react";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { Button } from "@/components/ui/button";
import { benefitUrl } from "@/lib/benefitIntent";
import { contractorProfileEntryPath } from "@/lib/contractorProfileEntry";

export default function LeadBuyback() {
  const { lang } = useLanguage();
  const { search } = useLocation();
  const fr = lang === "fr";
  const title = fr ? "On achète vos leads !" : "We buy your leads!";
  const description = fr
    ? "Un projet trop loin ou hors de votre spécialité ? Avec l’accord du propriétaire, confiez-le à Clara pour obtenir des crédits UNPRO après validation."
    : "Too far away or outside your specialty? With the homeowner’s permission, send the project to Clara for UNPRO credits after review.";

  return (
    <main className="mx-auto max-w-2xl px-4 pb-36 pt-8 sm:pt-16">
      <Helmet>
        <title>{title} | UNPRO</title>
        <meta name="description" content={description} />
        <link rel="canonical" href="https://unpro.ca/on-achete-vos-leads" />
      </Helmet>
      <section className="rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 to-card p-5 sm:p-9">
        <div className="flex flex-wrap gap-3 text-sm font-semibold">
          <span className="inline-flex items-center gap-1"><MapPin size={17} aria-hidden />{fr ? "Trop loin ?" : "Too far away?"}</span>
          <span className="inline-flex items-center gap-1"><Wrench size={17} aria-hidden />{fr ? "Pas votre spécialité ?" : "Outside your specialty?"}</span>
        </div>
        <h1 className="my-5 text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        <p className="text-lg leading-snug">{fr
          ? "Votre site Web, Facebook, le bouche-à-oreille… Peu importe d’où vient la demande. Avec l’accord du propriétaire, confiez le projet à Clara."
          : "Your website, Facebook, a referral… Wherever the lead came from, you can send it to Clara with the homeowner’s permission."}</p>
        <p className="my-4">{fr
          ? "Clara évalue le projet selon le service et le marché local. Après validation, vous recevez des crédits UNPRO non échangeables en argent."
          : "Clara assesses the project based on the service and local market. Once approved, you receive UNPRO credits with no cash value."}</p>
        <Button asChild className="min-h-12 w-full">
          <Link to={benefitUrl("buyback", !fr)}>{fr ? "Demander un rachat" : "Request a buyback"}<ArrowRight aria-hidden className="ml-2 size-5" /></Link>
        </Button>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{fr
          ? "Réservé aux profils actifs payés à 350 $ + taxes pour 12 mois. Un seul crédit par dossier. Aucun rendez-vous garanti."
          : "Requires an active paid profile ($350 CAD plus tax for 12 months). One credit award per case. No guaranteed appointments."}</p>
        <Link className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4" to={contractorProfileEntryPath(search, lang)}>
          {fr ? "Activer mon profil UNPRO" : "Activate my UNPRO profile"}
        </Link>
      </section>
    </main>
  );
}
