import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import UnproLogo from '@/components/brand/UnproLogo';
import { useLanguage } from '@/components/ui/LanguageToggle';
import { contractorProfileEntryPath } from '@/lib/contractorProfileEntry';
import AdCostCalculator from '@/features/adAlternatives/AdCostCalculator';
import AddToSiteButton from '@/features/connect/AddToSiteButton';
import { AD_ALTERNATIVES_SIGNATURE, AD_ALTERNATIVES_TRADEMARK, findAdAlternative, namesAdPlatform, relatedAdAlternatives, type AdAlternativeSection } from '@/data/adAlternatives';
import { trackAdAlternative } from '@/features/adAlternatives/track';
import { adAlternativeHreflang, adAlternativeJsonLd } from '@/lib/adAlternativesSeo';
import { localContractGuidesFor } from '@/data/localContracts';
import NotFound from '@/pages/NotFound';

const Clara = lazy(() => import('@/components/home-light/ClaraConversationBox'));
const CLARA_ID = 'ad-alternative-clara';

function Section({ section }: { section: AdAlternativeSection }) {
  return (
    <section className="mt-12">
      <h2 className="text-2xl font-semibold sm:text-3xl">{section.h2}</h2>
      {section.paragraphs.map(text => <p key={text} className="mt-4 text-lg leading-relaxed">{text}</p>)}
      {section.bullets && <ul className="mt-4 list-disc space-y-2 pl-6 text-lg leading-relaxed">{section.bullets.map(text => <li key={text}>{text}</li>)}</ul>}
    </section>
  );
}

