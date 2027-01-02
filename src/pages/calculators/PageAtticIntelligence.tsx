import { useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useLocation, useNavigate } from "react-router-dom";
import MainLayout from "@/layouts/MainLayout";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { useAuthSession } from "@/stores/authSessionStore";
import AtticMeasure from "@/components/calculators/AtticMeasure";
import AtticCalculator from "@/components/calculators/AtticCalculator";
import AddToSiteButton from "@/features/connect/AddToSiteButton";
import AtticMatchingDialog from "@/components/calculators/AtticMatchingDialog";
import { ATTIC_MATERIALS, ATTIC_SOURCES, DEFAULT_ATTIC_DRAFT, type AtticLanguage } from "@/lib/atticIntelligence";
import { atticScope, readAtticSession, writeAtticSession, type AtticSessionDraft } from "@/lib/atticSessionDraft";
import { ATTIC_OG_IMAGE, ATTIC_ROUTES, atticGuide, atticSchema, type AtticGuideKind } from "@/data/atticGuides";

export default function PageAtticIntelligence() {
  const { pathname, hash } = useLocation(); const navigate = useNavigate();
  const lang: AtticLanguage = pathname.startsWith("/en/") ? "en" : "fr";
  const kind = (Object.entries(ATTIC_ROUTES).find(([, paths]) => paths[lang] === pathname)?.[0] ?? "grant") as AtticGuideKind;
  const c = atticGuide(kind, lang); const fr = lang === "fr"; const t = (f: string, e: string) => fr ? f : e;
  const { lang: globalLang, setLang } = useLanguage(); const synchronizing = useRef(true);
  useEffect(() => { synchronizing.current = true; setLang(lang); }, [pathname, lang]);
  useEffect(() => {
    if (synchronizing.current) { if (globalLang === lang) synchronizing.current = false; return; }
    if (globalLang !== lang) navigate(ATTIC_ROUTES[kind][globalLang]);
  }, [globalLang, kind, lang, navigate]);
  const { session, loading } = useAuthSession(); const scope = atticScope(session?.user.id);
  const [state, setState] = useState<AtticSessionDraft>(() => readAtticSession(scope));
  const lastScope = useRef(scope); const stateRef = useRef(state); stateRef.current = state;
  useEffect(() => {
    if (loading || lastScope.current === scope) return;
    const previous = lastScope.current; lastScope.current = scope;
    const restored = readAtticSession(scope);
    const next = previous.startsWith("guest:") && scope.startsWith("user:") ? { ...stateRef.current, confirmed: false } : restored;
    setState(next); writeAtticSession(scope, next);
  }, [scope, loading]);
  const update = (next: AtticSessionDraft) => { setState(next); writeAtticSession(scope, next); };
  const url = `https://unpro.ca${ATTIC_ROUTES[kind][lang]}`;
  const reset = () => update({ ...readAtticSession(`new:${crypto.randomUUID()}`), draft: { ...DEFAULT_ATTIC_DRAFT } });
  const isr = kind === "grant" && hash === "#isr";
  useEffect(() => {
    if (isr && !loading) document.getElementById("isr")?.scrollIntoView?.({block:"center"});
  }, [isr, loading]);
  const draft = isr && state.draft.illustration ? { ...DEFAULT_ATTIC_DRAFT, illustration: false, area: "", currentR: "", preferredMaterial: "fiberglass-blown" as const } : state.draft;
  return <MainLayout hideMemorySection><div className="home-light bg-background text-foreground min-h-screen">
    <Helmet><html lang={fr ? "fr-CA" : "en-CA"} /><title>{c.title}</title><meta name="description" content={c.description} /><meta name="robots" content="index,follow" />
      <link rel="canonical" href={url} /><link rel="alternate" hrefLang="fr-CA" href={`https://unpro.ca${ATTIC_ROUTES[kind].fr}`} /><link rel="alternate" hrefLang="en-CA" href={`https://unpro.ca${ATTIC_ROUTES[kind].en}`} /><link rel="alternate" hrefLang="x-default" href={`https://unpro.ca${ATTIC_ROUTES[kind].fr}`} />
      <meta property="og:title" content={c.title} /><meta property="og:description" content={c.description} /><meta property="og:url" content={url} /><meta property="og:type" content="article" /><meta property="og:image" content={ATTIC_OG_IMAGE} /><meta property="og:locale" content={fr ? "fr_CA" : "en_CA"} />
      <meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content={c.title} /><meta name="twitter:description" content={c.description} /><meta name="twitter:image" content={ATTIC_OG_IMAGE} />
      <script type="application/ld+json">{JSON.stringify(atticSchema(kind, lang)).replace(/</g, "\\u003c")}</script>
    </Helmet>
    <div className="max-w-4xl mx-auto px-5 py-10 sm:py-14 space-y-9">
      <nav aria-label={t("Guides d’entretoit", "Attic guides")} className="flex flex-wrap gap-x-5 gap-y-3 text-sm">
        {(Object.keys(ATTIC_ROUTES) as AtticGuideKind[]).map(k => <Link key={k} className="underline underline-offset-4" to={ATTIC_ROUTES[k][lang]} aria-current={kind === k ? "page" : undefined}>{k === "grant" ? "Rénoclimat" : k === "r" ? t("Valeur R", "R-value") : t("Types d’isolants", "Materials")}</Link>)}
        <Link className="ml-auto underline" to={ATTIC_ROUTES[kind][fr ? "en" : "fr"]}>{fr ? "English" : "Français"}</Link>
      </nav>
      <header className="space-y-4"><p className="text-sm font-medium text-muted-foreground">UNPRO · {t("Intelligence résidentielle · Québec", "Home intelligence · Québec")}</p><h1 className="text-3xl sm:text-4xl font-semibold leading-tight">{c.h1}</h1><p className="text-lg leading-relaxed max-w-3xl">{c.intro}</p><p className="text-sm text-muted-foreground">{t("Révision : 29 décembre 2026", "Reviewed December 29, 2026")}</p></header>
      {isr && <p className="py-3"><Link className="underline" to="/book/isolation-solution-royal">{t("Valeur R inconnue ? Demander une inspection avec Isolation Solution Royal", "Unsure about R-value? Request an inspection with Isolation Solution Royal")}</Link></p>}
      {kind === "grant" && <AtticMeasure key={scope} fr={fr} apply={(area, areaMethod) => {
        update({ ...state, confirmed: false, handoffId: crypto.randomUUID(), draft: {
          ...draft, illustration: false, area: String(area), areaMethod,
          currentR: draft.illustration ? "" : draft.currentR,
          preferredMaterial: draft.illustration ? "fiberglass-blown" : draft.preferredMaterial,
        } });
        document.getElementById("attic-calculator")?.scrollIntoView?.();
      }} />}
      {kind === "grant" && <AtticCalculator draft={draft} lang={lang} onChange={draft => update({ ...state, draft, confirmed: false, handoffId: crypto.randomUUID() })} onFind={() => update({ ...state, searching: true })} onReset={reset} />}
      {kind === "grant" && <AddToSiteButton widget="attic-grant" lang={lang} />}
      <article className="space-y-8">{c.sections.map(s => <section key={s.heading} className="space-y-3"><h2 className="text-2xl font-semibold">{s.heading}</h2><p className="leading-relaxed">{s.text}</p></section>)}</article>
      {kind !== "grant" && <p><Link className="font-semibold underline underline-offset-4" to={ATTIC_ROUTES.grant[lang]}>{t("Calculer mon projet et poursuivre avec Clara", "Calculate my project and continue with Clara")}</Link></p>}
      {(kind === "materials" || kind === "r") && <section className="space-y-4"><h2 className="text-2xl font-semibold">{t("Valeurs représentatives par pouce", "Representative R-values per inch")}</h2><p>{t("Moyennes et plages du tableau 3-1; ni valeur vérifiée sur place, ni prescription de chantier.", "Table 3-1 averages and ranges; neither on-site verification nor installation specifications.")}</p>
        <div className="overflow-x-auto"><table className="w-full text-sm border-collapse"><caption className="text-left pb-3">Keeping the Heat In — {t("tableau 3-1", "Table 3-1")}</caption><thead><tr className="border-b border-border"><th className="text-left py-3 pr-4">{t("Matériau", "Material")}</th><th className="text-left pr-4">{t("R moyen / po", "Average R / in")}</th><th className="text-left">{t("Plage", "Range")}</th></tr></thead><tbody>{ATTIC_MATERIALS.map(m => <tr className="border-b border-border" key={m.id}><td className="py-3 pr-4">{m[lang]}</td><td className="pr-4 whitespace-nowrap">{m.average}</td><td className="whitespace-nowrap">{m.min}–{m.max}</td></tr>)}</tbody></table></div>
      </section>}
      <section className="space-y-5"><h2 className="text-2xl font-semibold">{t("Questions fréquentes", "Frequently asked questions")}</h2>{c.faq.map(f => <div key={f.question} className="space-y-2"><h3 className="font-semibold text-lg">{f.question}</h3><p className="leading-relaxed">{f.answer}</p></div>)}</section>
      <section className="border-t border-border pt-7 space-y-3"><h2 className="text-2xl font-semibold">{t("Documents et sources officielles", "Official documents and sources")}</h2><ul className="space-y-3">
        {Object.entries(ATTIC_SOURCES).map(([k, href]) => <li key={k}><a className="underline underline-offset-4" href={href} target="_blank" rel="noopener noreferrer">{({ materials: "Keeping the Heat In — Table 3-1", program: t("Québec — nouvelles modalités Rénoclimat", "Québec — new Rénoclimat pathway"), guide: t("Guide du participant (PDF)", "Participant guide (PDF)"), attestation: t("Attestation de conformité à faire signer (PDF)", "Compliance attestation for contractor signature (PDF)"), notification: t("Recevoir l’avis d’ouverture — ce n’est pas une demande", "Subscribe to portal-opening updates — not an application") } as Record<string, string>)[k]}</a></li>)}
      </ul></section>
      <nav className="flex flex-wrap gap-4" aria-label={t("Autres outils", "Other tools")}><Link className="underline" to="/calculateur-subventions">{t("Autres travaux et aides", "Other work and assistance")}</Link><Link className="underline" to="/">{t("Clara · Ma maison", "Clara · My home")}</Link></nav>
    </div>
    <AtticMatchingDialog state={state} onChange={update} open={state.searching && kind === "grant"} onOpenChange={searching => update({ ...state, searching })} lang={lang} sourcePage={ATTIC_ROUTES[kind][lang]} scope={scope} />
  </div></MainLayout>;
}