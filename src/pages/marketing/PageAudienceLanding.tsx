import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, Check, ChevronDown, Sparkles, X } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";
import SeoHead from "@/seo/components/SeoHead";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { AUDIENCE_LANDING_COPY, AUDIENCE_LANDING_PATHS, audienceLandingHref, audienceOpposite, type AudienceLandingId, type AudienceLang } from "@/seo/audienceLandings";
import { audienceLandingJsonLd } from "@/seo/audienceLandingsSeo";
import ProfileDrawAnimation from "@/components/marketing/ProfileDrawAnimation";
import jobSite from "@/assets/trades/renovation.jpg";

/** Existing photographs only; the alternative text lives with the copy. */
const HERO_IMAGE: Partial<Record<AudienceLandingId, string>> = { noSwitch: jobSite };

const focus = " focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
const primary = "inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-[18px] bg-primary px-6 py-3 text-center font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5" + focus;
const secondary = "inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-[18px] border border-border bg-card/70 px-6 py-3 text-center font-semibold text-foreground backdrop-blur-sm transition-transform hover:-translate-y-0.5 hover:border-primary" + focus;
const glass = "rounded-[28px] border border-border bg-card/60 backdrop-blur-sm";
const heading = "text-balance text-2xl font-semibold tracking-tight sm:text-3xl";

