import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import MainLayout from "@/layouts/MainLayout";
import SeoHead from "@/seo/components/SeoHead";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { MARKETING_GUIDE_COPY, MARKETING_GUIDE_LINKS, MARKETING_GUIDE_ORDER, MARKETING_GUIDE_PATHS, type GuideId, type GuideLang } from "@/seo/contractorMarketingGuides";
import { MARKETING_CALCULATORS, type CalcRow } from "@/seo/contractorMarketingCalculators";
import { marketingGuideGrowthPath, marketingGuideJsonLd } from "@/seo/contractorMarketingSeo";

const origin = "https://unpro.ca";
const ui = {
  fr: {
    crumb: "Entrepreneurs / Marketing", other: "English", otherLabel: "Read this guide in English", jump: "Ouvrir le calculateur",
    onPage: "Sur cette page", calculator: "Calculateur", faq: "Questions fréquentes", guides: "Autres calculateurs marketing",
    example: "Exemple fictif. Aucun résultat UNPRO réel.", privacy: "Les calculs sont effectués dans votre navigateur. Vos chiffres ne sont ni envoyés ni enregistrés.",
    reset: "Réinitialiser l’exemple", scenario: "Comparer une hypothèse", results: "Résultat",
    legend: "— : non calculable (division par zéro). Montants en dollars canadiens, hors taxes.",
    ctaTitle: "Moins de prospection. Plus de rencontres pertinentes.",
    cta: "Avec UNPRO, Clara trouve des propriétaires, qualifie leurs projets, analyse leurs besoins et organise des rendez-vous exclusifs selon vos disponibilités et la compatibilité avec votre entreprise. Vous concluez vos contrats, et le client reste libre de choisir.",
    growth: "Évaluer mes besoins en rendez-vous", profile: "Découvrir UNPRO",
  },
  en: {
    crumb: "Contractors / Marketing", other: "Français", otherLabel: "Lire ce guide en français", jump: "Open the calculator",
    onPage: "On this page", calculator: "Calculator", faq: "Frequently asked questions", guides: "Other marketing calculators",
    example: "Illustration only. Not an actual UNPRO result.", privacy: "Calculations run in your browser. Your figures are neither sent nor recorded.",
    reset: "Reset example", scenario: "Compare a hypothesis", results: "Result",
    legend: "—: not calculable (division by zero). Amounts in Canadian dollars, excluding sales tax.",
    ctaTitle: "Less prospecting. More relevant appointments.",
    cta: "With UNPRO, Clara finds homeowners, qualifies their projects, analyses their needs and arranges exclusive appointments based on your availability and fit with your business. You close your own contracts, and the homeowner remains free to choose.",
    growth: "Assess my appointment needs", profile: "Explore UNPRO",
  },
};

