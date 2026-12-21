import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import UnproLogo from '@/components/brand/UnproLogo';
import { useLanguage } from '@/components/ui/LanguageToggle';
import { contractorProfileEntryPath } from '@/lib/contractorProfileEntry';
import { AD_ALTERNATIVES_SIGNATURE } from '@/data/adAlternatives';
import { buildLocalContractDraft, findLocalContractGuide, LOCAL_COPY, LOCAL_HUB, localContractGuidesFor, type LocalUrgency } from '@/data/localContracts';
import { trackLocalContracts } from '@/features/localContracts/track';
import { localContractHreflang, localContractJsonLd } from '@/lib/localContractsSeo';
import NotFound from '@/pages/NotFound';

const Clara = lazy(() => import('@/components/home-light/ClaraConversationBox'));
const CLARA_ID = 'local-contracts-clara';
const URGENCIES: LocalUrgency[] = ['this-week', 'next-week', 'now'];
const link = 'inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4';
const h2 = 'text-2xl font-semibold sm:text-3xl';

export default function PageLocalContracts() {
  const { pathname } = useLocation();
  const guide = findLocalContractGuide(pathname);
  const { setLang } = useLanguage();
  const [urgency, setUrgency] = useState<LocalUrgency | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const lang = guide?.lang ?? 'fr';
  // The address decides the language, so Clara answers in the language of the guide.
  useEffect(() => { if (guide) setLang(lang); }, [guide, lang, setLang]);
  if (!guide) return <NotFound />;
  const fr = lang === 'fr', copy = LOCAL_COPY[lang], url = `https://unpro.ca${guide.path}`;

  const openClara = () => {
    trackLocalContracts({ trade: guide.trade, area: guide.area, lang, urgency });
    setDraft(buildLocalContractDraft(guide, urgency));
    // Bring Clara's composer into view with the draft in it. Nothing is sent here.
    let tries = 0;
    const reveal = () => {
      const field = document.getElementById(CLARA_ID)?.querySelector('textarea');
      if (field) { field.scrollIntoView({ block: 'center' }); field.focus({ preventScroll: true }); return; }
      if (tries++ < 30) window.setTimeout(reveal, 100);
    };
    window.setTimeout(reveal, 50);
  };

  return (
    <div className="home-light min-h-screen bg-background text-foreground">
      <Helmet>
        <html lang={fr ? 'fr-CA' : 'en-CA'} />
        <title>{guide.title}</title>
        <meta name="description" content={guide.description} />
        <link rel="canonical" href={url} />
        {localContractHreflang(guide).map(item => <link key={item.hreflang} rel="alternate" hrefLang={item.hreflang} href={item.href} />)}
        <meta property="og:title" content={guide.title} />
        <meta property="og:description" content={guide.description} />
        <meta property="og:url" content={url} />
        <meta property="og:type" content="article" />
        <meta name="twitter:title" content={guide.title} />
        <meta name="twitter:description" content={guide.description} />
        {localContractJsonLd(guide).map(data => <script key={data['@type']} type="application/ld+json">{JSON.stringify(data)}</script>)}
      </Helmet>
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-5">
        <Link to="/" aria-label="UNPRO"><UnproLogo size={110} variant="primary" animated={false} /></Link>
        <Link to={guide.alternate} hrefLang={fr ? 'en-CA' : 'fr-CA'} lang={fr ? 'en' : 'fr'} className={`${link} text-sm`}>{copy.other}</Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20">
        <article>
          <nav aria-label={fr ? 'Fil d’Ariane' : 'Breadcrumb'} className="text-sm">
            <Link to="/entrepreneurs" className="font-medium text-primary underline underline-offset-4">{fr ? 'Entrepreneurs' : 'Contractors'}</Link>
            <span aria-hidden="true"> / </span>
            <Link to={LOCAL_HUB[lang]} className="font-medium text-primary underline underline-offset-4">{copy.hub}</Link>
          </nav>
          <p className="mt-8 text-sm font-medium tracking-widest text-primary">{copy.eyebrow}</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-5xl">{guide.h1}</h1>
          <p className="mt-4 text-base text-muted-foreground">{copy.audience}</p>
          <div className="mt-6 rounded-3xl border border-border bg-card p-5 text-card-foreground sm:p-7">
            <p className="text-sm font-medium uppercase tracking-wider text-primary">{copy.answerLabel}</p>
            <p className="mt-2 text-lg leading-relaxed">{guide.answer}</p>
            <fieldset className="mt-5">
              <legend className="text-base font-medium">{copy.urgencyLegend}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {URGENCIES.map(value => (
                  <Button key={value} type="button" variant={urgency === value ? 'default' : 'outline'} aria-pressed={urgency === value}
                    className="h-auto min-h-11 whitespace-normal" onClick={() => setUrgency(current => (current === value ? null : value))}>
                    {copy.urgency[value]}
                  </Button>
                ))}
              </div>
            </fieldset>
            <div className="mt-5">
              <Button type="button" size="lg" className="h-auto min-h-12 w-full whitespace-normal sm:w-auto" aria-describedby="local-contracts-hint" onClick={openClara}>
                <MessageCircle className="mr-2 h-5 w-5 shrink-0" aria-hidden="true" />{copy.cta}
              </Button>
              <p id="local-contracts-hint" className="mt-2 text-sm text-muted-foreground">{copy.hint}</p>
            </div>
          </div>
          <div id={CLARA_ID} className="mt-6">
            {draft !== null && (
              <Suspense fallback={<p role="status" className="text-base">{copy.loading}</p>}>
                <Clara key={draft} forcedAudience="contractor" initialComposerText={draft} heading={copy.claraHeading} />
              </Suspense>
            )}
          </div>
          <section className="mt-12">
            <h2 className={h2}>{copy.planH2}</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-6 text-lg leading-relaxed">{guide.plan.map(step => <li key={step}>{step}</li>)}</ol>
          </section>
          <section className="mt-12">
            <h2 className={h2}>{guide.example.h2}</h2>
            {guide.example.paragraphs.map(text => <p key={text} className="mt-4 text-lg leading-relaxed">{text}</p>)}
          </section>
          <section className="mt-12">
            <h2 className={h2}>{copy.questionsH2}</h2>
            <ul className="mt-4 list-disc space-y-2 pl-6 text-lg leading-relaxed">{guide.questions.map(text => <li key={text}>{text}</li>)}</ul>
          </section>
          <section className="mt-12">
            <h2 className={h2}>{copy.claraH2}</h2>
            <p className="mt-4 text-lg leading-relaxed">{copy.clara}</p>
          </section>
          <section className="mt-12">
            <h2 className={h2}>{copy.faqH2}</h2>
            {guide.faq.map(item => (
              <div key={item.q} className="mt-6">
                <h3 className="text-xl font-semibold">{item.q}</h3>
                <p className="mt-2 text-lg leading-relaxed">{item.a}</p>
              </div>
            ))}
          </section>
          <section className="mt-12 rounded-3xl border border-border bg-card p-6 text-card-foreground sm:p-8">
            <p className="text-2xl font-semibold leading-snug sm:text-3xl">{AD_ALTERNATIVES_SIGNATURE[lang]}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-auto min-h-12 whitespace-normal"><Link to={contractorProfileEntryPath('', lang)}>{fr ? 'Préparer mon profil UNPRO' : 'Prepare my UNPRO profile'}</Link></Button>
              <Button asChild size="lg" variant="outline" className="h-auto min-h-12 whitespace-normal"><Link to="/entrepreneurs">{copy.space}</Link></Button>
            </div>
          </section>
          <nav aria-label={copy.relatedH2} className="mt-10 flex flex-col gap-1 text-base">
            <h2 className="text-xl font-semibold">{copy.relatedH2}</h2>
            {localContractGuidesFor(lang).filter(other => other.path !== guide.path).map(other => <Link key={other.path} to={other.path} className={link}>{other.navLabel}</Link>)}
            <Link to={LOCAL_HUB[lang]} className={link}>{copy.hubLink}</Link>
            <Link to={copy.leadsPath} className={link}>{copy.leadsLink}</Link>
          </nav>
        </article>
      </main>
    </div>
  );
}