export default function PageAdAlternative() {
  const { pathname } = useLocation();
  const page = findAdAlternative(pathname);
  const { setLang } = useLanguage();
  const [draft, setDraft] = useState<string | null>(null);
  const lang = page?.lang ?? 'fr';
  // The address decides the language, so Clara answers in the language of the guide.
  useEffect(() => { if (page) setLang(lang); }, [page, lang, setLang]);
  if (!page) return <NotFound />;
  const fr = lang === 'fr';
  const url = `https://unpro.ca${page.path}`;

  const openClara = (summary: string) => {
    setDraft(summary);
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
        <title>{page.title}</title>
        <meta name="description" content={page.description} />
        <link rel="canonical" href={url} />
        {adAlternativeHreflang(page).map(link => <link key={link.hreflang} rel="alternate" hrefLang={link.hreflang} href={link.href} />)}
        <meta property="og:title" content={page.title} />
        <meta property="og:description" content={page.description} />
        <meta property="og:url" content={url} />
        <meta property="og:type" content="article" />
        <meta name="twitter:title" content={page.title} />
        <meta name="twitter:description" content={page.description} />
        {adAlternativeJsonLd(page).map(data => <script key={data['@type']} type="application/ld+json">{JSON.stringify(data)}</script>)}
      </Helmet>
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-5">
        <Link to="/" aria-label="UNPRO"><UnproLogo size={110} variant="primary" animated={false} /></Link>
        <Link to={page.alternate} hrefLang={fr ? 'en-CA' : 'fr-CA'} lang={fr ? 'en' : 'fr'} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">
          {fr ? 'English' : 'Français'}
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20">
        <article>
          <nav aria-label={fr ? 'Fil d’Ariane' : 'Breadcrumb'} className="text-sm">
            <Link to="/entrepreneurs" className="font-medium text-primary underline underline-offset-4">{fr ? 'Entrepreneurs' : 'Contractors'}</Link>
            <span aria-hidden="true"> / </span><span>{fr ? 'Alternatives' : 'Alternatives'}</span>
          </nav>
          <p className="mt-8 text-sm font-medium tracking-widest text-primary">{page.eyebrow}</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">{page.h1}</h1>
          <div className="mt-8 rounded-3xl border border-border bg-card p-5 text-card-foreground sm:p-7">
            <p className="text-sm font-medium uppercase tracking-wider text-primary">{page.answerLabel}</p>
            <p className="mt-2 text-lg leading-relaxed">{page.answer}</p>
            {page.cta && (
              <div className="mt-5">
                <Button type="button" size="lg" className="h-auto min-h-12 w-full whitespace-normal sm:w-auto" aria-describedby="ad-guide-cta-hint" onClick={() => { trackAdAlternative('ad_guide_clara_click', page.channel, lang); openClara(page.cta!.draft); }}>
                  <MessageCircle className="mr-2 h-5 w-5 shrink-0" aria-hidden="true" />{page.cta.label}
                </Button>
                <p id="ad-guide-cta-hint" className="mt-2 text-sm text-muted-foreground">{page.cta.hint}</p>
              </div>
            )}
            <a href="#calculateur" className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
              {fr ? 'Calculer mon coût par rendez-vous' : 'Calculate my cost per appointment'} <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          {page.sections.map(section => <Section key={section.h2} section={section} />)}
          <section className="mt-12">
            <h2 className="text-2xl font-semibold sm:text-3xl">{page.example.h2}</h2>
            <p className="mt-4 text-lg leading-relaxed">{page.example.intro}</p>
            <table className="mt-5 w-full border-collapse text-left text-base">
              <tbody>
                {page.example.rows.map(([label, value], index) => (
                  <tr key={label} className={`border-b border-border ${index >= 4 ? 'font-semibold' : ''}`}>
                    <th scope="row" className="py-3 pr-4 font-[inherit]">{label}</th>
                    <td className="whitespace-nowrap py-3 text-right tabular-nums">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {page.example.outcome.map(text => <p key={text} className="mt-4 text-lg leading-relaxed">{text}</p>)}
          </section>
          {page.after.map(section => <Section key={section.h2} section={section} />)}
          <div id="calculateur" className="mt-12 scroll-mt-6">
            <AdCostCalculator key={page.path} lang={lang} channel={page.channel} onClaraDraft={openClara} />
            <AddToSiteButton widget="ad-cost" lang={lang} variant={page.channel} className="mt-5" />
          </div>
          <div id={CLARA_ID} className="mt-6">
            {draft !== null && (
              <Suspense fallback={<p role="status" className="text-base">{fr ? 'Clara arrive…' : 'Clara is on her way…'}</p>}>
                <Clara key={draft} forcedAudience="contractor" initialComposerText={draft} heading={fr ? 'Discutez avec Clara' : 'Talk to Clara'} />
              </Suspense>
            )}
          </div>
          <section className="mt-12">
            <h2 className="text-2xl font-semibold sm:text-3xl">{page.faqTitle}</h2>
            {page.faq.map(item => (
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
              <Button asChild size="lg" variant="outline" className="h-auto min-h-12 whitespace-normal"><Link to="/entrepreneurs">{fr ? 'Voir l’espace entrepreneurs' : 'Visit the contractor space'}</Link></Button>
            </div>
          </section>
          <nav aria-label={fr ? 'À lire aussi' : 'Related reading'} className="mt-10 flex flex-col gap-3 text-base">
            {relatedAdAlternatives(page).map(other => <Link key={other.path} to={other.path} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{other.navLabel}</Link>)}
            <Link to={fr ? '/croissance' : '/en/croissance'} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{fr ? 'Calculer mes besoins en rendez-vous' : 'Calculate my appointment needs'}</Link>
          </nav>
          {page.channel === 'lead-buying' && (
            <nav aria-label={fr ? 'Guides locaux' : 'Local guides'} className="mt-10 flex flex-col gap-1 text-base">
              <h2 className="text-xl font-semibold">{fr ? 'Trouver des contrats par métier et territoire' : 'Find jobs by trade and area'}</h2>
              {localContractGuidesFor(lang).map(guide => <Link key={guide.path} to={guide.path} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{guide.navLabel}</Link>)}
            </nav>
          )}
          {namesAdPlatform(page) && <p className="mt-10 text-sm text-muted-foreground">{AD_ALTERNATIVES_TRADEMARK[lang]}</p>}
        </article>
      </main>
    </div>
  );
}
