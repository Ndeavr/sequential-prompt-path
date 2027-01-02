/**
 * UNPRO Connect — embed frame for one allowlisted calculator.
 * Renders the existing calculator (same component, same formula) with the UNPRO logo and attribution,
 * without site navigation, Clara or account step. Never indexed: the original page stays canonical.
 */
import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import UnproLogo from "@/components/brand/UnproLogo";
import { LanguageContext } from "@/components/ui/LanguageToggle";
import { DEFAULT_ATTIC_DRAFT, type AtticDraft } from "@/lib/atticIntelligence";
import { EmbedModeContext } from "@/features/connect/EmbedModeContext";
import { isEmbedPath } from "@/features/connect/embedPath";
import { trackConnect } from "@/features/connect/track";
import {
  CONNECT_COPY, PUBLIC_ORIGIN, WIDGETS, embedPath, isAdCostChannel, isWidgetId, widgetSourcePath, withReferral,
  type ReferralContent, type WidgetId, type WidgetLang,
} from "@/features/connect/widgetRegistry";
import "@/features/connect/embed.css";

const TaxCalculatorQuebec = lazy(() => import("@/components/calculators/TaxCalculatorQuebec"));
const AtticCalculator = lazy(() => import("@/components/calculators/AtticCalculator"));
const AdCostCalculator = lazy(() => import("@/features/adAlternatives/AdCostCalculator"));
const HeatPumpWidget = lazy(() => import("./HeatPumpWidget"));
const PageContractorRoas = lazy(() => import("@/pages/marketing/PageContractorRoas"));
const PageSubventionCalculator = lazy(() => import("@/pages/calculators/PageSubventionCalculator"));
const PageRenovationEstimator = lazy(() => import("@/pages/calculators/PageRenovationEstimator"));

/** Widgets that reuse a whole page: the page marks its calculator and the frame hides the rest. */
const PAGE_WIDGETS: ReadonlySet<WidgetId> = new Set(["roas", "grants", "renovation"]);
const NOINDEX = "noindex, follow";

function openOnUnpro(path: string, widget: WidgetId, content: ReferralContent) {
  window.open(withReferral(path, widget, content), "_blank", "noopener,noreferrer");
  trackConnect("project.widget_referral_click", { widget, target: content });
}

function AtticWidget({ lang, onOpen }: { lang: WidgetLang; onOpen: () => void }) {
  const [draft, setDraft] = useState<AtticDraft>({ ...DEFAULT_ATTIC_DRAFT });
  return <AtticCalculator draft={draft} lang={lang} onChange={setDraft} onFind={onOpen} onReset={() => setDraft({ ...DEFAULT_ATTIC_DRAFT })} />;
}

function WidgetBody({ widget, lang, variant, onOpen }: { widget: WidgetId; lang: WidgetLang; variant: string | null; onOpen: () => void }) {
  switch (widget) {
    case "tax-qc": return <TaxCalculatorQuebec />;
    case "attic-grant": return <AtticWidget lang={lang} onOpen={onOpen} />;
    case "ad-cost": return <AdCostCalculator lang={lang} channel={isAdCostChannel(variant) ? variant : "google-ads"} onClaraDraft={onOpen} />;
    case "heat-pump-revenue": return <HeatPumpWidget lang={lang} planHref={widgetSourcePath(widget, lang)} onOpen={onOpen} />;
    case "roas": return <PageContractorRoas />;
    case "grants": return <PageSubventionCalculator />;
    case "renovation": return <PageRenovationEstimator />;
  }
}

