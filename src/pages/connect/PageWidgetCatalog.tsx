/** UNPRO Connect — public catalog of the calculators that can be added to another website. */
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import MainLayout from "@/layouts/MainLayout";
import SeoHead from "@/seo/components/SeoHead";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import AddToSiteButton from "@/features/connect/AddToSiteButton";
import { trackConnect } from "@/features/connect/track";
import {
  CONNECT_CATALOG_PATHS, CONNECT_COPY, PUBLIC_ORIGIN, WIDGET_IDS, WIDGETS, widgetLang, widgetSourcePath,
  type WidgetAudience, type WidgetLang,
} from "@/features/connect/widgetRegistry";

const FILTERS = ["all", "homeowner", "contractor"] as const;
type Filter = (typeof FILTERS)[number];
const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function PageWidgetCatalog({ lang }: { lang: WidgetLang }) {
  const c = CONNECT_COPY[lang], t = c.catalog;
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const rawFilter = params.get("public");
  const filter: Filter = (FILTERS as readonly string[]).includes(rawFilter ?? "") ? (rawFilter as Filter) : "all";
  const setParam = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });

  useEffect(() => { trackConnect("project.widget_catalog_view", { lang }); }, [lang]);

  const needle = normalize(query.trim());
  const widgets = WIDGET_IDS.map(id => WIDGETS[id]).filter(widget => {
    if (filter !== "all" && widget.audience !== (filter as WidgetAudience)) return false;
    const copy = widget.copy[lang];
    return !needle || normalize(`${copy.name} ${copy.summary}`).includes(needle);
  });

  return (
    <MainLayout hideMemorySection>
      <SeoHead title={t.title} description={t.description} canonical={PUBLIC_ORIGIN + CONNECT_CATALOG_PATHS[lang]}
        frenchCanonical={PUBLIC_ORIGIN + CONNECT_CATALOG_PATHS.fr} englishCanonical={PUBLIC_ORIGIN + CONNECT_CATALOG_PATHS.en}
        lang={lang === "fr" ? "fr-CA" : "en-CA"} />
      <div lang={lang === "fr" ? "fr-CA" : "en-CA"} className="home-light bg-background text-foreground">
        <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
          <header className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold uppercase tracking-widest text-primary">{t.eyebrow}</p>
              <Link to={CONNECT_CATALOG_PATHS[lang === "fr" ? "en" : "fr"]} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-semibold"
                aria-label={lang === "fr" ? "Read this page in English" : "Lire cette page en français"}>{lang === "fr" ? "English" : "Français"}</Link>
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{t.h1}</h1>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">{t.lead}</p>
          </header>

          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 sm:max-w-sm">
              <label htmlFor="widget-search" className="mb-1.5 block text-sm font-semibold">{t.search}</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="widget-search" type="search" value={query} onChange={event => setParam("q", event.target.value)} className="h-12 pl-9 text-base" />
              </div>
            </div>
            <div role="group" aria-label={t.filterLabel} className="flex flex-wrap gap-2">
              {FILTERS.map(id => (
                <button key={id} type="button" aria-pressed={filter === id} onClick={() => setParam("public", id === "all" ? "" : id)}
                  className={`min-h-11 rounded-full border px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${filter === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/60"}`}>
                  {t.filters[id]}
                </button>
              ))}
            </div>
          </div>

          <p role="status" className="mt-5 text-sm text-muted-foreground">{widgets.length === 0 ? t.empty : t.count(widgets.length)}</p>
          <ul className="mt-4 grid gap-5 sm:grid-cols-2" data-testid="widget-list">
            {widgets.map(widget => {
              const copy = widget.copy[lang];
              return (
                <li key={widget.id} className="min-w-0">
                  <Card className="flex h-full flex-col">
                    <CardHeader className="space-y-3">
                      <Badge variant="secondary" className="w-fit">{t.filters[widget.audience]}</Badge>
                      <h2 className="text-xl font-semibold leading-snug">{copy.name}</h2>
                      <CardDescription className="text-base leading-relaxed">{copy.summary}</CardDescription>
                    </CardHeader>
                    <CardContent className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3">
                      <AddToSiteButton widget={widget.id} lang={lang} className="!justify-start" />
                      <Link to={widgetSourcePath(widget.id, widgetLang(widget.id, lang))} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">{t.open}</Link>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>

          <section className="mt-12 max-w-3xl space-y-4">
            <h2 className="text-2xl font-bold">{t.howTitle}</h2>
            <ol className="list-decimal space-y-2 pl-5 leading-relaxed">{t.how.map(step => <li key={step}>{step}</li>)}</ol>
            <p className="text-sm leading-relaxed text-muted-foreground">{c.attributionNote}</p>
          </section>
        </div>
      </div>
    </MainLayout>
  );
}
