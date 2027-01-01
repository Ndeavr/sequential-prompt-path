import { useState } from "react";
import { BROKER_ACQUISITION_PRICES, simulateBrokerAcquisition, type BrokerAcquisitionTier } from "@/lib/clara/brokerAcquisition";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, Search, MessageCircle, Fingerprint, Film, CheckCircle } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import LanguageToggle, { useLanguage } from "@/components/ui/LanguageToggle";
import { normalizeAnnualMandateTarget } from "@/lib/clara/brokerIntake";

// Keep proposed paid-referral pricing and guarantees private until regulatory review is complete.
const PUBLISH_ACQUISITION_PILOT = false;

export default function CourtiersLandingPage() {
  const { lang, setLang } = useLanguage();
  const en = lang === "en";
  const t = (fr: string, eng: string) => en ? eng : fr;
  const navigate = useNavigate();
  const [target, setTarget] = useState("12");
  const [error, setError] = useState(false);
  const [tier, setTier] = useState<BrokerAcquisitionTier>("seller");
  const [conversion, setConversion] = useState(50);
  const normalized = normalizeAnnualMandateTarget(target);
  const simulation = normalized === null ? null : simulateBrokerAcquisition(Number(normalized), conversion, tier);
  const money = (value: number) => new Intl.NumberFormat(en ? "en-CA" : "fr-CA", {style:"currency", currency:"CAD", currencyDisplay:"narrowSymbol", maximumFractionDigits:0, minimumFractionDigits:0}).format(value);
  const tiers: {id:BrokerAcquisitionTier;name:string;description:string}[] = [
    {id:"buyer",name:t("Acheteur","Buyer"),description:t("Projet d’achat déclaré.","Declared purchase plans.")},
    {id:"seller",name:t("Vendeur","Seller"),description:t("Intention de vendre confirmée par le propriétaire.","Owner-confirmed intent to sell.")},
    {id:"premium",name:t("Vente + achat","Sale + purchase"),description:t("Projet déclaré de vente et d’achat d’une autre propriété.","Declared plans to sell and buy another property.")},
  ];
  const videoPath = en ? "/en/real-estate-brokers/video-listing" : "/courtiers/annonce-video";
  const profileCheck = en ? "/en/real-estate-brokers/find-future-sellers?check=1#clara" : "/courtiers/trouver-futurs-vendeurs?check=1#clara";
  const title = t("Courtiers immobiliers : préparez vos prochains mandats avec Clara", "Real estate brokers: prepare your next mandates with Clara");
  const description = t("Votre profil UNPRO présente votre expertise, aide à votre découvrabilité et permet à Clara de mieux comprendre votre compatibilité avec des propriétaires qui expriment un projet immobilier.", "Your UNPRO profile showcases your expertise, supports discoverability, and helps Clara understand your fit with homeowners who express real estate plans.");
  const benefits = [
    { icon: Search, title: t("Votre profil, votre visibilité", "Your profile, your visibility"), text: t("Une fiche structurée avec vos territoires, spécialités, expérience et qualifications est conçue pour être mieux comprise par les moteurs de recherche et assistants IA (SEO, AEO, GEO) lorsqu’elle est publiée et accessible. L'indexation et la recommandation externes restent à leur discrétion.", "A structured profile with your areas, specialties, experience and qualifications is designed to help search engines and AI assistants understand your expertise (SEO, AEO, GEO) when published and accessible. External indexing and recommendations remain their own decisions.") },
    { icon: MessageCircle, title: t("Les intentions avant la pancarte", "Intent before the listing sign"), text: t("Clara échange avec les propriétaires qui envisagent un déménagement, une vente, un achat ou des travaux. Une rénovation n'est pas une intention de vendre : Clara clarifie le projet et demande l'accord du propriétaire avant une mise en relation.", "Clara talks with homeowners considering a move, sale, purchase or renovations. Renovation is not evidence of intent to sell: Clara clarifies the project and asks for the homeowner's consent before an introduction.") },
    { icon: Fingerprint, title: t("Compatibilité DNA", "DNA compatibility"), text: t("Le jumelage tient compte des préférences déclarées, de votre approche, des spécialités, du territoire, de la langue et des disponibilités. Pas une simple liste de noms, ni de profilage génétique.", "Matching considers stated preferences, your approach, specialties, service area, language and availability. It is not a list of names or genetic profiling.") },
  ];
  return <MainLayout>
    <Helmet><title>{title} | UNPRO.CA</title><meta name="description" content={description} /></Helmet>
    <div lang={lang} className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 md:py-12">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 p-5 text-white md:p-12">
        <div className="flex flex-wrap items-center justify-between gap-4"><p className="flex items-center gap-2 text-sm font-semibold text-sky-200"><Building2 className="h-4 w-4" aria-hidden />UNPRO {t("Immobilier", "Real Estate")}</p><LanguageToggle lang={lang} onChange={setLang} /></div>
        <div className="mt-8 grid items-center gap-8 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-5xl">{t("Vos prochains mandats commencent avant la mise en vente.", "Your next mandates begin before a home is listed.")}</h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-blue-50">{t("Clara apprend à connaître les propriétaires, comprend leurs projets et cherche le courtier qui correspond réellement à leurs besoins.", "Clara gets to know homeowners, understands their plans and looks for a broker who truly fits their needs.")}</p>
            <Link to={videoPath} className="mt-5 inline-flex items-center gap-2 font-semibold text-sky-200 underline underline-offset-4"><Film className="h-5 w-5" aria-hidden />{t("Découvrir UNPRO Video Studio", "Discover UNPRO Video Studio")}</Link>
          </div>
          <form className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-md sm:p-6" onSubmit={event => {
            event.preventDefault();
            const goal = normalizeAnnualMandateTarget(target);
            if (goal === null) { setError(true); return; }
            navigate("/courtiers/onboarding", {state:{desiredAnnualMandates:goal}});
          }}>
            <label htmlFor="annual-mandates" className="block text-2xl font-bold">{t("Combien de nouveaux mandats annuels recherchez-vous ?", "How many new mandates are you looking for each year?")}</label>
            <p className="mt-2 text-sm text-blue-100">{t("Votre objectif, en plus de vos transactions actuelles.", "Your target, in addition to your current transactions.")}</p>
            <Input id="annual-mandates" type="number" inputMode="numeric" min={0} max={5000} step={1} required placeholder="20" value={target} onChange={e=>{setTarget(e.target.value);setError(false);}} className="mt-5 h-14 bg-slate-950/60 text-lg text-white placeholder:text-white/50" aria-invalid={error}/>
            {error && <p role="alert" className="mt-2 text-sm text-white">{t("Indiquez un nombre entier entre 0 et 5 000.", "Enter a whole number from 0 to 5,000.")}</p>}
            <Button type="submit" className="mt-4 min-h-12 w-full whitespace-normal bg-white text-blue-950 hover:bg-sky-100">{t("Discuter de mes objectifs avec Clara", "Discuss my goals with Clara")}<ArrowRight className="ml-2 h-4 w-4 shrink-0"/></Button>
            <p className="mt-3 text-xs text-blue-100">{t("Un objectif de développement, pas une promesse de mandats.", "A growth target, not a promise of mandates.")}</p><Link to={profileCheck} className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-sky-200 underline">{t("Vérifier ma présence sur UNPRO","Check my UNPRO presence")}</Link>
          </form>
        </div>
      </section>
      <section>
        <h2 className="text-2xl font-bold sm:text-3xl">{t("Pourquoi créer votre profil de courtier sur UNPRO ?", "Why create your broker profile on UNPRO?")}</h2>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">{benefits.map(({icon:Icon,title,text})=><article key={title} className="rounded-2xl border bg-card p-6"><Icon className="mb-4 h-7 w-7 text-primary" aria-hidden/><h3 className="text-lg font-bold">{title}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p></article>)}</div>
      </section>
      <section className="grid gap-6 rounded-3xl border bg-card p-6 md:grid-cols-2 md:items-center md:p-8">
        <div><h2 className="text-2xl font-bold">{t("Votre annonce prend vie.", "Bring your listing to life.")}</h2><p className="mt-3 text-muted-foreground">{t("Préparez une vidéo cinématographique à effet 3D à partir de vos propres photos autorisées, puis validez le résultat avant de le partager. Studio en préparation.", "Prepare a cinematic 3D-effect video from your own authorized photographs, then review the result before sharing. Studio in development.")}</p><Button asChild variant="outline" className="mt-5"><Link to={videoPath}>{t("Voir la démonstration", "Watch the demonstration")}<ArrowRight className="ml-2 h-4 w-4"/></Link></Button></div>
        <div><h2 className="text-xl font-bold">{t("Activation standard du profil", "Standard profile activation")}</h2><p className="mt-2 text-3xl font-black"><span className="whitespace-nowrap">{t("350 $", "$350")}</span> <span className="text-base font-medium text-muted-foreground">{t("+ taxes", "+ tax")}</span></p><ul className="mt-4 space-y-2">{[t("Profil professionnel structuré","Structured professional profile"),t("12 mois de présence IA sur UNPRO","12 months of AI presence on UNPRO"),t("Une première transformation vidéo incluse (au lancement du studio)","First video transformation included (at studio launch)")].map(item=><li key={item} className="flex items-center gap-2 text-sm"><CheckCircle className="h-4 w-4 shrink-0 text-primary"/>{item}</li>)}</ul><p className="mt-4 text-sm text-muted-foreground">{t("Promotion AGENT01 : 12 mois gratuits dès l’activation pour les courtiers admissibles et vérifiés, sans carte ni renouvellement payant automatique. Les droits de rendez-vous sont distincts. Après la première vidéo incluse dans l’activation standard, chaque vidéo supplémentaire sera payée à l’avance au tarif communiqué avant commande. Le studio n’accepte pas encore de commandes.", "AGENT01 promotion: 12 free months from activation for eligible verified brokers, no card or automatic paid renewal. Appointment terms are separate. After the first video included in standard paid activation, additional videos will be prepaid at the price disclosed before ordering. The studio is not yet accepting orders.")}</p></div>
      </section>
      {PUBLISH_ACQUISITION_PILOT ? <section aria-labelledby="broker-pilot-pricing" className="space-y-6">
        <div><h2 id="broker-pilot-pricing" className="text-2xl font-bold sm:text-3xl">{t("Acquisition immobilière : tarifs du pilote en préparation","Real estate acquisition: proposed pilot pricing")}</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("Hypothèses tarifaires pour des rendez-vous qualifiés. Offre non disponible à l’achat, sous réserve de validation réglementaire et des conditions du pilote. Montants en dollars canadiens, avant taxes.","Indicative prices for qualified appointments. Not available for purchase, subject to regulatory review and pilot terms. Canadian dollars, before tax.")}</p></div>
        <div className="grid gap-4 md:grid-cols-3">{tiers.map(item=><article key={item.id} className={`rounded-2xl border bg-card p-5 ${tier===item.id ? "ring-2 ring-primary" : ""}`}><h3 className="text-lg font-bold">{item.name}</h3><p className="mt-3 text-3xl font-black"><span className="whitespace-nowrap">{money(BROKER_ACQUISITION_PRICES[item.id])}</span></p><p className="mt-1 text-sm text-muted-foreground">{t("par rendez-vous admissible, hypothèse","per eligible appointment, indicative")}</p><p className="mt-3 text-sm">{item.description}</p><Button type="button" variant={tier===item.id?"default":"outline"} className="mt-4 min-h-11 w-full" aria-pressed={tier===item.id} onClick={()=>setTier(item.id)}>{tier===item.id?t("Sélectionné pour la simulation","Selected for estimate"):t("Simuler ce tarif","Estimate with this rate")}</Button></article>)}</div>
        <div className="rounded-3xl border bg-card p-5 sm:p-8">
          <h3 className="text-xl font-bold">{t("Garantie UNPRO — proposée pour le pilote","UNPRO Guarantee — proposed for the pilot")}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{t("Garantie de qualité du rendez-vous, et non de signature d’un mandat.","Appointment quality guarantee, not a guarantee of a signed brokerage agreement.")}</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">{[t("Un rendez-vous UNPRO non revendu à un autre courtier.","A UNPRO appointment not resold to another broker."),t("Consentement et projet immobilier déclaré vérifiés.","Verified consent and stated real estate plans."),t("Compatibilité DNA selon les préférences déclarées.","DNA matching based on stated preferences."),t("Remplacement sans frais si le rendez-vous ne satisfait pas les critères convenus, sur vérification.","Free replacement if the appointment fails the agreed criteria, after review.")].map(item=><li key={item} className="flex items-start gap-2 text-sm"><CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden/>{item}</li>)}</ul>
          <p className="mt-4 text-sm text-muted-foreground">{t("Les critères, le mécanisme de réclamation et les délais seront confirmés avant tout paiement. Le propriétaire reste libre de choisir son courtier; aucune transaction, signature ou quantité de mandats n’est garantie. Clara n’agit pas comme courtier, ne négocie pas et ne donne aucun conseil de courtage. Toute mise en relation rémunérée demeure conditionnelle à la validation du cadre applicable.","Eligibility, claim process and deadlines will be confirmed before payment. Homeowners remain free to choose their broker; no transaction, signed agreement or number of mandates is guaranteed. Clara does not act as a broker, negotiate or provide brokerage advice. Any paid referral remains subject to validation of the applicable regulatory framework.")}</p>
        </div>
        <div className="rounded-3xl border bg-card p-5 sm:p-8">
          <h3 className="text-xl font-bold">{t("Simulez votre budget d’acquisition","Estimate your acquisition budget")}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{t("Votre objectif de mandats est synchronisé avec la question de Clara. Ajustez votre taux de conversion hypothétique.","Your mandate goal syncs with Clara’s question. Adjust your hypothetical conversion rate.")}</p>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <div className="space-y-4">
              <div><label htmlFor="pilot-target" className="block text-sm font-semibold">{t("Nouveaux mandats annuels","New annual mandates")}</label><Input id="pilot-target" type="number" min={0} max={5000} step={1} inputMode="numeric" value={target} onChange={e=>{setTarget(e.target.value);setError(false);}} aria-invalid={normalized===null} className="mt-2 min-h-11"/></div>
              <fieldset className="space-y-2"><legend className="text-sm font-semibold">{t("Type de rendez-vous","Appointment type")}</legend>{tiers.map(item=><label key={item.id} className="flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm"><input type="radio" name="pilot-tier" value={item.id} checked={tier===item.id} onChange={()=>setTier(item.id)} className="h-4 w-4 shrink-0 accent-primary"/><span>{item.name} — <span className="whitespace-nowrap">{money(BROKER_ACQUISITION_PRICES[item.id])}</span></span></label>)}</fieldset>
              <div><label htmlFor="pilot-conversion" className="block text-sm font-semibold">{t("Taux de conversion estimé","Estimated conversion rate")}: <span className="whitespace-nowrap">{conversion} %</span></label><input id="pilot-conversion" type="range" min={10} max={100} step={5} value={conversion} onChange={e=>setConversion(Number(e.target.value))} className="mt-3 w-full accent-primary"/><div className="flex justify-between text-xs text-muted-foreground"><span>10 %</span><span>100 %</span></div></div>
            </div>
            <div className="rounded-2xl bg-muted/60 p-4 sm:p-5" aria-live="polite">
              {simulation ? <dl className="grid gap-5 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">{[{label:t("Rendez-vous nécessaires","Appointments needed"),value:String(simulation.meetings)},{label:t("Budget annuel estimé","Estimated annual budget"),value:money(simulation.yearly)},{label:t("Budget mensuel moyen","Average monthly budget"),value:money(simulation.monthly)},{label:t("Coût estimé par mandat","Estimated cost per mandate"),value:Number(normalized)>0?money(simulation.perMandate):"—"}].map(item=><div key={item.label} className="min-w-0"><dt className="text-sm text-muted-foreground">{item.label}</dt><dd className="mt-1 text-xl font-bold tabular-nums sm:text-2xl"><span className="whitespace-nowrap">{item.value}</span></dd></div>)}</dl> : <p role="alert" className="text-sm">{t("Choisissez un objectif entier de 0 à 5 000.","Choose a whole-number target from 0 to 5,000.")}</p>}
              <p className="mt-5 text-xs leading-relaxed text-muted-foreground">{t("Simulation indicative, hors activation, taxes et vidéos supplémentaires. Le taux de conversion n’est pas une prévision ni une garantie; aucun paiement ni réservation n’est effectué.","Illustrative estimate, excluding activation, taxes and extra videos. Conversion is not a forecast or guarantee; no payment or booking is made.")}</p>
              <Button type="button" disabled={!simulation} className="mt-4 min-h-12 w-full whitespace-normal" onClick={()=>{if(normalized!==null)navigate("/courtiers/onboarding",{state:{desiredAnnualMandates:normalized}});}}>{t("Discuter de cet objectif avec Clara","Discuss this goal with Clara")}<ArrowRight className="ml-2 h-4 w-4 shrink-0"/></Button>
            </div>
          </div>
        </div>
      </section> : <section className="rounded-3xl border bg-card p-5 sm:p-8"><h2 className="text-xl font-bold">{t("Votre plan de développement immobilier","Your real estate growth plan")}</h2><p className="mt-3 text-sm text-muted-foreground">{t("Discutez de votre objectif annuel avec Clara. Le service d’acquisition est en préparation et n’est pas offert à l’achat actuellement. Les anciens forfaits mensuels ne sont plus proposés.","Discuss your annual growth target with Clara. The acquisition service is in development and not currently available for purchase. Former monthly plans are no longer offered.")}</p></section>}
      <section className="text-center pb-10"><h2 className="text-2xl font-bold">{t("Et si votre prochain mandat commençait par une conversation ?", "What if your next mandate began with a conversation?")}</h2><Button asChild size="lg" className="mt-5"><Link to="/courtiers/onboarding">{t("Créer ou compléter mon profil avec Clara", "Create or complete my profile with Clara")}<ArrowRight className="ml-2 h-4 w-4"/></Link></Button></section>
    </div>
  </MainLayout>;
}