export default function PageWidgetEmbed({ lang }: { lang: WidgetLang }) {
  const { widgetId } = useParams();
  const [params] = useSearchParams();
  const measured = useRef<HTMLDivElement>(null);
  const valid = isWidgetId(widgetId);
  const widget = valid ? widgetId : null;
  const variant = params.get("canal");
  const served = widget && WIDGETS[widget].langs.includes(lang) ? lang : "fr";
  const sourcePath = widget ? widgetSourcePath(widget, served, variant) : "/";

  // Never indexed; the original calculator page stays the canonical address, whatever the reused page sets.
  useEffect(() => {
    const canonical = PUBLIC_ORIGIN + sourcePath;
    const enforce = () => {
      const robots = document.head.querySelectorAll<HTMLMetaElement>('meta[name="robots"]');
      if (robots.length === 0) {
        const meta = document.createElement("meta"); meta.name = "robots"; meta.content = NOINDEX; document.head.appendChild(meta);
      } else robots.forEach(meta => { if (meta.content !== NOINDEX) meta.content = NOINDEX; });
      const links = document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]');
      if (links.length === 0) {
        const link = document.createElement("link"); link.rel = "canonical"; link.href = canonical; document.head.appendChild(link);
      } else links.forEach((link, i) => { if (i > 0) link.remove(); else if (link.getAttribute("href") !== canonical) link.setAttribute("href", canonical); });
      document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach(link => link.remove());
    };
    enforce();
    const observer = new MutationObserver(enforce);
    observer.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["content", "href"] });
    return () => {
      observer.disconnect();
      document.head.querySelectorAll<HTMLMetaElement>('meta[name="robots"]').forEach(meta => { meta.content = "index,follow"; });
    };
  }, [sourcePath]);

  useEffect(() => {
    if (!widget) return;
    document.documentElement.lang = served === "fr" ? "fr-CA" : "en-CA";
    if (!PAGE_WIDGETS.has(widget)) document.title = `${WIDGETS[widget].copy[served].name} | UNPRO`;
    trackConnect("project.widget_load", { widget, lang: served, framed: window.self !== window.top });
  }, [widget, served]);

  // Tells the host page how tall the calculator is. Carries a height only, never an input.
  useEffect(() => {
    const node = measured.current;
    if (!node || !widget || window.self === window.top || typeof ResizeObserver === "undefined") return;
    let last = 0;
    const post = () => {
      const height = Math.ceil(node.scrollHeight);
      if (height === last) return;
      last = height;
      window.parent.postMessage({ source: "unpro-connect", type: "resize", widget, height }, "*");
    };
    const observer = new ResizeObserver(post);
    observer.observe(node);
    post();
    return () => observer.disconnect();
  }, [widget]);

  // A calculator action that leaves the frame opens UNPRO in a new tab and the frame keeps the calculator.
  useEffect(() => () => {
    if (window.self === window.top || isEmbedPath(window.location.pathname)) return;
    const { pathname, search } = window.location;
    if (widget) window.open(withReferral(pathname + search, widget, "link"), "_blank", "noopener,noreferrer");
    window.history.back();
  }, [widget]);

  if (!widget) {
    return <main className="home-light flex min-h-screen items-center justify-center bg-background p-6 text-center text-foreground"><p role="alert">{CONNECT_COPY[lang].notFound}</p></main>;
  }
  if (served !== lang) return <Navigate to={embedPath(widget, served, variant)} replace />;

  const c = CONNECT_COPY[served];
  const def = WIDGETS[widget];
  const claraPath = def.audience === "homeowner" ? `/conversation${served === "en" ? "?lang=en" : ""}` : "/entrepreneurs";
  const open = () => openOnUnpro(sourcePath, widget, "continue");

  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute("href") ?? "";
    if (!href || href.startsWith("#") || /^(mailto|tel|sms):/i.test(href)) return;
    const own = anchor.dataset.embedLink as ReferralContent | undefined;
    if (own) { trackConnect("project.widget_referral_click", { widget, target: own }); return; }
    event.preventDefault();
    event.stopPropagation();
    const url = new URL(href, window.location.origin);
    if (url.origin === window.location.origin || url.origin === PUBLIC_ORIGIN) openOnUnpro(url.pathname + url.search + url.hash, widget, "link");
    else window.open(url.href, "_blank", "noopener,noreferrer");
  };

  const linkClass = "inline-flex min-h-11 items-center rounded px-1 font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  return (
    <EmbedModeContext.Provider value={{ widget, lang: served }}>
      <LanguageContext.Provider value={{ lang: served, setLang: () => {} }}>
        <div data-embed-root={PAGE_WIDGETS.has(widget) ? "page" : "component"} data-widget={widget} lang={served === "fr" ? "fr-CA" : "en-CA"}
          className="home-light relative z-10 min-h-screen bg-background text-foreground" onClickCapture={onClickCapture}>
          <div ref={measured}>
            <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3">
              <a data-embed-link="attribution" href={withReferral("/", widget, "attribution")} target="_blank" rel="nofollow noopener" aria-label="UNPRO">
                <UnproLogo size={104} />
              </a>
              <h1 className="min-w-0 text-sm font-semibold leading-snug sm:text-base">{def.copy[served].name}</h1>
            </header>
            <main data-embed-body className="mx-auto w-full px-3 py-4 sm:px-5" style={{ maxWidth: def.maxWidth }}>
              <Suspense fallback={<p role="status" className="py-10 text-center text-sm text-muted-foreground">…</p>}>
                <WidgetBody widget={widget} lang={served} variant={variant} onOpen={open} />
              </Suspense>
            </main>
            <footer className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-t border-border px-4 py-2 text-sm">
              <a data-embed-link="attribution" data-testid="embed-attribution" href={withReferral("/", widget, "attribution")} target="_blank" rel="nofollow noopener" className={linkClass}>{c.attribution}</a>
              <a data-embed-link="clara" data-testid="embed-clara" href={withReferral(claraPath, widget, "clara")} target="_blank" rel="nofollow noopener" className={linkClass}>{c.clara[def.audience]}</a>
            </footer>
          </div>
        </div>
      </LanguageContext.Provider>
    </EmbedModeContext.Provider>
  );
}
