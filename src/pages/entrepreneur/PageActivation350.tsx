/**
 * UNPRO — Page d'activation Présence IA 350 $ pour entrepreneurs référés.
 * Route : /entrepreneurs/activation-350?ref=CODE
 *
 * Aucun paiement ici : le CTA mène au parcours canonique existant
 * (devis-personnalise → plan-personnalise → EntryActivation350Card →
 * create-checkout-session entry_activation_350 → webhook signé).
 * Le code ?ref est conservé dans l'URL à chaque étape et résolu côté serveur.
 */
import { ACTIVATION_DAILY_COPY } from "@/lib/copy/activationDaily";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Check, ArrowRight, ChevronDown, CalendarCheck, Minus, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { captureAttribution, trackReferralEvent } from "@/hooks/useReferralAttribution";
import { logFunnelEvent } from "@/lib/analytics/logFunnelEvent";
import ClaraConversationBox from "@/components/home-light/ClaraConversationBox";
import { GUARANTEE_COPY, isGuaranteeOfferParam } from "../../../supabase/functions/_shared/contractGuarantee";
import Entry350FastCheckout from "@/components/entrepreneur/Entry350FastCheckout";
import ActivationDailyPrice from "@/components/entrepreneur/ActivationDailyPrice";
import { ClaraWorkPanel } from "@/components/entrepreneur/ClaraContractorWorkspace";
import UnproLogo from "@/components/brand/UnproLogo";
import AuditVideoBlock from "@/components/audit-ia/AuditVideoBlock";
import { buildActivation350Links, normalizeRef } from "@/lib/activation350Links";
import WinterFreeCodeClaim from "@/components/entrepreneur/WinterFreeCodeClaim";
import PioneerOffer from "@/features/gold/PioneerOffer";
import { useLanguage } from "@/components/ui/LanguageToggle";

export const ACTIVATION_350_APPT_DISCLOSURE =
  "Profil + 12 mois de présence UNPRO.";

export const ACTIVATION_350_CLARA_OPENING =
  "Bonjour! Je peux regarder comment votre entreprise est présentée aux propriétaires et aux IA. Quel est le nom de votre entreprise ou son site Web?";

type Lang = "fr" | "en";

