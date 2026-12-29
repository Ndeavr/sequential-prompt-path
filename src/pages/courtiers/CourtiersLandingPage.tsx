import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, Search, MessageCircle, Fingerprint, Film, CheckCircle } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import LanguageToggle, { useLanguage } from "@/components/ui/LanguageToggle";
import { normalizeAnnualMandateTarget } from "@/lib/clara/brokerIntake";

export default function CourtiersLandingPage() {
  const { lang, setLang } = useLanguage();
  const en = lang === "en";
  const t = (fr: string, eng: string) => en ? eng : fr;
  const navigate = useNavigate();
  const [target, setTarget] = useState("");
  const [error, setError] = useState(false);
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
        <div><h2 className="text-xl font-bold">{t("Activation standard du profil", "Standard profile activation")}</h2><p className="mt-2 text-3xl font-black"><span className="whitespace-nowrap">{t("350 $", "$350")}</span> <span className="text-base font-medium text-muted-foreground">{t("+ taxes", "+ tax")}</span></p><ul className="mt-4 space-y-2">{[t("Profil professionnel structuré","Structured professional profile"),t("12 mois de présence IA sur UNPRO","12 months of AI presence on UNPRO")].map(item=><li key={item} className="flex items-center gap-2 text-sm"><CheckCircle className="h-4 w-4 shrink-0 text-primary"/>{item}</li>)}</ul><p className="mt-4 text-sm text-muted-foreground">{t("Promotion AGENT01 : 12 mois gratuits dès l’activation pour les courtiers admissibles et vérifiés, sans carte ni renouvellement payant automatique. Les droits de rendez-vous et de production vidéo sont distincts et précisés avant paiement.", "AGENT01 promotion: 12 free months from activation for eligible verified brokers, no card or automatic paid renewal. Appointment and video-production terms are separate and clarified before payment.")}</p></div>
      </section>
      <section className="text-center pb-10"><h2 className="text-2xl font-bold">{t("Et si votre prochain mandat commençait par une conversation ?", "What if your next mandate began with a conversation?")}</h2><Button asChild size="lg" className="mt-5"><Link to="/courtiers/onboarding">{t("Créer ou compléter mon profil avec Clara", "Create or complete my profile with Clara")}<ArrowRight className="ml-2 h-4 w-4"/></Link></Button></section>
    </div>
  </MainLayout>;
}
