import { Link } from "react-router-dom";
import { ArrowRight, MessageSquareText } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";
import SeoHead from "@/seo/components/SeoHead";
import UnproLogo from "@/components/brand/UnproLogo";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { PUBLIC_PHONE } from "@/config/publicContact";
import { CLARA_SMS_PUBLIC_CTA, SMS_QUOTE_CARDS, SMS_QUOTE_COPY, SMS_QUOTE_PATHS, claraWebHref, smsHref, type SmsQuoteLang } from "@/features/smsQuote/smsQuoteCopy";
import SmsCardVisual from "@/features/smsQuote/SmsCardVisual";

const focus = " focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";
const primary = "inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-[18px] bg-primary px-6 py-3 text-center font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5" + focus;
const glass = "rounded-[28px] border border-border bg-card/60 backdrop-blur-sm";

/** Page « Un projet? Un texto. » — les liens texto n'existent que si `smsReady` est vrai (verrou de campagne). */
export default function PageSoumissionSms({ lang = "fr", smsReady = CLARA_SMS_PUBLIC_CTA }: { lang?: SmsQuoteLang; smsReady?: boolean }) {
  const { setLang } = useLanguage();
  const c = SMS_QUOTE_COPY[lang], other: SmsQuoteLang = lang === "fr" ? "en" : "fr", locale = lang === "fr" ? "fr-CA" as const : "en-CA" as const, origin = "https://unpro.ca";
  return (
    <MainLayout hideMemorySection>
      <SeoHead title={c.title} description={c.description} canonical={origin + SMS_QUOTE_PATHS[lang]} frenchCanonical={origin + SMS_QUOTE_PATHS.fr} englishCanonical={origin + SMS_QUOTE_PATHS.en} lang={locale} />
      <article lang={locale} className="mx-auto max-w-5xl px-4 pb-20 text-foreground sm:px-6" data-testid="sms-quote-page">
        <nav className="flex items-center justify-end py-4 text-sm">
          <Link to={SMS_QUOTE_PATHS[other]} onClick={() => setLang(other)} hrefLang={other + "-CA"} className={"inline-flex min-h-11 items-center rounded-full border border-border px-4 py-2 font-medium hover:border-primary" + focus}>{c.alternate}</Link>
        </nav>

        <header className={"relative overflow-hidden px-5 py-10 sm:px-10 sm:py-14 " + glass + " border-primary/20"}>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-primary/5" />
          <div className="relative grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <div className="min-w-0">
              <UnproLogo size={150} className="mb-6" />
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary"><MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />{c.eyebrow}</p>
              <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]">{c.h1}</h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">{c.lead}</p>
              {smsReady ? (
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <a href={smsHref("CLARA")} className={primary} data-testid="sms-quote-main-sms">{c.textCta}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
                  <p className="text-lg font-semibold">{c.numberLabel} <span className="whitespace-nowrap text-primary">{PUBLIC_PHONE.display}</span></p>
                </div>
              ) : (
                <div className="mt-7 space-y-4">
                  <p role="status" className="max-w-xl rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 font-semibold leading-relaxed" data-testid="sms-quote-soon">{c.soon}</p>
                  <Link to={claraWebHref("", lang).replace("q=&", "")} onClick={() => setLang(lang)} className={primary} data-testid="sms-quote-main-web">{c.webCta}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link>
                </div>
              )}
            </div>
            <div className="min-w-0">
              <SmsCardVisual lang={lang} smsReady={smsReady} />
            </div>
          </div>
        </header>

        <section className="mt-12">
          <h2 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">{c.cardsTitle}</h2>
          {smsReady && <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">{c.free}</p>}
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SMS_QUOTE_CARDS.map(card => {
              const inner = <>
                <span className="block text-lg font-semibold leading-snug">{card[lang]}</span>
                <span className="mt-3 flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-muted-foreground">{smsReady ? c.cardSms : c.keywordSoon}</span>
                    <span className="mt-1 inline-block rounded-xl bg-foreground px-3 py-1.5 font-mono text-sm font-bold tracking-wide text-background">{card.keyword}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">{smsReady ? c.textCta : c.cardWeb}<ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
                </span>
              </>;
              const cls = "block h-full min-h-[112px] p-5 transition-transform hover:-translate-y-0.5 hover:border-primary " + glass + focus;
              return <li key={card.keyword}>
                {smsReady
                  ? <a href={smsHref(card.keyword)} className={cls} data-testid="sms-quote-card">{inner}</a>
                  : <Link to={claraWebHref(card.fr, lang)} onClick={() => setLang(lang)} className={cls} data-testid="sms-quote-card">{inner}</Link>}
              </li>;
            })}
          </ul>
        </section>

        <section className="mt-14">
          <h2 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">{c.stepsTitle}</h2>
          <ol className="mt-6 space-y-3">
            {c.steps.map((s, i) => <li key={s} className={"flex items-center gap-4 p-4 sm:p-5 " + glass}>
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{i + 1}</span>
              <p className="leading-relaxed">{s}</p>
            </li>)}
          </ol>
        </section>
      </article>
    </MainLayout>
  );
}