const COPY = {
  fr: {
    title: "Profil UNPRO — Présence IA 350 $ + taxes, paiement unique | UNPRO",
    description: "Le profil AIPP est un profil professionnel structuré qui aide les outils IA à comprendre votre entreprise. 12 mois de présence IA sur UNPRO, 350 $ + taxes, paiement unique.",
    eyebrow: "Entrepreneurs · Inscription",
    h1: "Votre entreprise est-elle bien comprise par les intelligences artificielles\u00a0?",
    intro: "Le profil AIPP est un profil professionnel structuré pour les recherches IA : il rassemble vos services, votre expertise, vos secteurs et vos preuves de confiance. Même si votre entreprise n'a pas besoin de clients supplémentaires, cette présence IA reste utile.",
    offerTitle: "Profil AIPP + 12 mois de présence IA sur UNPRO",
    price: "350 $",
    priceTerms: "+ taxes · paiement unique · 12 mois",
    included: ["Profil entreprise UNPRO complet", "12 mois de présence sur UNPRO", "Vos préférences : mandats voulus, exclusions et territoires desservis", "Couvre 12 mois, aucun renouvellement automatique"],
    afterLabel: "Après l'achat :",
    after: "vous confirmez votre métier et votre territoire, puis votre profil est activé dès la confirmation du paiement par Stripe. Aucun rendez-vous n'est inclus par défaut.",
    cta: "Activer mon profil AIPP — 350 $ + taxes",
    clara: "Parler à Clara",
    claraOpening: ACTIVATION_350_CLARA_OPENING,
    moreLead: "Vous désirez aussi des rendez-vous exclusifs\u00a0? C'est une option distincte, jamais incluse par défaut.",
    moreLink: "Voir les options",
    how: "Comment ça marche : Clara note vos types de travaux, vos secteurs et vos préférences. Les jumelages se font selon les demandes compatibles, votre disponibilité et votre admissibilité. Les rendez-vous dépendent de l'offre choisie et des demandes reçues ; l'offre exacte est affichée avant tout paiement.",
    examplesLabel: "Exemples de préférences",
    examples: ["« Des thermopompes centrales plutôt que des réparations »", "« De la peinture intérieure, seulement dans mon secteur »", "« De l'isolation d'entretoit »"],
    audit: "Voir mon audit IA gratuit",
    videoLabel: "Vidéo de présentation UNPRO",
    changeTitle: "Voici ce que 350 $ change pour votre entreprise",
    benefits: [
      {
        t: "Un profil clair, compris par l'IA",
        d: "Nous structurons vos services, spécialités, territoires et licences pour que les moteurs de recherche et les assistants IA, dont ChatGPT, comprennent mieux ce que vous faites.",
      },
      {
        t: "12 mois d'optimisation par UNPRO",
        d: "Nous optimisons et maintenons votre profil UNPRO pendant 12 mois pour mieux présenter votre entreprise aux propriétaires et aux outils IA.",
      },
      {
        t: "Considéré pour les jumelages exclusifs UNPRO",
        d: "Clara aide à rapprocher les propriétaires et les entrepreneurs selon le type de projet, les spécialités et le territoire. Admissibilité : licences requises (RBQ ou autres) vérifiées.",
      },
    ],
    commitLabel: "Notre engagement :",
    commit: "Votre profil professionnel UNPRO, optimisé et présent pendant 12 mois.",
    plusTax: "+ taxes",
    pioneerRates: "Tarifs réguliers Pionnier : 50 $/mois ou 500 $/an payé d’avance, avant taxes. Renouvellement seulement avec consentement explicite.",
    cta2: "Activer mon profil AIPP",
    disclosure: ACTIVATION_350_APPT_DISCLOSURE,
    detailsTitle: "Détails et conditions",
    details: [
      "Prochaine étape : confirmer votre entreprise, votre métier et votre territoire, puis paiement sécurisé par Stripe. Le profil est activé seulement après confirmation du paiement.",
      "Le paiement ne vérifie pas votre licence : la vérification RBQ (si requise) se fait séparément. Sans licence valide, le profil reste privé et n'est pas jumelé.",
      "ChatGPT, Google et les autres assistants sont des outils indépendants. UNPRO ne les contrôle pas et ne garantit ni classement, ni réponse, ni indexation de leur part.",
    ],
    guarantee: `Offre 10 contrats garantis : ${GUARANTEE_COPY.conditions} Aucun rendez-vous ni recommandation n'est garanti séparément.`,
    noGuarantee: "Aucun rendez-vous, recommandation ou résultat n'est garanti par l'activation.",
    rdvTitle: "Vous voulez des rendez-vous qualifiés exclusifs dès maintenant?",
    rdvText: "Découvrez les options pour votre métier et votre région. Prix et volume affichés avant tout paiement.",
    rdvLink: "Je veux aussi des rendez-vous exclusifs",
    heatPumps: "Thermopompes : des rendez-vous selon vos préférences",
    calendar: "Découvrir le calendrier intelligent UNPRO",
    sticky: "Activer mon profil AIPP · 350 $",
  },
  en: {
    title: "UNPRO profile — AI Presence $350 plus tax, one-time payment | UNPRO",
    description: "The AIPP profile is a structured professional profile that helps AI tools understand your business. 12 months of AI presence on UNPRO, $350 plus tax, one-time payment.",
    eyebrow: "Contractors · Sign-up",
    h1: "Do artificial intelligence tools really understand your business?",
    intro: "The AIPP profile is a professional profile structured for AI searches: it brings together your services, your expertise, your service areas and your proof of trust. Even if your business does not need more clients, this AI presence remains useful.",
    offerTitle: "AIPP profile + 12 months of AI presence on UNPRO",
    price: "$350",
    priceTerms: "plus tax · one-time payment · 12 months",
    included: ["Complete UNPRO business profile", "12 months of presence on UNPRO", "Your preferences: jobs you want, exclusions and areas served", "Covers 12 months, no automatic renewal"],
    afterLabel: "After purchase:",
    after: "you confirm your trade and your territory, then your profile is activated as soon as Stripe confirms the payment. No appointment is included by default.",
    cta: "Activate my AIPP profile — $350 plus tax",
    clara: "Talk to Clara",
    claraOpening: "Hello! I can look at how your business is presented to homeowners and AI tools. What is the name of your business or its website?",
    moreLead: "Would you also like exclusive appointments? That is a separate option, never included by default.",
    moreLink: "See the options",
    how: "How it works: Clara notes your types of work, your service areas and your preferences. Matches are made according to compatible requests, your availability and your eligibility. Appointments depend on the offer you choose and the requests received; the exact offer is shown before any payment.",
    examplesLabel: "Examples of preferences",
    examples: ["“Central heat pumps rather than repairs”", "“Interior painting, only in my area”", "“Attic insulation”"],
    audit: "See my free AI audit",
    videoLabel: "UNPRO presentation video",
    changeTitle: "Here is what $350 changes for your business",
    benefits: [
      {
        t: "A clear profile, understood by AI",
        d: "We structure your services, specialties, territories and licences so that search engines and AI assistants, including ChatGPT, better understand what you do.",
      },
      {
        t: "12 months of optimization by UNPRO",
        d: "We optimize and maintain your UNPRO profile for 12 months to better present your business to homeowners and AI tools.",
      },
      {
        t: "Considered for exclusive UNPRO matches",
        d: "Clara helps bring homeowners and contractors together based on project type, specialties and territory. Eligibility: required licences (RBQ or others) verified.",
      },
    ],
    commitLabel: "Our commitment:",
    commit: "Your UNPRO professional profile, optimized and present for 12 months.",
    plusTax: "plus tax",
    pioneerRates: "Regular Pioneer rates: $50/month or $500/year paid in advance, before tax. Renewal only with explicit consent.",
    cta2: "Activate my AIPP profile",
    disclosure: "Profile + 12 months of UNPRO presence.",
    detailsTitle: "Details and conditions",
    details: [
      "Next step: confirm your business, your trade and your territory, then secure payment through Stripe. The profile is activated only after the payment is confirmed.",
      "Payment does not verify your licence: RBQ verification (if required) is done separately. Without a valid licence, the profile stays private and is not matched.",
      "ChatGPT, Google and other assistants are independent tools. UNPRO does not control them and does not guarantee any ranking, answer or indexing by them.",
    ],
    guarantee: "10 guaranteed contracts offer: 10 contracts accepted by you and your clients within 12 months. At term, $35 refunded per missing contract. No appointment or recommendation is guaranteed separately.",
    noGuarantee: "No appointment, recommendation or result is guaranteed by the activation.",
    rdvTitle: "Want exclusive qualified appointments right now?",
    rdvText: "Discover the options for your trade and your region. Price and volume shown before any payment.",
    rdvLink: "I also want exclusive appointments",
    heatPumps: "Heat pumps: appointments based on your preferences",
    calendar: "Discover the UNPRO smart calendar",
    sticky: "Activate my AIPP profile · $350",
  },
} as const;

