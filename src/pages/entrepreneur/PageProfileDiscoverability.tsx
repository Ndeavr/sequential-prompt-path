import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Building2, MapPin, RotateCcw, Search, MessageSquare, Network, ShieldCheck, Image as ImageIcon } from "lucide-react";
import UnproLogo from "@/components/brand/UnproLogo";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { campaignLink } from "@/lib/contractorCampaignLinks";
import { OFFER_350 } from "@/lib/copy/offer350";
import "./ProfileDiscoverability.css";

export const PROFILE_DISCOVERABILITY_FR = "/entrepreneurs/pourquoi-un-profil";
export const PROFILE_DISCOVERABILITY_EN = "/en/contractors/why-a-profile";

const copy = {
  fr: {
    title: "Demain, c’est déjà aujourd’hui.",
    metaTitle: "À quoi sert ton profil UNPRO? SEO, AEO et GEO | UNPRO",
    description: "Un profil professionnel structuré pour aider ton entreprise à être comprise et découverte sur le Web, dans les recherches et par les IA.",
    eyebrow: "Ta présence numérique à l’ère de l’IA",
    yesterday: "Hier, il fallait être dans les Pages Jaunes. Aujourd’hui, il faut être sur Google.",
    now: "Maintenant, tes futurs clients posent aussi des questions à l’intelligence artificielle. Ton entreprise est-elle prête à être découverte?",
    cta: "Créer mon profil",
    audit: "Faire mon audit IA",
    demo: "Illustration · profil fictif",
    company: "Entreprise de rénovation",
    trade: "Rénovation résidentielle",
    skills: "Services spécialisés",
    services: "Peinture · Rénovation · Finition",
    location: "Territoires desservis",
    territory: "Montréal · Laval",
    qualifications: "Qualifications",
    qualificationsValue: "À renseigner et à vérifier",
    portfolio: "Réalisations",
    portfolioValue: "Photos et projets",
    network: "Une présence conçue pour être comprise.",
    note: "Illustration des modes de recherche, sans connexion directe ni diffusion automatique vers les services externes.",
    replay: "Revoir l’animation",
    skip: "Afficher le profil complet",
    why: "À quoi sert ton profil UNPRO?",
    whyText: "Une page publique qui présente ton expertise et organise les renseignements sur ton entreprise. Un profil structuré aide les moteurs et les systèmes d’IA à comprendre plus facilement tes services et les endroits où tu travailles.",
    pillars: [
      ["SEO", "Être trouvé", "Des informations claires et des pages accessibles aux moteurs de recherche."],
      ["AEO", "Être compris", "Des réponses précises sur tes spécialités, tes services et ton territoire."],
      ["GEO", "Être découvrable", "Des informations cohérentes qui peuvent aider les systèmes d’IA à identifier ton expertise."]
    ],
    clarityTitle: "Et Clara?",
    clarity: "Clara utilise ton profil au sein d’UNPRO pour mieux comprendre tes services et identifier les clients compatibles. C’est différent du référencement externe.",
    limit: "Google, ChatGPT, Gemini, Claude et Perplexity déterminent eux-mêmes leurs résultats. UNPRO ne garantit ni indexation, ni position, ni mention ou recommandation dans ces services.",
    price: "350 $",
    priceSuffix: "+ taxes · paiement unique",
    offer: "Ton profil et 12 mois de présence IA sur UNPRO.",
    terms: "Publication après les vérifications requises. Aucun rendez-vous inclus par défaut; les modalités de rendez-vous sont établies dans une offre distincte avant paiement.",
    guide: "Lire le guide sur la recherche par l’IA",
    home: "Entrepreneurs",
    faqTitle: "Questions fréquentes",
    faq: [
      ["Ai-je besoin d’un site Web?", "Le profil UNPRO complète ta présence numérique, que tu aies déjà un site ou non."],
      ["Mon profil sera-t-il recommandé par ChatGPT ou Gemini?", "UNPRO structure les renseignements de ton entreprise pour faciliter leur compréhension. Les services externes choisissent toutefois leurs propres résultats."],
      ["Que comprend l’activation?", "Le paiement unique comprend le profil et 12 mois de présence IA sur UNPRO. Les rendez-vous relèvent d’une offre distincte confirmée avant paiement."]
    ],
  },
  en: {
    title: "Tomorrow is already here.",
    metaTitle: "Why create a UNPRO profile? SEO, AEO & GEO | UNPRO",
    description: "A structured professional profile designed to make your business easier to understand and discover across web search and AI-powered search.",
    eyebrow: "Your digital presence in the age of AI",
    yesterday: "Yesterday, you needed to be in the Yellow Pages. Today, you need to be on Google.",
    now: "Now, your future customers also ask artificial intelligence for help. Is your business ready to be discovered?",
    cta: "Create my profile",
    audit: "Get my AI audit",
    demo: "Illustration · fictional profile",
    company: "Home renovation company",
    trade: "Residential renovation",
    skills: "Specialized services",
    services: "Painting · Renovation · Finishing",
    location: "Service areas",
    territory: "Montréal · Laval",
    qualifications: "Qualifications",
    qualificationsValue: "To be provided and verified",
    portfolio: "Projects",
    portfolioValue: "Photos and past work",
    network: "A presence designed to be understood.",
    note: "Illustration of search methods, not a direct connection to or automatic distribution through external services.",
    replay: "Replay animation",
    skip: "Show the completed profile",
    why: "What does your UNPRO profile do?",
    whyText: "A public page that presents your expertise and organizes your business information. A structured profile helps search engines and AI systems understand your services and where you work.",
    pillars: [
      ["SEO", "Be found", "Clear information and pages accessible to search engines."],
      ["AEO", "Be understood", "Precise answers about your specialties, services and service area."],
      ["GEO", "Be discoverable", "Consistent information that can help AI systems identify your expertise."]
    ],
    clarityTitle: "What about Clara?",
    clarity: "Clara uses your profile within UNPRO to understand your services and identify compatible customers. That is separate from external search.",
    limit: "Google, ChatGPT, Gemini, Claude and Perplexity determine their own results. UNPRO does not guarantee indexing, ranking, mentions or recommendations in those services.",
    price: "CAD $350",
    priceSuffix: "+ applicable taxes · one-time payment",
    offer: "Your profile and 12 months of AI presence on UNPRO.",
    terms: "Publication follows the required verification. No appointments included by default; appointment terms are set out in a separate offer before payment.",
    guide: "Read the AI search guide (in French)",
    home: "Contractors",
    faqTitle: "Frequently asked questions",
    faq: [
      ["Do I need a website?", "A UNPRO profile complements your digital presence whether or not you already have a website."],
      ["Will ChatGPT or Gemini recommend my profile?", "UNPRO structures your company information to make it easier to understand. External services determine their own results."],
      ["What does activation include?", "The one-time payment includes your profile and 12 months of AI presence on UNPRO. Appointments require a separate offer confirmed before payment."]
    ]
  }
} as const;