export default function PageContractorMarketingGuide({ guide }: { guide: Exclude<GuideId, "roas"> }) {
  const { pathname } = useLocation();
  const lang: GuideLang = pathname.startsWith("/en/") ? "en" : "fr";
  const fr = lang === "fr";
  const { setLang } = useLanguage();
  const c = MARKETING_GUIDE_COPY[guide][lang], t = ui[lang], calculator = MARKETING_CALCULATORS[guide];
  const defaults = () => Object.fromEntries(calculator.fields.map(f => [f.key, f.defaultValue]));
  const [values, setValues] = useState<Record<string, string>>(defaults);
  const result = calculator.compute(values);
  const locale = fr ? "fr-CA" : "en-CA";
  const format = ({ value, unit, signed }: CalcRow) => {
    if (value === null) return "—";
    const sign = signed && value > 0 ? "+" : "";
    if (unit === "money") return sign + new Intl.NumberFormat(locale, { style: "currency", currency: "CAD", minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value);
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: unit === "count" ? 0 : 2 }).format(value);
    return sign + number + (unit === "percent" ? (fr ? "\u00a0%" : "%") : "");
  };
  const paths = MARKETING_GUIDE_PATHS[guide];
  const canonical = origin + paths[lang];
  const button = "inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 py-3 text-center font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
  const section = "scroll-mt-28 space-y-5";
  const h2 = "text-2xl font-bold tracking-tight sm:text-3xl";
  const body = "leading-relaxed text-muted-foreground";
  const control = "mt-2 h-12 w-full rounded-xl border border-border bg-background px-3 text-base tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
  const card = (row: CalcRow) => <div key={row.label[lang]} className="min-w-0 rounded-xl border border-border p-4"><dt className="text-sm text-muted-foreground">{row.label[lang]}</dt><dd className="mt-1 whitespace-nowrap text-xl font-semibold tabular-nums">{format(row)}</dd></div>;
  const field = (f: (typeof calculator.fields)[number]) => <div key={f.key} className="min-w-0">
    <label htmlFor={"metric-" + f.key} className="block text-sm font-semibold">{f.label[lang]}</label>
    {f.kind === "select"
      ? <select id={"metric-" + f.key} aria-describedby={"hint-" + f.key} className={control} value={values[f.key]} onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}>{f.options!.map(o => <option key={o.value} value={o.value}>{o.label[lang]}</option>)}</select>
      : <input id={"metric-" + f.key} aria-describedby={"hint-" + f.key} className={control} type="number" inputMode={f.kind === "count" ? "numeric" : "decimal"} min={0} max={f.kind === "percent" ? 100 : undefined} step={f.kind === "count" ? 1 : f.kind === "money" ? 1 : 0.1} value={values[f.key]} onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))} />}
    <p id={"hint-" + f.key} className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{f.hint[lang]}</p>
  </div>;
  const nav = [{ id: "calculateur", label: t.calculator }, ...c.sections.map(s => ({ id: s.id, label: s.title })), { id: "faq", label: t.faq }];

  return (
    <MainLayout hideMemorySection>
      <SeoHead title={c.title} description={c.description} canonical={canonical} frenchCanonical={origin + paths.fr} englishCanonical={origin + paths.en} lang={locale} ogType="article" />
      {marketingGuideJsonLd(guide, lang).map(schema => <script key={schema["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />)}
      <div lang={locale} className="bg-background text-foreground">
        <header className="border-b border-border bg-gradient-to-br from-primary/5 via-background to-primary/10">
          <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
            <nav aria-label={fr ? "Fil d’Ariane" : "Breadcrumb"} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <Link to="/entrepreneurs" className="inline-flex min-h-11 items-center text-muted-foreground hover:text-primary">{t.crumb}</Link>
              <Link to={paths[fr ? "en" : "fr"]} onClick={() => setLang(fr ? "en" : "fr")} className="inline-flex min-h-11 items-center rounded-full border border-border bg-background px-4 py-2 font-semibold" aria-label={t.otherLabel}>{t.other}</Link>
            </nav>
            <p className="mt-8 text-sm font-semibold uppercase tracking-widest text-primary">{c.eyebrow}</p>
            <h1 className="mt-4 max-w-4xl text-4xl font-bold tracking-tight sm:text-5xl">{c.h1}</h1>
            <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted-foreground">{c.intro}</p>
            <a href="#calculateur" className={button + " mt-7"}>{t.jump} <span aria-hidden="true" className="ml-2">↓</span></a>
          </div>
        </header>
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-12">
          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <nav aria-label={t.onPage} className="rounded-2xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-semibold">{t.onPage}</p>
              {nav.map(item => <a key={item.id} href={"#" + item.id} className="block rounded-lg px-2 py-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">{item.label}</a>)}
            </nav>
          </aside>
          <article className="min-w-0 space-y-14">
            <section id="calculateur" className={section}>
              <h2 className={h2}>{c.calculatorTitle}</h2>
              <p className={body}>{c.calculatorIntro} {t.privacy}</p>
              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
                <p className="text-sm font-semibold text-primary">{c.formulaTitle}</p>
                <p className="mt-2 text-lg font-bold sm:text-xl">{c.formula}</p>
                <p className="mt-2 text-sm text-muted-foreground">{c.formulaExample}</p>
              </div>
              <div className="rounded-3xl border border-border bg-card p-5 sm:p-7" data-testid="guide-calculator">
                <p className="mb-4 text-xs font-medium text-muted-foreground">{t.example}</p>
                <div className="grid gap-4 sm:grid-cols-2">{calculator.fields.filter(f => !f.scenario).map(field)}</div>
                <fieldset className="mt-6 rounded-2xl border border-dashed border-border p-4">
                  <legend className="px-2 text-sm font-semibold">{t.scenario}</legend>
                  <div className="grid gap-4 sm:grid-cols-2">{calculator.fields.filter(f => f.scenario).map(field)}</div>
                </fieldset>
                <button type="button" onClick={() => setValues(defaults())} className="mt-5 min-h-11 rounded-lg px-3 text-sm font-semibold text-primary underline underline-offset-4">{t.reset}</button>
                {!result ? <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">{calculator.invalid[lang]}</p> :
                  <div className="mt-6 space-y-4" aria-live="polite">
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5" data-testid="guide-primary">
                      <p className="text-sm font-semibold">{result.primary.label[lang]}</p>
                      <strong className={"mt-2 block whitespace-nowrap text-4xl font-bold tabular-nums " + (result.primary.negative ? "text-destructive" : "text-primary")}>{format(result.primary)}</strong>
                      <p className="mt-2 text-sm text-muted-foreground">{result.primary.note[lang]}</p>
                    </div>
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">{result.rows.map(card)}</dl>
                    <div className="rounded-2xl border border-dashed border-border p-4" data-testid="guide-scenario">
                      <p className="text-sm font-semibold">{t.scenario}</p>
                      <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{result.scenario.rows.map(card)}</dl>
                      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{result.scenario.note[lang]}</p>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{t.legend}</p>
                  </div>}
              </div>
            </section>
            {c.sections.map(s => <section key={s.id} id={s.id} className={section}>
              <h2 className={h2}>{s.title}</h2>
              {s.paragraphs.map(text => <p key={text} className={body}>{text}</p>)}
              {s.points && <div className="space-y-4">{s.points.map(([title, text]) => <div key={title} className="border-l-2 border-primary/40 pl-4"><h3 className="font-semibold">{title}</h3><p className={"mt-1.5 " + body}>{text}</p></div>)}</div>}
            </section>)}
            <section className="rounded-3xl border border-primary/30 bg-primary/5 p-6 sm:p-8">
              <h2 className="text-2xl font-bold">{t.ctaTitle}</h2>
              <p className="mt-3 leading-relaxed">{t.cta}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to={marketingGuideGrowthPath(lang)} className={button}>{t.growth}</Link>
                <Link to="/entrepreneurs" onClick={() => setLang(lang)} className="inline-flex min-h-12 items-center justify-center rounded-full border border-primary/30 bg-background px-5 py-3 text-center font-semibold">{t.profile}</Link>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">{fr ? <><span className="whitespace-nowrap font-semibold">350&nbsp;$&nbsp;CA</span> + taxes&nbsp;: profil et 12 mois de présence IA sur UNPRO. L’activation de base ne comprend aucun rendez-vous. Plans de rendez-vous distincts, conditions présentées avant engagement. Aucun contrat ni rendement garanti.</> : <><span className="whitespace-nowrap font-semibold">CAD&nbsp;$350</span> + tax: profile and 12 months of AI presence on UNPRO. The base activation includes no appointments. Separate appointment plans, terms shown before commitment. No contracts or returns guaranteed.</>}</p>
            </section>
            <section id="faq" className={section}>
              <h2 className={h2}>{t.faq}</h2>
              <div className="divide-y divide-border rounded-2xl border border-border bg-card px-5">
                {c.faq.map(([q, a]) => <details key={q} className="py-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className={"mt-3 " + body}>{a}</p></details>)}
              </div>
            </section>
            <nav aria-label={t.guides} className="space-y-4">
              <h2 className="text-xl font-semibold">{t.guides}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {MARKETING_GUIDE_ORDER.filter(id => id !== guide).map(id => <Link key={id} to={MARKETING_GUIDE_PATHS[id][lang]} className="rounded-2xl border border-border bg-card p-4 hover:border-primary/40"><span className="font-semibold text-primary underline underline-offset-4">{MARKETING_GUIDE_LINKS[id][lang].label}</span><span className="mt-1 block text-sm text-muted-foreground">{MARKETING_GUIDE_LINKS[id][lang].context}</span></Link>)}
              </div>
            </nav>
          </article>
        </div>
      </div>
    </MainLayout>
  );
}
