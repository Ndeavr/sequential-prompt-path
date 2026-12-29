import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowDown, ArrowRight, Bot, ChevronDown, Home, PlugZap, ShieldCheck, Sparkles } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";
import SeoHead from "@/seo/components/SeoHead";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { MCP_COPY, MCP_ROUTES, MCP_SOURCES, mcpActionHref, mcpOpposite, type McpLang } from "@/seo/mcpContent";
import { mcpJsonLd } from "@/seo/mcpSeo";

const icons = [Bot, PlugZap, ShieldCheck, Home];
const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-center font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
const secondary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-center font-semibold text-foreground transition hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
const heading = "text-balance text-2xl font-semibold tracking-tight sm:text-3xl";

export default function PageMcp({ lang = "fr" }: { lang?: McpLang }) {
  const { setLang } = useLanguage();
  const c = MCP_COPY[lang], fr = lang === "fr", alternate = mcpOpposite(lang);
  const section = (s: { title: string; paragraphs: string[] }) => (
    <section className="space-y-4">
      <h2 className={heading}>{s.title}</h2>
      {s.paragraphs.map(p => <p key={p} className="leading-relaxed text-muted-foreground">{p}</p>)}
    </section>
  );
  return (
    <MainLayout hideMemorySection>
      <SeoHead title={c.title} description={c.description} canonical={"https://unpro.ca" + MCP_ROUTES[lang]}
        lang={fr ? "fr-CA" : "en-CA"} englishCanonical="https://unpro.ca/en/mcp"
        frenchCanonical="https://unpro.ca/mcp" ogType="article" />
      <Helmet>
        {mcpJsonLd(lang).map(data => <script key={data["@type"]} type="application/ld+json">{JSON.stringify(data).replace(/</g, "\\u003c")}</script>)}
      </Helmet>
      <article lang={fr ? "fr-CA" : "en-CA"} className="mx-auto max-w-6xl px-4 pb-20 text-foreground sm:px-6">
        <nav aria-label={fr ? "Fil d’Ariane" : "Breadcrumb"} className="flex items-center justify-between gap-4 py-5 text-sm">
          <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <Link className="hover:underline" to="/">{fr ? "Accueil" : "Home"}</Link>
            <span aria-hidden="true">/</span><span aria-current="page">MCP</span>
          </span>
          <Link to={MCP_ROUTES[alternate]} onClick={() => setLang(alternate)} hrefLang={alternate + "-CA"} className="rounded-full border border-border px-4 py-2 font-medium hover:border-primary">{c.alternate}</Link>
        </nav>
        <header className="relative overflow-hidden rounded-[2rem] border border-primary/20 bg-card/70 px-5 py-10 shadow-sm backdrop-blur-sm sm:px-10 sm:py-14 lg:px-12">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-primary/5" />
          <div className="relative grid items-center gap-9 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="min-w-0">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary"><Sparkles className="h-4 w-4" aria-hidden="true" /> Model Context Protocol</p>
              <h1 className="text-balance font-display text-4xl font-semibold leading-[1.07] tracking-tight sm:text-5xl lg:text-6xl">{c.h1}</h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{c.intro}</p>
              <p className="mt-5 rounded-xl border-l-4 border-primary bg-primary/5 px-4 py-3 text-sm leading-relaxed">{c.state}</p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Link to={mcpActionHref("/conversation", lang)} onClick={() => setLang(lang)} className={primary}>{c.ownerCta}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link>
                <Link to={mcpActionHref("/entrepreneurs", lang)} onClick={() => setLang(lang)} className={secondary}>{c.proCta}</Link>
              </div>
            </div>
            <section aria-label={c.diagramTitle} className="min-w-0 rounded-3xl border border-border bg-background/80 p-4 sm:p-6">
              <h2 className="mb-4 text-sm font-semibold leading-relaxed">{c.diagramTitle}</h2>
              <ol className="space-y-2">
                {c.diagram.map((step, i) => {
                  const Icon = icons[i];
                  return <li key={step.title}>
                    <div className={"flex items-start gap-3 rounded-2xl border p-3 " + (i === 2 ? "border-primary/40 bg-primary/10" : "border-border bg-card/70")}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                      <div className="min-w-0"><p className="font-semibold">{step.title}</p><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.text}</p></div>
                    </div>
                    {i < c.diagram.length - 1 && <ArrowDown className="mx-auto mt-2 h-4 w-4 text-primary" aria-hidden="true" />}
                  </li>;
                })}
              </ol>
            </section>
          </div>
        </header>

        <div className="mx-auto mt-12 max-w-4xl space-y-14 sm:mt-16">
          {section(c.definition)}
          <section className="rounded-3xl border border-border bg-card/60 p-5 sm:p-8">
            <h2 className={heading}>{c.example.title}</h2>
            <blockquote className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-5 text-lg font-medium leading-relaxed">{c.example.question}</blockquote>
            {c.example.paragraphs.map(p => <p key={p} className="mt-3 text-sm text-muted-foreground">{p}</p>)}
            <ol className="mt-6 space-y-4">
              {c.example.steps.map((step, i) => <li key={step} className="flex gap-3 leading-relaxed">
                <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{i + 1}</span>
                <p className="pt-1 text-muted-foreground">{step}</p>
              </li>)}
            </ol>
          </section>
          <section>
            <h2 className={heading}>{c.comparisonTitle}</h2>
            <dl className="mt-6 grid gap-3 sm:grid-cols-3">
              {c.comparison.map(row => (
                <div key={row.name} className={"rounded-2xl border p-5 " + (row.name === "MCP" ? "border-primary/30 bg-primary/5" : "border-border bg-card/60")}>
                  <dt className="text-sm font-semibold tracking-wide text-primary">{row.name}</dt>
                  <dd className="mt-3 text-xl font-semibold">{row.purpose}</dd>
                  <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{row.meaning}</dd>
                </div>
              ))}
            </dl>
          </section>
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="rounded-3xl border border-border bg-card/50 p-5 sm:p-7">
              <Home className="mb-5 h-7 w-7 text-primary" aria-hidden="true" />
              {section(c.owner)}
              <Link to={mcpActionHref("/conversation", lang)} onClick={() => setLang(lang)} className={primary + " mt-6 w-full"}>{c.ownerCta}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link>
            </div>
            <div className="rounded-3xl border border-primary/20 bg-card/50 p-5 sm:p-7">
              <ShieldCheck className="mb-5 h-7 w-7 text-primary" aria-hidden="true" />
              {section(c.pro)}
              <Link to={mcpActionHref("/entrepreneurs", lang)} onClick={() => setLang(lang)} className={primary + " mt-6 w-full"}>{c.proCta}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link>
            </div>
          </div>
          {section(c.security)}
          {section(c.tech)}
          <section>
            <h2 className={heading}>{c.faqTitle}</h2>
            <div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card/60">
              {c.faq.map(f => <details key={f.q} className="group px-4 py-4 sm:px-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                  <span>{f.q}</span><ChevronDown className="h-5 w-5 shrink-0 text-primary transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-3 pr-5 leading-relaxed text-muted-foreground">{f.a}</p>
              </details>)}
            </div>
          </section>
          <section className="border-t border-border pt-7">
            <h2 className="text-xl font-semibold">{c.sourceTitle}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {MCP_SOURCES.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">{s[lang]}</a></li>)}
            </ul>
          </section>
          <nav aria-label={c.relatedTitle}>
            <h2 className="text-xl font-semibold">{c.relatedTitle}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">{c.related.map(r => <Link key={r.path} to={r.path} onClick={() => setLang(lang)} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/60 p-4 font-medium hover:border-primary">
              {r.label}<ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            </Link>)}</div>
          </nav>
        </div>
      </article>
    </MainLayout>
  );
}