type ProfileCopy = typeof copy.fr | typeof copy.en;

const fieldIcons = [Building2, MapPin, ShieldCheck, ImageIcon];
const pillarIcons = [Search, MessageSquare, Network];

function AnimatedProfile({ t }: { t: ProfileCopy }) {
  const [run, setRun] = useState(0);
  const [complete, setComplete] = useState(false);
  const entries = [[t.skills, t.services], [t.location, t.territory], [t.qualifications, t.qualificationsValue], [t.portfolio, t.portfolioValue]];
  return (
    <figure className="pd-demo">
      <div className="pd-demo-head">
        <figcaption>{t.demo}</figcaption>
        <div className="pd-controls">
          <button type="button" className="pd-replay" onClick={() => { setComplete(false); setRun(n => n + 1); }}>
            <RotateCcw size={15} aria-hidden="true" /> {t.replay}
          </button>
          <button type="button" className="pd-replay pd-skip" onClick={() => setComplete(true)}>{t.skip}</button>
        </div>
      </div>
      <div key={run} className={"pd-illustration" + (complete ? " pd-complete" : "")} aria-hidden="true">
        <div className="pd-blueprint"/>
        <div className="pd-profile">
          <div className="pd-line pd-line-top"/><div className="pd-line pd-line-right"/><div className="pd-line pd-line-bottom"/><div className="pd-line pd-line-left"/>
          <div className="pd-profile-inner pd-reveal">
            <div className="pd-profile-top">
              <div className="pd-avatar"><Building2 size={28} strokeWidth={1.65}/></div>
              <div className="pd-identity"><div className="pd-identity-name">{t.company}</div><div className="pd-muted">{t.trade}</div></div>
              <span className="pd-brand-mark">UNPRO</span>
            </div>
            <div className="pd-fields">
              {entries.map(([label, value], index) => {
                const Icon = fieldIcons[index];
                return <div className={"pd-field pd-field-" + index} key={label}><Icon size={19} strokeWidth={1.7}/><div><span>{label}</span><strong>{value}</strong></div></div>;
              })}
            </div>
            <div className="pd-project-lines"><span/><span/><span/></div>
          </div>
        </div>
        <div className="pd-connectors"><span/><span/><span/></div>
        <div className="pd-pillar-nodes">{t.pillars.map(([short], i) => { const Icon = pillarIcons[i]; return <div key={short}><Icon size={19}/><strong>{short}</strong></div>; })}</div>
        <div className="pd-engine-labels">{["Google", "ChatGPT", "Gemini", "Claude", "Perplexity"].map(engine => <span key={engine}>{engine}</span>)}</div>
        <p className="pd-network-caption">{t.network}</p>
      </div>
      <p className="pd-demo-note">{t.note}</p>
    </figure>
  );
}