/** `?lang=` explicite d'abord, sinon la langue du site. */
function urlLang(sp: URLSearchParams): Lang | null {
  const v = (sp.get("lang") || "").toLowerCase();
  return v.startsWith("en") ? "en" : v.startsWith("fr") ? "fr" : null;
}

export default function PageActivation350() {
  const [sp] = useSearchParams();
  const { lang: siteLang, setLang } = useLanguage();
  const explicitLang = urlLang(sp);
  const lang: Lang = explicitLang ?? siteLang;
  const c = COPY[lang];
  const ref = normalizeRef(sp.get("ref"));
  const links = useMemo(() => {
    const base = buildActivation350Links(sp);
    // La langue demandée dans l'URL suit l'entrepreneur sur chaque lien sortant.
    const keep = (u: string) => (explicitLang && !/[?&]lang=/.test(u) ? `${u}${u.includes("?") ? "&" : "?"}lang=${explicitLang}` : u);
    return { activate: keep(base.activate), more: keep(base.more), audit: keep(base.audit) };
  }, [sp, explicitLang]);
  const [chatOpen, setChatOpen] = useState(false);
  const reviewOpen = sp.get("activate") === "1";
  const guarantee = isGuaranteeOfferParam(sp.get("offre"));

  // Les blocs intégrés (récapitulatif, Clara, offre Pionnier) lisent la langue du site.
  useEffect(() => {
    if (explicitLang && explicitLang !== siteLang) setLang(explicitLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [explicitLang, siteLang]);

  useEffect(() => {
    if (reviewOpen) requestAnimationFrame(() => document.getElementById("inscription")?.scrollIntoView({ block: "start" }));
  }, [reviewOpen]);

  useEffect(() => {
    captureAttribution(sp);
    void logFunnelEvent({ event_type: "activation_page_viewed", metadata: { ref, surface: "activation_350" } });
    if (ref) void trackReferralEvent("landing_view", ref, { role: "contractor", targetType: "activation_350" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onActivate = () => void logFunnelEvent({ event_type: "activation_cta_clicked", metadata: { ref, surface: "activation_350" } });
  const ctaCls =
    "flex min-h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-primary px-5 py-3 text-center font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none";

  return (
    <main className="home-light activation-clara-page min-h-screen bg-background pb-28 text-foreground sm:pb-10">
      <Helmet>
        <html lang={lang === "en" ? "en-CA" : "fr-CA"} />
        <title>{c.title}</title>
        <meta name="description" content={`${c.description} ${ACTIVATION_DAILY_COPY[lang].seo}`} />
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mx-auto w-full max-w-xl px-4 pt-4 sm:pt-6">
        <UnproLogo size={110} variant="primary" animated={false} />

        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-primary">{c.eyebrow}</p>
        <h1 className="mt-2 text-[2rem] font-bold leading-[1.1] sm:text-4xl">{c.h1}</h1>
        <p className="mt-3 text-base text-muted-foreground">{c.intro}</p>

        <div className="mt-5 rounded-[28px] border border-border bg-card p-5" data-testid="activation-350-offer">
          <ActivationDailyPrice lang={lang} size="hero" headingAs="h2" className="mb-4" />
          <p className="text-lg font-semibold">{c.offerTitle}</p>
          <p className="mt-1 text-3xl font-semibold">{c.price} <span className="text-base font-normal text-muted-foreground">{c.priceTerms}</span></p>
          <ul className="mt-4 space-y-2 text-sm">
            {c.included.map((x) => (
              <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />{x}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">
            <strong className="text-foreground">{c.afterLabel}</strong> {c.after}
          </p>
          <div className="mt-5 space-y-3">
            <Link to={links.activate} onClick={onActivate} className={ctaCls} data-testid="activation-350-cta">
              {c.cta} <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Button type="button" variant="outline" className="min-h-11 w-full rounded-[18px]" aria-expanded={chatOpen} aria-controls="activation-clara-chat" onClick={() => setChatOpen((o) => !o)}>
              {chatOpen ? <Minus className="h-4 w-4" aria-hidden /> : <MessageCircle className="h-4 w-4" aria-hidden />} {c.clara}
            </Button>
          </div>
        </div>

        {!guarantee && !reviewOpen && <PioneerOffer language={lang} />}
        <p className="mt-4 text-sm text-muted-foreground">
          {c.moreLead} <Link to={links.more} className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{c.moreLink}</Link>
        </p>

        <p className="mt-4 text-sm text-muted-foreground">{c.how}</p>
        <ul className="mt-3 space-y-1 text-sm text-muted-foreground" aria-label={c.examplesLabel}>
          {c.examples.map((x) => <li key={x}>{x}</li>)}
        </ul>

        {(sp.get("code") || "").toUpperCase().startsWith("HIVER-") || sp.get("offre") === "hiver" ? <WinterFreeCodeClaim initialCode={sp.get("code")} /> : null}

        {reviewOpen && <div id="inscription" className="scroll-mt-4"><Entry350FastCheckout query={sp} /></div>}
        {sp.get("checkout") === "success" && <div className="mt-4"><ClaraWorkPanel fr={lang === "fr"} returnedFromCheckout /></div>}

        <div id="activation-clara-chat" className="activation-clara-chat mt-4" hidden={!chatOpen}>
          <ClaraConversationBox
            forcedAudience="contractor"
            contractorOpening={c.claraOpening}
            heading={c.clara}
          />
        </div>

        <Link to={links.audit} className="mt-4 flex min-h-11 w-full items-center justify-center rounded-[18px] border border-border px-5 py-3 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {c.audit}
        </Link>
      </div>

      <div className="mt-6" aria-label={c.videoLabel}>
        <AuditVideoBlock />
      </div>

      <div className="mx-auto w-full max-w-xl px-4">
        <section aria-labelledby="change" className="mt-4 rounded-[28px] border border-border bg-card p-5 sm:p-6">
          <h2 id="change" className="text-xl font-semibold">{c.changeTitle}</h2>
          <ul className="mt-5 space-y-4">
            {c.benefits.map((b) => (
              <li key={b.t} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10"><Check className="h-4 w-4 text-primary" aria-hidden /></span>
                <span><span className="block font-semibold">{b.t}</span><span className="mt-1 block text-sm text-muted-foreground">{b.d}</span></span>
              </li>
            ))}
          </ul>

          <p className="mt-5 rounded-2xl bg-muted p-4 text-sm">
            <strong>{c.commitLabel}</strong> {c.commit}
          </p>

          <div className="mt-5 border-t border-border pt-5">
            <p className="text-3xl font-semibold">{c.price} <span className="text-base font-normal text-muted-foreground">{c.plusTax}</span></p>
            <p className="mt-2 text-sm text-muted-foreground">{c.pioneerRates}</p>
          </div>

          <Link to={links.activate} onClick={onActivate} className={`mt-5 ${ctaCls}`}>
            {c.cta2} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <p className="mt-3 text-sm text-muted-foreground" data-testid="activation-350-appointments">{c.disclosure}</p>

          <details className="group mt-4 rounded-2xl border border-border px-4 py-3 text-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {c.detailsTitle} <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">
              {c.details.map((x) => <li key={x}>{x}</li>)}
              <li>{guarantee ? c.guarantee : c.noGuarantee}</li>
            </ul>
          </details>
        </section>

        <section aria-labelledby="rdv" className="mt-6 rounded-[28px] border border-border bg-card p-5 sm:p-6">
          <h2 id="rdv" className="flex items-center gap-2 text-lg font-semibold"><CalendarCheck className="h-5 w-5 text-primary" aria-hidden />{c.rdvTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{c.rdvText}</p>
          <Link to={links.more} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="activation-350-more">
            {c.rdvLink} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link to="/entrepreneurs/thermopompes" className="mt-2 block text-sm text-muted-foreground underline-offset-4 hover:underline">{c.heatPumps}</Link>
          <Link to="/calendrier-intelligent" className="mt-2 block text-sm text-muted-foreground underline-offset-4 hover:underline" data-testid="activation-350-calendar">
            {c.calendar}
          </Link>
        </section>

      </div>

      {/* Barre collante masquée pendant le récapitulatif : le choix Lancement/Fondateur y porte son propre bouton et son prix. */}
      {!reviewOpen && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 backdrop-blur sm:hidden" data-testid="activation-350-sticky">
          <Link to={links.activate} onClick={onActivate} className={ctaCls}>
            {c.sticky}
          </Link>
        </div>
      )}
    </main>
  );
}
