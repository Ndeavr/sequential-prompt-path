import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogClose } from "@/components/ui/dialog";
import { localContractGuidesFor } from "@/data/localContracts";
import { Link, useLocation } from "react-router-dom";
import { contractorProfileEntryPath } from "@/lib/contractorProfileEntry";
import { campaignLink } from "@/lib/contractorCampaignLinks";
import { FREE_PORTFOLIO_PATH } from "@/lib/portfolio/freePortfolio";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { useCallback } from "react";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { buildCommissionClaraLink } from "@/lib/commissionPartnershipIntake";
import HeroV2 from "@/components/entrepreneur-landing/v2/HeroV2";

import { activationDailyCopy } from "@/lib/copy/activationDaily";

const PageEntrepreneursLanding = () => {
  const { search } = useLocation();
  const { lang } = useLanguage();
  const fr = lang === "fr";
  const daily = activationDailyCopy(lang);
  const trackCta = useCallback((ctaKey: string, section: string) => {
    supabase
      .from("entrepreneur_cta_events")
      .insert({
        visitor_id: crypto.randomUUID(),
        cta_key: ctaKey,
        page_section: section,
      })
      .then(() => {});
  }, []);

  return (
    <>
      <Helmet>
        <title>{fr ? "Entrepreneurs | Présence IA UNPRO pour un an — 350 $" : "Contractors | One year of UNPRO AI presence — $350 CAD"}</title>
        <meta
          name="description"
          content={fr ? "Votre fiche IA UNPRO et votre agenda connecté pour un an. Paiement unique de 350 $ plus taxes. Plans de rendez-vous garantis en option." : "Get an AI-ready UNPRO profile and connected calendar for one year. One payment of $350 CAD plus tax. Guaranteed appointment plans sold separately."}
        />
        <link rel="canonical" href="https://unpro.ca/entrepreneurs" />
      </Helmet>

      <div className="alex-immersive min-h-screen bg-background text-foreground">
        <HeroV2 onTrackCta={trackCta}>
          <section className="mx-auto mt-6 max-w-lg rounded-3xl border border-primary/30 bg-card p-5 text-card-foreground" data-testid="entrepreneurs-activation-top">
            <h2 className="text-lg font-semibold">{fr ? "Profil et présence IA sur UNPRO pendant 12 mois" : "Business profile and 12 months of AI presence on UNPRO"}</h2>
            <p className="my-3 flex flex-wrap items-baseline justify-center gap-x-2 font-bold tracking-tight">
              <span className="text-6xl">{fr ? "96 ¢" : "96¢"}</span>
              <span className="whitespace-nowrap text-2xl">{fr ? "par jour" : "a day"}</span>
            </p>
            <p className="text-lg font-semibold">{fr ? "Paiement unique de 350 $ plus taxes pour un an" : "One payment of $350 CAD plus tax for one year"}</p>
            <p className="mt-1 text-sm text-muted-foreground">{fr ? "Équivalent quotidien arrondi sur 365 jours." : "Rounded daily equivalent over 365 days."}</p>
            <Button type="submit" form="contractor-profile-start" value="top" className="mt-5 h-auto min-h-12 w-full whitespace-normal px-3 py-3">{fr ? "Créer mon profil UNPRO" : "Create my UNPRO profile"}</Button>
            <p className="mt-3 text-sm">{fr ? "Aucun renouvellement automatique. Plans de rendez-vous garantis vendus séparément." : "No automatic renewal. Guaranteed appointment plans sold separately."}</p>
          </section>
        </HeroV2>
        <section className="mx-auto max-w-4xl px-5 pb-10">
          <h2 className="text-2xl font-bold">{fr ? "Ce qui est inclus" : "What’s included"}</h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            {(fr ? [
              ["Votre fiche professionnelle intelligente", "Présentez vos spécialités, votre territoire et vos réalisations. Les données structurées JSON-LD aident les moteurs de recherche et de réponse à comprendre votre fiche (SEO et AEO)."],
              ["Votre présence dans Réno-Bulles", "Clara peut vous recommander aux propriétaires dont le projet correspond à vos services et à votre territoire."],
              ["Encore en train de courir après des leads souvent partagés avec vos concurrents?", "Avec UNPRO, inversez les rôles. C’est le client qui souhaite vous rencontrer. Clara qualifie son projet, évalue votre score de compatibilité et réserve un rendez-vous exclusif directement dans votre agenda, selon vos disponibilités et vos déplacements."],
              ["Votre vitrine évolutive", "Ajoutez des photos, des vidéos, de nouveaux services et vos dernières réalisations tout au long de l’année."],
              ["Accès prioritaire aux plans de rendez-vous garantis", "Confiez-nous une partie de votre prospection grâce à un plan adapté à vos objectifs, à votre capacité et à votre territoire."]
            ] : [
              ["Your AI-ready business profile", "Showcase your specialties, service area and work. Structured JSON-LD data helps search and answer engines understand your profile (SEO and AEO)."],
              ["Matching through Réno-Bulles", "Clara can recommend your business to homeowners whose projects match your services and location."],
              ["Still chasing leads that are often shared with your competitors?", "With UNPRO, homeowners choose to meet you. Clara qualifies the project, calculates your match score and books an exclusive appointment directly in your calendar, taking your availability and travel time into account."],
              ["A portfolio that grows with you", "Add photos, videos, new services and completed projects throughout the year."],
              ["Priority access to guaranteed appointment plans", "Let us handle part of your prospecting with a plan tailored to your goals, capacity and service area."]
            ]).map(([title, body], index) => (
              <div key={title} className="rounded-2xl border border-primary/20 p-5 last:sm:col-span-2">
                <dt className="text-lg font-semibold">{title}</dt>
                <dd className="mt-2 leading-relaxed text-muted-foreground">{body}{index === 2 && <AppointmentDetails fr={fr} />}</dd>
              </div>
            ))}
          </dl>
          <p className="my-4 text-sm">{fr ? "Avec l’activation à 350 $, vous pouvez recevoir des rendez-vous, mais aucun n’est garanti. Les plans sont vendus séparément. Vous connaissez le tarif, le nombre de rendez-vous garantis et les conditions avant tout engagement." : "You can receive appointments with the $350 activation, but none are guaranteed. Plans are sold separately. You’ll see the price, guaranteed appointment count and terms before you commit."}</p>
          <h2 className="mt-8 text-2xl font-bold">{fr ? "Et si votre prochain rendez-vous se réservait pendant que vous êtes sur un chantier?" : "What if your next appointment came in while you were on the job?"}</h2>
          <p className="my-4">{fr ? "Cinq, dix ou vingt nouveaux clients à rencontrer par mois? Des plages à combler près de chez vous ou des vacances à prévoir? Clara s’adapte à votre horaire. Nos plans sur mesure de rendez-vous exclusifs et garantis vous aident à réduire le temps consacré à la prospection." : "Looking to meet five, ten or twenty new customers a month? Filling gaps close to home or planning a vacation? Clara adapts to your schedule. Our custom plans for guaranteed, exclusive appointments help you spend less time prospecting."}</p>
          <Button asChild className="h-auto min-h-12 max-w-full whitespace-normal"><Link to={fr ? "/croissance" : "/en/croissance"}>{fr ? "Découvrir les plans sur mesure" : "Explore custom plans"}</Link></Button>
          <h2 className="mt-10 text-2xl font-bold">{fr ? "Vous préférez une formule 100 % à commission?" : "Prefer a commission-only partnership?"}</h2>
          <p className="my-4">{fr ? "Votre succès devient le nôtre. Selon votre admissibilité, nous pouvons convenir par écrit d’un partenariat basé sur les contrats que vous décrochez, adapté à votre secteur et à votre territoire." : "When you succeed, so do we. Eligible businesses can arrange a written partnership based on the contracts they win, tailored to their trade and service area."}</p>
          <a className="inline-block py-3 font-semibold underline" href="tel:+14503286776">{fr ? "Parler à un conseiller" : "Talk to an advisor"} · 450-328-6776</a>
          <p className="mt-3 text-base text-muted-foreground">{fr ? "Professions réglementées : inscription et demande d’information sous examen. Aucune recommandation rémunérée avant autorisation et vérification appropriées." : "Regulated professions: registration and information requests subject to review. No paid recommendation before appropriate authorization and verification."}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={contractorProfileEntryPath(search, lang)}>{fr ? "Activer ma présence IA — 350 $" : "Activate my AI presence — $350"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={FREE_PORTFOLIO_PATH} onClick={() => trackCta("free_portfolio", "registration")}>{fr ? "Publiez vos réalisations gratuitement" : "Publish your projects for free"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center" data-testid="entrepreneurs-scan-ia-link"><Link to={fr ? "/scan-ia" : "/scan-ia?lang=en"}>{fr ? "Analyse gratuite : comment Clara présenterait votre entreprise" : "Free analysis: how Clara would present your business"}</Link></Button>

          </div>
        </section>
        <section className="mx-auto max-w-4xl px-5 pb-10">
          <h2 className="text-2xl font-semibold">{fr ? "Développer votre clientèle au Québec" : "Grow your client base in Quebec"}</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={fr ? "/plus-de-contrats" : "/en/more-contracts"}>{fr ? "Trouver plus de contrats" : "Find more contracts"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={fr ? "/croissance" : "/en/croissance"}>{fr ? "Calculer mes besoins en rendez-vous" : "Calculate my appointment needs"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={fr ? "/alternatives/google-ads" : "/en/alternatives/google-ads"}>{fr ? "Alternative à Google Ads" : "Google Ads alternative"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={fr ? "/alternatives/meta-ads" : "/en/alternatives/meta-ads"}>{fr ? "Alternative à Meta Ads" : "Meta Ads alternative"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={fr ? "/alternatives/agence-marketing" : "/en/alternatives/marketing-agency"}>{fr ? "Trouver des clients sans agence" : "Get clients without an agency"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={fr ? "/alternatives/achat-de-leads" : "/en/alternatives/buying-leads"}>{fr ? "Trouver des contrats sans acheter de leads" : "Get jobs without buying leads"}</Link></Button>
            <Button asChild variant="outline" className="h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={fr ? "/alternatives/representant-commercial" : "/en/alternatives/sales-rep"}>{fr ? "Prise de rendez-vous sans représentant" : "Appointment setting without a sales rep"}</Link></Button>
          </div>
          <h3 className="mt-8 text-lg font-semibold">{fr ? "Guides locaux : trouver des contrats maintenant" : "Local guides: find jobs now"}</h3>
          <nav aria-label={fr ? "Guides locaux" : "Local guides"} className="mt-2 flex flex-wrap gap-x-5">
            {localContractGuidesFor(fr ? "fr" : "en").map(guide => <Link key={guide.path} to={guide.path} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{guide.navLabel}</Link>)}
          </nav>
        </section>
        <section className="mx-auto max-w-4xl px-5 pb-10" aria-labelledby="commission-faq">
          <h2 id="commission-faq" className="text-2xl font-semibold">{fr ? "Questions fréquentes" : "Frequently asked questions"}</h2>
          <details className="mt-4 rounded-2xl border border-border bg-card px-5 py-4" data-testid="entrepreneurs-activation-faq">
            <summary className="cursor-pointer text-base font-semibold">{daily.faqQuestion}</summary>
            <p className="mt-3 text-base text-muted-foreground">{daily.faqAnswer}</p>
          </details>
          <details className="mt-4 rounded-2xl border border-border bg-card px-5 py-4">
            <summary className="cursor-pointer text-base font-semibold">{fr ? "Est-ce qu’UNPRO fonctionne aussi à commission?" : "Does UNPRO also work on commission?"}</summary>
            <p className="mt-3 text-base text-muted-foreground">{fr ? "Oui. UNPRO peut fonctionner à 100 % à commission selon une entente personnalisée. Le taux fixe ou variable, le territoire, l’exclusivité éventuelle et les modalités sont convenus par écrit avant tout engagement. Prenez rendez-vous pour discuter de la formule adaptée à votre entreprise." : "Yes. UNPRO can work on a 100% commission basis under a custom agreement. The fixed or variable rate, the territory, any exclusivity and the terms are agreed in writing before any commitment. Book an appointment to discuss the right formula for your business."}</p>
            <Button asChild variant="outline" className="mt-4 h-auto min-h-12 max-w-full whitespace-normal text-center"><Link to={buildCommissionClaraLink(fr)} onClick={() => trackCta("commission_partnership", "faq")}>{fr ? "Prendre rendez-vous pour en discuter" : "Book an appointment to discuss it"}</Link></Button>
            <Link to={fr ? "/commission" : "/en/commission"} className="mt-3 block text-sm font-semibold text-primary underline underline-offset-4">{fr ? "En savoir plus sur la formule 100 % à la commission" : "Learn more about the 100% commission formula"}</Link>
          </details>
        </section>
        <section className="mx-auto max-w-4xl px-5 pb-10">
          <h2 className="text-2xl font-semibold">{fr ? "100 millions $ : notre objectif d’économies partagées" : "$100 million: our shared savings objective"}</h2>
          <p className="mt-3 text-muted-foreground">{fr ? "Moins de soumissions et de déplacements pour rien. Plus de temps pour les bons mandats. Des coûts réduits dont les propriétaires peuvent aussi profiter. Voilà la vision qui nous rassemble." : "Fewer wasted quotes and trips. More time for the right jobs. Lower costs that homeowners can benefit from too. That is our shared vision."}</p>
          <Link to={fr ? "/vision" : "/en/vision"} className="mt-4 inline-block font-semibold text-primary underline">{fr ? "Découvre notre objectif de 100 millions $" : "Explore our $100 million objective"}</Link>
        </section>
        <div className="mx-auto max-w-4xl px-5 pb-12">
          <Link className="mb-4 block rounded-xl border p-4 font-bold" to={fr ? "/performance" : "/en/performance"}>{fr ? "UNPRO Performance — Pilote de 12 entrepreneurs" : "UNPRO Performance — 12-contractor pilot"} →</Link>
          <Link
            to={campaignLink("/entrepreneurs/rendez-vous-intelligents", search)}
            className="group flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] px-5 py-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span>{fr ? "Voir comment Clara peut organiser un rendez-vous" : "See how Clara could arrange an appointment"}</span>
            <span aria-hidden="true" className="text-primary transition-transform group-hover:translate-x-1">→</span>
          </Link>
        </div>

      </div>
    </>
  );
};

export default PageEntrepreneursLanding;

function AppointmentDetails({ fr }: { fr: boolean }) {
  const question = fr ? "Qu’est-ce qu’un rendez-vous UNPRO?" : "What is a UNPRO appointment?";
  const terms = fr
    ? "Avec l’activation à 350 $, vous pouvez recevoir des rendez-vous, mais aucun rendez-vous n’est garanti. Vous voulez des rendez-vous garantis? Faites part de vos objectifs à Clara. Elle peut vous bâtir un plan sur mesure, offert séparément."
    : "With the $350 activation, you can receive appointments, but no minimum is guaranteed. Want guaranteed appointments? Tell Clara your goals. She can build a custom plan for you, available separately.";
  return (
    <>
      <ul className="mt-4 space-y-1 text-foreground">
        {(fr ? ["Un propriétaire sérieux", "Un projet qui correspond à votre expertise", "Une demande de soumission", "Un rendez-vous confirmé et exclusif"] :
          ["A homeowner ready to meet", "A project that fits your expertise", "A request for a quote", "A confirmed, exclusive appointment"]).map(item =>
          <li key={item} className="flex gap-2"><span aria-hidden="true" className="text-emerald-400">✓</span>{item}</li>)}
      </ul>
      <p className="mt-4 font-semibold text-foreground">{fr ? "Moins de prospection. Plus de temps pour signer des contrats." : "Less time chasing leads. More time closing deals."}</p>
      <Dialog>
        <DialogTrigger className="my-2 min-h-12 text-left font-semibold text-primary underline underline-offset-4">{question} ⓘ</DialogTrigger>
        <DialogContent className="max-h-[85dvh] w-[92vw] max-w-md overflow-y-auto rounded-3xl border-white/20 bg-slate-950/90 p-6 text-white shadow-2xl backdrop-blur-xl">
          <DialogTitle className="pr-7 leading-snug">{question}</DialogTitle>
          <DialogDescription className="text-base text-slate-100">{fr ? "Un propriétaire vous a choisi et a confirmé une heure pour vous rencontrer, discuter de ses travaux et obtenir votre soumission." : "A homeowner has chosen you and confirmed a time to meet, discuss the project and get your quote."}</DialogDescription>
          <div className="space-y-3 text-sm leading-relaxed text-slate-200">
            <p>{fr ? "Clara précise les travaux, le budget et les délais avec le propriétaire. Le score de compatibilité indique dans quelle mesure le projet correspond à vos spécialités et à votre territoire." : "Clara asks about the work, budget and timeline. The match score shows how closely the project fits your specialties and service area."}</p>
            <p>{fr ? "Clara propose des heures qui conviennent aux deux parties en tenant compte de vos déplacements. Le propriétaire choisit son créneau." : "Clara suggests times that work for both of you, allowing for travel. The homeowner picks a time."}</p>
            <p>{fr ? "Ce rendez-vous vous est réservé. Le propriétaire reste libre de consulter d’autres entrepreneurs. Aucun contrat n’est garanti." : "The appointment is yours alone. The homeowner can still consult other contractors. A signed contract is never guaranteed."}</p>
            <p className="border-t border-white/20 pt-3">{terms}</p>
            <p className="italic">{fr ? "Exemple d’objectif à donner à Clara — « J’aimerais rencontrer 5 propriétaires par mois à Laval pour des travaux de peinture intérieure, de préférence le matin. »" : "Example goal for Clara — “I’d like to meet 5 homeowners a month in Laval for interior painting projects, preferably in the morning.”"}</p>
          </div>
          <DialogClose className="min-h-12 rounded-xl bg-white/15 font-semibold hover:bg-white/25">{fr ? "Fermer" : "Close"}</DialogClose>
        </DialogContent>
      </Dialog>
      <p className="text-sm">{terms}</p>
    </>
  );
}