export default function PageProfileDiscoverability() {
  const { pathname, search } = useLocation();
  const english = pathname === PROFILE_DISCOVERABILITY_EN;
  const language = english ? "en" : "fr";
  const { lang, setLang } = useLanguage();
  useEffect(() => { if (lang !== language) setLang(language); }, [language, lang, setLang]);
  const t = copy[language];
  const alternate = english ? PROFILE_DISCOVERABILITY_FR : PROFILE_DISCOVERABILITY_EN;
  const canonical = "https://unpro.ca" + (english ? PROFILE_DISCOVERABILITY_EN : PROFILE_DISCOVERABILITY_FR);
  const activate = campaignLink("/entrepreneurs/activation-350", search, { activate: "1", from: "profile_discoverability" });
  const audit = campaignLink("/entrepreneurs/audit-ia", search, { from: "profile_discoverability" });
  const schema = { "@context": "https://schema.org", "@type": "WebPage", name: t.metaTitle, description: t.description, inLanguage: language, url: canonical, isPartOf: { "@type": "WebSite", name: "UNPRO", url: "https://unpro.ca" } };
  return (
    <>
      <Helmet>
        <html lang={language}/>
        <title>{t.metaTitle}</title>
        <meta name="description" content={t.description}/>
        <meta property="og:title" content={t.metaTitle}/>
        <meta property="og:description" content={t.description}/>
        <meta property="og:url" content={canonical}/>
        <link rel="canonical" href={canonical}/>
        <link rel="alternate" hrefLang="fr-CA" href={"https://unpro.ca" + PROFILE_DISCOVERABILITY_FR}/>
        <link rel="alternate" hrefLang="en-CA" href={"https://unpro.ca" + PROFILE_DISCOVERABILITY_EN}/>
        <link rel="alternate" hrefLang="x-default" href={"https://unpro.ca" + PROFILE_DISCOVERABILITY_FR}/>
        <script type="application/ld+json">{JSON.stringify(schema)}</script>
      </Helmet>
      <main className="pd-page">
        <div className="pd-wrap">
          <header className="pd-header">
            <Link to="/entrepreneurs" aria-label="UNPRO"><UnproLogo size={115} variant="primary" animated={false}/></Link>
            <nav aria-label={english ? "Page navigation" : "Navigation de la page"} className="pd-nav">
              <Link to="/entrepreneurs">{t.home}</Link>
              <Link to={campaignLink(alternate, search)} hrefLang={english ? "fr" : "en"}>{english ? "Français" : "English"}</Link>
            </nav>
          </header>
          <section className="pd-hero">
            <div className="pd-hero-text">
              <p className="pd-eyebrow">{t.eyebrow}</p>
              <h1>{english ? <>Tomorrow is <em>already here.</em></> : <>Demain, c’est <em>déjà aujourd’hui.</em></>}</h1>
              <p className="pd-lead">{t.yesterday}</p>
              <p className="pd-lead pd-highlight">{t.now}</p>
              <div className="pd-actions"><Link className="pd-primary" to={activate}>{t.cta}<ArrowRight size={20} aria-hidden="true"/></Link><Link className="pd-secondary" to={audit}>{t.audit}</Link></div>
            </div>
            <AnimatedProfile t={t}/>
          </section>
          <section className="pd-section">
            <h2>{t.why}</h2>
            <p className="pd-section-intro">{t.whyText}</p>
            <div className="pd-pillar-grid">{t.pillars.map(([short, name, body], i) => {
              const Icon = pillarIcons[i];
              return <article key={short} className="pd-pillar"><Icon size={26} aria-hidden="true"/><div className="pd-pillar-code">{short}</div><h3>{name}</h3><p>{body}</p></article>;
            })}</div>
            <div className="pd-clarity"><h3>{t.clarityTitle}</h3><p>{t.clarity}</p><p className="pd-demo-note">{t.limit}</p><Link to={campaignLink("/articles/comment-apparaitre-resultats-recherche-ia-2026-entrepreneur", search)}>{t.guide} <ArrowRight size={16} aria-hidden="true"/></Link></div>
          </section>
          <section className="pd-offer">
            <div><p className="pd-offer-label">UNPRO</p><h2>{t.offer}</h2><p>{t.terms}</p></div>
            <div className="pd-offer-price"><div><strong>{english ? "CAD $" + OFFER_350.price_cents / 100 : OFFER_350.price_label.replace(" ", " ")}</strong> <span>{t.priceSuffix}</span></div><Link className="pd-primary" to={activate}>{t.cta}<ArrowRight size={20} aria-hidden="true"/></Link></div>
          </section>
          <section className="pd-section pd-faq"><h2>{t.faqTitle}</h2>{t.faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</section>
        </div>
      </main>
    </>
  );
}