export default function PageAudienceLanding({ landing, lang = "fr" }: { landing: AudienceLandingId; lang?: AudienceLang }) {
  const { setLang } = useLanguage();
  const c = AUDIENCE_LANDING_COPY[landing][lang], fr = lang === "fr", other = audienceOpposite(lang), paths = AUDIENCE_LANDING_PATHS[landing];
  const image = c.imageAlt ? HERO_IMAGE[landing] : undefined, visual = Boolean(c.showcase || image), offersLate = Boolean(c.pillars || c.intro);
  const terms = (slot: string, cls = "") => c.terms && <p className={"text-sm leading-relaxed text-muted-foreground " + cls} data-testid={"audience-terms-" + slot}>
    {c.terms.text}{" "}<Link to={c.terms.path} onClick={() => setLang(lang)} className={"font-medium text-foreground underline underline-offset-4 hover:text-primary" + focus}>{c.terms.linkLabel}</Link>
  </p>;
  const locale = fr ? "fr-CA" : "en-CA", origin = "https://unpro.ca";
  const cta = (action: typeof c.primary, cls: string, slot: string) => (
    <Link to={audienceLandingHref(landing, action.to, lang)} onClick={() => setLang(lang)} className={cls} data-testid={"audience-cta-" + slot}>
      <span>{action.label}</span>{cls === primary && <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
    </Link>
  );
  const note = (slot: string, cls = "") => c.ctaNote && <p className={"text-sm font-medium text-muted-foreground " + cls} data-testid={"audience-cta-note-" + slot}>{c.ctaNote}</p>;
  const offers = c.offers && <section>
            <h2 className={heading}>{c.offers.title}</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {c.offers.items.map((o, i) => <div key={o.name} className={"p-5 sm:p-7 " + glass + (i === 0 ? " border-primary/30" : "")}>
                <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">{o.name}</h3>
                <p className="mt-3 text-3xl font-semibold tracking-tight"><span className={i === 0 ? "whitespace-nowrap" : ""}>{o.amount}</span></p>
                <p className="mt-2 text-sm font-medium">{o.note}</p>
                <p className="mt-3 leading-relaxed text-muted-foreground">{o.text}</p>
              </div>)}
            </div>
          </section>;
  return (
    <MainLayout hideMemorySection>
      <SeoHead title={c.title} description={c.description} canonical={origin + paths[lang]} frenchCanonical={origin + paths.fr} englishCanonical={origin + paths.en} lang={locale} />
      <Helmet>
        {audienceLandingJsonLd(landing, lang).map(data => <script key={data["@type"]} type="application/ld+json">{JSON.stringify(data).replace(/</g, "\\u003c")}</script>)}
      </Helmet>
      <article lang={locale} className={"mx-auto px-4 " + (visual ? "max-w-6xl" : "max-w-5xl") + " pb-20 text-foreground sm:px-6"} data-testid={"audience-landing-" + landing}>
        <nav aria-label={fr ? "Fil d’Ariane" : "Breadcrumb"} className="flex items-center justify-between gap-4 py-4 text-sm">
          <Link to={c.crumbPath} className={"inline-flex min-h-11 items-center text-muted-foreground hover:text-primary" + focus}>{c.crumb}</Link>
          <Link to={paths[other]} onClick={() => setLang(other)} hrefLang={other + "-CA"} className={"inline-flex min-h-11 items-center rounded-full border border-border px-4 py-2 font-medium hover:border-primary" + focus}>{c.alternate}</Link>
        </nav>

        <header className={"relative overflow-hidden px-5 py-10 sm:px-10 sm:py-14 " + glass + " border-primary/20" + (visual ? " alex-immersive text-foreground" : "")}>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-primary/5" />
          <div className={"relative" + (visual ? " grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-12" : "")}>
            <div className="min-w-0">
            <p className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary"><Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />{c.eyebrow}</p>
            <h1 className="font-display text-3xl font-semibold leading-[1.12] tracking-tight sm:text-5xl">
              {c.h1.map((line, i) => <span key={line} className={"block text-balance" + (i === c.h1.length - 1 && c.h1.length > 1 ? " text-primary" : "")}>{line}{i < c.h1.length - 1 ? " " : ""}</span>)}
            </h1>
            {c.tagline && <p className="mt-5 text-xl font-semibold sm:text-2xl">{c.tagline}</p>}
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{c.lead}</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{cta(c.primary, primary, "primary")}{c.secondary && cta(c.secondary, secondary, "secondary")}</div>
            {note("hero", "mt-3")}
            {terms("hero", "mt-5 max-w-2xl")}
            </div>
            {c.showcase && <ProfileDrawAnimation labels={c.showcase} className="-mx-2 w-auto min-w-0 sm:mx-auto sm:w-full sm:max-w-[420px]" />}
            {image && <img src={image} alt={c.imageAlt} width={1024} height={1024} decoding="async" className="aspect-[4/3] w-full min-w-0 rounded-[28px] border border-border object-cover object-bottom" />}
          </div>
        </header>

        <div className="mx-auto mt-12 max-w-4xl space-y-14 sm:mt-16">
          {c.pillars && <section>
            <h2 className={heading}>{c.pillars.title}</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {c.pillars.items.map(p => <div key={p.abbr} className={"p-5 sm:p-6 " + glass}>
                <p className="text-3xl font-semibold tracking-tight text-primary">{p.abbr}</p>
                <h3 className="mt-2 font-semibold">{p.name}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{p.text}</p>
              </div>)}
            </div>
          </section>}

          {c.intro && <section>
            <h2 className={heading}>{c.intro.title}</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">{c.intro.lead}</p>
            <ul className={"mt-5 divide-y divide-border " + glass}>
              {c.intro.items.map(item => <li key={item} className="flex gap-3 px-4 py-3.5 leading-relaxed sm:px-6">
                <X className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span>{item}</span>
              </li>)}
            </ul>
            <p className="mt-5 text-lg font-medium leading-relaxed">{c.intro.close}</p>
          </section>}

          {!offersLate && offers}

          <section>
            <h2 className={heading}>{c.stepsTitle}</h2>
            <ol className="mt-6 space-y-3">
              {c.steps.map((s, i) => <li key={s.title} className={"flex gap-4 p-4 sm:p-5 " + glass}>
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{i + 1}</span>
                <div className="min-w-0"><h3 className="font-semibold">{s.title}</h3><p className="mt-1 leading-relaxed text-muted-foreground">{s.text}</p></div>
              </li>)}
            </ol>
          </section>

          {!c.secondary && <div className="flex flex-col items-stretch gap-3 text-center sm:items-center" data-testid="audience-cta-band">
            {cta(c.primary, primary, "mid")}{note("mid")}
          </div>}

          {c.compare && <section>
            <h2 className={heading}>{c.compare.title}</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {([[c.compare.before, false], [c.compare.after, true]] as const).map(([col, good]) => <div key={col.title} className={"p-5 sm:p-7 " + glass + (good ? " border-primary/30 bg-primary/5" : "")}>
                <h3 className="font-semibold">{col.title}</h3>
                <ul className="mt-4 space-y-3">
                  {col.items.map(item => <li key={item} className="flex gap-3 leading-relaxed">
                    {good ? <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : <X className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    <span className={good ? "" : "text-muted-foreground"}>{item}</span>
                  </li>)}
                </ul>
              </div>)}
            </div>
          </section>}

          {c.blocks.map(b => <section key={b.title} className="space-y-4">
            <h2 className={heading}>{b.title}</h2>
            {b.paragraphs.map(p => <p key={p} className="leading-relaxed text-muted-foreground">{p}</p>)}
          </section>)}

          {offersLate && offers}
          {offersLate && terms("offer", "-mt-8")}

          <section className={"px-5 py-8 text-center sm:px-10 sm:py-10 " + glass + " border-primary/30 bg-primary/5"}>
            <h2 className={heading}>{c.closeTitle}</h2>
            <p className="mx-auto mt-3 max-w-xl leading-relaxed text-muted-foreground">{c.closeText}</p>
            <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">{cta(c.primary, primary, "close-primary")}{c.secondary && cta(c.secondary, secondary, "close-secondary")}</div>
            {note("close", "mt-3")}
            {terms("close", "mx-auto mt-5 max-w-xl")}
          </section>

          <section>
            <h2 className={heading}>{c.faqTitle}</h2>
            <div className={"mt-6 divide-y divide-border " + glass}>
              {c.faq.map(([q, a]) => <details key={q} className="group px-4 py-4 sm:px-6">
                <summary className={"flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold" + focus}>
                  <span>{q}</span><ChevronDown className="h-5 w-5 shrink-0 text-primary transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-3 pr-5 leading-relaxed text-muted-foreground">{a}</p>
              </details>)}
            </div>
          </section>

          <nav aria-label={c.relatedTitle}>
            <h2 className="text-xl font-semibold">{c.relatedTitle}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">{c.related.map(r => <Link key={r.path} to={r.path} onClick={() => setLang(lang)} className={"flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-border bg-card/60 p-4 font-medium hover:border-primary" + focus}>
              <span>{r.label}</span><ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            </Link>)}</div>
          </nav>
        </div>
      </article>
    </MainLayout>
  );
}
