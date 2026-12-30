/**
 * UNPRO — /scan-ia : analyse gratuite « Comment Clara présenterait-elle votre entreprise ? ».
 * Recherche par nom ou licence RBQ (fonction serveur en lecture seule), choix explicite
 * de l'entreprise, aperçu éditable gardé dans le navigateur, score de complétude
 * transparent, simulation identifiée, puis activation canonique existante.
 * Aucun compte, aucune écriture, aucun renseignement dans l'adresse.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, Check, Loader2, Search, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/components/ui/LanguageToggle";
import {
  activationHref, buildSimulation, classifyScanQuery, computeCompleteness, isFilled, manualProfile, MEMBER_SPACE_PATH, nextStepFor, parseList,
  profileFromResult, previewConfirmationNotice, readPreviewDraft, rememberForActivation, savePreviewDraft,
  type PreviewField, type PreviewProfile, type ScanCompanyResult,
} from "@/features/scanIA/companyPreview";
import { SCAN_COPY, SCAN_FAQ, SCAN_URL, scanJsonLd, type ScanLang } from "@/features/scanIA/scanLandingCopy";

type Status = "idle" | "loading" | "done" | "error";
const glass = "rounded-[28px] border border-white/10 bg-white/[0.04] backdrop-blur-xl";
const inputCls = "min-h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3 text-base text-white placeholder:text-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300";

function urlLang(sp: URLSearchParams): ScanLang | null {
  const v = (sp.get("lang") || "").toLowerCase();
  return v.startsWith("en") ? "en" : v.startsWith("fr") ? "fr" : null;
}

export default function PageScanIALanding() {
  const [sp] = useSearchParams();
  const { lang: siteLang, setLang } = useLanguage();
  const explicit = urlLang(sp);
  const lang: ScanLang = explicit ?? siteLang;
  const c = SCAN_COPY[lang];
  const ids = useId();
  const listId = `${ids}-list`;

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [results, setResults] = useState<ScanCompanyResult[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState<string | null>(null);
  const [entry] = useState(() => {
    const id = /^#fiche=([a-z0-9-]{1,140})$/.exec(window.location.hash)?.[1];
    const draft = readPreviewDraft();
    return { id, draft: !id || draft?.rbq === id ? draft : null };
  });
  const [profile, setProfile] = useState<PreviewProfile | null>(entry.draft);
  const [loadingEntry, setLoadingEntry] = useState(Boolean(entry.id && !entry.draft));
  const [failedEntry, setFailedEntry] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const intro = useRef<HTMLHeadingElement>(null);
  const [listText, setListText] = useState(() => ({ specialties: profile?.specialties.join(", ") ?? "", territory: profile?.territory.join(", ") ?? "" }));
  const requestRef = useRef(0);
  const previewRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => { if (explicit && explicit !== siteLang) setLang(explicit); }, [explicit, siteLang, setLang]);
  useEffect(() => { if (!loadingEntry && !failedEntry) savePreviewDraft(profile); }, [profile, loadingEntry, failedEntry]);
  useEffect(() => {
    if (!entry.id || entry.draft) return;
    const controller = new AbortController();
    fetch('/fiches/' + entry.id + '.json', { signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!data.name || !Array.isArray(data.specialties) || !Array.isArray(data.territory)) throw Error();
        if (!controller.signal.aborted) setProfile({ ...data, confirmationStatus: "unknown" });
      })
      .catch(() => { if (!controller.signal.aborted) setFailedEntry(true); })
      .finally(() => { if (!controller.signal.aborted) setLoadingEntry(false); });
    return () => controller.abort();
  }, [entry]);

  function changeCompany() {
    setAccepted(false); setFailedEntry(false); setProfile(null); setQ(""); setOpen(false);
    if (window.location.hash.startsWith("#fiche=")) history.replaceState(history.state, "", location.pathname + location.search);
    window.scrollTo({ top: 0 });
  }

  const query = useMemo(() => classifyScanQuery(q), [q]);
  /** Dernière option : la saisie manuelle est toujours offerte, même quand des résultats existent. */
  const optionCount = results.length + 1;

  async function search(text: string) {
    const id = ++requestRef.current;
    setStatus("loading"); setMessage(null);
    try {
      const { data, error } = await supabase.functions.invoke("scan-ia-company-search", { body: { q: text.trim() } });
      if (id !== requestRef.current) return;
      if (error || !data?.ok) { setResults([]); setStatus("error"); setOpen(true); setActive(-1); return; }
      setResults(Array.isArray(data.results) ? data.results : []);
      setStatus("done"); setOpen(true); setActive(-1);
    } catch {
      if (id !== requestRef.current) return;
      setResults([]); setStatus("error"); setOpen(true); setActive(-1);
    }
  }

  // Suggestions pendant la frappe (350 ms), annulées par toute nouvelle saisie.
  useEffect(() => {
    if (query.kind === "invalid") { requestRef.current++; setOpen(false); setStatus("idle"); return; }
    const t = window.setTimeout(() => void search(q), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  function show(next: PreviewProfile) {
    setAccepted(false); setProfile(next);
    setListText({ specialties: next.specialties.join(", "), territory: next.territory.join(", ") });
    setOpen(false); setActive(-1);
    requestAnimationFrame(() => { window.scrollTo(0, 0); intro.current?.focus({ preventScroll: true }); });
  }
  function choose(index: number) {
    if (index < results.length) show(profileFromResult(results[index]));
    else show(manualProfile(q, query.kind === "rbq" ? query.formatted : ""));
  }
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (query.kind === "invalid") { setMessage(c.tooShort); return; }
    if (open && active >= 0) { choose(active); return; }
    void search(q);
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") { setOpen(false); setActive(-1); return; }
    if (!open || status === "loading") return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % optionCount); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i <= 0 ? optionCount - 1 : i - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(optionCount - 1); }
  }

  function edit(field: PreviewField, value: string) {
    if (field === "name" || field === "rbq") setAccepted(false);
    setProfile((p) => {
      if (!p) return p;
      const next: PreviewProfile = { ...p, provenance: { ...p.provenance } };
      if (field === "specialties" || field === "territory") next[field] = parseList(value);
      else next[field] = value.slice(0, field === "projects" ? 200 : 160);
      if (isFilled(next, field)) next.provenance[field] = "declared"; else delete next.provenance[field];
      return next;
    });
  }

  const completeness = profile ? computeCompleteness(profile) : null;
  const confirmationNotice = profile ? previewConfirmationNotice(profile) : null;
  const simulation = profile ? buildSimulation(profile, lang) : null;
  const next = profile ? nextStepFor(profile, sp, lang) : null;
  const sourceLine = (source: PreviewProfile["source"], date: string | null) => `${c.sources[source]}${date ? ` · ${c.sourceDate(date)}` : ""}`;
  const tag = (field: PreviewField) => {
    const kind = profile && isFilled(profile, field) ? profile.provenance[field] ?? "declared" : "missing";
    const tone = kind === "public" ? "border-sky-300/40 text-sky-200" : kind === "declared" ? "border-emerald-300/40 text-emerald-200" : "border-amber-300/50 text-amber-200";
    return <span data-testid={`scan-tag-${field}`} className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone}`}>{c.tags[kind]}</span>;
  };
  const toggleHref = `/scan-ia?lang=${lang === "fr" ? "en" : "fr"}`;

  return (
    <div className="alex-immersive min-h-screen bg-[#050816] text-readable" lang={lang === "en" ? "en-CA" : "fr-CA"}>
      <Helmet htmlAttributes={{ lang: lang === "en" ? "en-CA" : "fr-CA" }}>
        <title>{c.title}</title>
        <meta name="description" content={c.description} />
        <link rel="canonical" href={SCAN_URL} />
        <meta property="og:title" content={c.title} />
        <meta property="og:description" content={c.description} />
        <meta property="og:url" content={SCAN_URL} />
        <meta property="og:type" content="website" />
        {scanJsonLd(lang).map((schema, i) => <script key={i} type="application/ld+json">{JSON.stringify(schema)}</script>)}
      </Helmet>

      <main className="relative mx-auto w-full max-w-2xl px-4 pb-24 pt-6 sm:px-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(circle_at_20%_10%,rgba(56,189,248,0.14),transparent_60%),radial-gradient(circle_at_85%_30%,rgba(129,140,248,0.12),transparent_60%)]" aria-hidden />
        <div className="relative flex min-h-11 items-center justify-between gap-3">
          <Link to="/entrepreneurs" className="inline-flex min-h-11 items-center text-sm font-semibold tracking-tight text-white">UNPRO</Link>
          <Link to={toggleHref} hrefLang={lang === "fr" ? "en" : "fr"} className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm text-white/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300">{c.other}</Link>
        </div>

        {loadingEntry ? <p role="status">{lang === "fr" ? "Ouverture de votre fiche…" : "Opening your profile…"}</p> :
        failedEntry ? <section role="alert">
          <p>{lang === "fr" ? "Impossible de charger la fiche." : "Could not load this profile."}</p>
          <button onClick={() => location.reload()} className="p-4 underline">{lang === "fr" ? "Réessayer" : "Retry"}</button>
          <button onClick={changeCompany} className="p-4 underline">{c.change}</button>
        </section> : profile ? (
          <section className={glass + " mt-5 p-5 text-center"} data-testid="company-validation">
            <p className="text-sm text-sky-200">{lang === "fr" ? "Votre fiche avec Clara" : "Your profile with Clara"}</p>
            <h1 ref={intro} tabIndex={-1} className="my-3 text-2xl font-semibold leading-tight text-white [overflow-wrap:anywhere]">{profile.name.trim() || c.previewTitle}</h1>
            <p className="text-white/85">{[profile.city, profile.rbq && "RBQ " + profile.rbq].filter(Boolean).join(" · ")}</p>
            {!accepted && profile.name.trim() && <>
              <p className="mt-5">{lang === "fr" ? "Est-ce bien votre entreprise ?" : "Is this your business?"}</p>
              <button className="mt-3 min-h-12 w-full rounded-2xl bg-sky-300 px-3 py-3 font-semibold text-slate-950" onClick={() => {
                setAccepted(true);
                requestAnimationFrame(() => {
                  const field = document.getElementById(ids + "-specialties");
                  field?.closest("div")?.scrollIntoView({ block: "center" });
                  field?.focus({ preventScroll: true });
                });
              }}>{lang === "fr" ? "Oui, continuer avec cette entreprise" : "Yes, continue with this business"}</button>
            </>}
            {accepted && <p role="status" className="mt-4 text-sky-200">{lang === "fr" ? "Entreprise sélectionnée" : "Business selected"}</p>}
            <button onClick={changeCompany} className="mt-2 min-h-11 text-sm text-sky-200 underline">{c.change}</button>
          </section>
        ) : (
        <section className="relative pt-8 text-center sm:pt-12">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs text-white/80 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />{c.eyebrow}
          </p>
          <h1 className="mt-5 text-balance text-[2rem] font-semibold leading-[1.1] tracking-[-0.04em] text-white sm:text-5xl">{c.h1}</h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-white/80">{c.sub}</p>

          <form onSubmit={onSubmit} role="search" className={`${glass} mt-7 p-3 text-left`}>
            <label htmlFor={`${ids}-q`} className="block px-1 pb-2 text-sm font-medium text-white">{c.label}</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id={`${ids}-q`} type="text" value={q} autoComplete="off" spellCheck={false} maxLength={80} enterKeyHint="search"
                role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
                aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
                aria-describedby={`${ids}-hint`}
                onChange={(e) => { setQ(e.target.value); setMessage(null); }} onKeyDown={onKeyDown}
                placeholder={c.placeholder} className={`${inputCls} flex-1`}
              />
              <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[18px] bg-sky-400 px-5 text-base font-semibold text-[#050816] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none">
                {status === "loading" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />}{c.submit}
              </button>
            </div>
            <p id={`${ids}-hint`} className="px-1 pt-2 text-xs text-white/70">{query.kind === "name" && query.numericOnly ? c.numericHint : c.hint}</p>
            <p role="status" aria-live="polite" className="px-1 text-sm text-white/90">
              {message ?? (status === "loading" ? c.searching : open && status === "done" ? (results.length ? c.resultsCount(results.length) : c.none) : open && status === "error" ? c.unavailable : "")}
            </p>

            {open && status !== "loading" && (
              <div className="mt-2">
                {results.length > 0 && <p className="px-1 pb-2 text-sm font-semibold text-white">{c.resultsTitle}</p>}
                <ul id={listId} role="listbox" aria-label={c.resultsTitle} className="space-y-2">
                  {results.map((r, i) => (
                    <li key={r.key} id={`${listId}-${i}`} role="option" aria-selected={active === i}
                      onClick={() => choose(i)} onMouseEnter={() => setActive(i)}
                      className={`cursor-pointer rounded-2xl border px-4 py-3 transition-colors ${active === i ? "border-sky-300 bg-sky-400/15" : "border-white/10 bg-white/[0.03]"}`}>
                      <span className="block break-words text-base font-semibold text-white">{r.name}</span>
                      <span className="block break-words text-sm text-white/80">{[r.city ?? r.region, r.rbq ? `RBQ ${r.rbq}` : null, r.specialties[0]].filter(Boolean).join(" · ")}</span>
                      <span className="block text-xs text-white/70">{sourceLine(r.source, r.source_date)}</span>
                    </li>
                  ))}
                  <li id={`${listId}-${results.length}`} role="option" aria-selected={active === results.length}
                    onClick={() => choose(results.length)} onMouseEnter={() => setActive(results.length)}
                    className={`cursor-pointer rounded-2xl border border-dashed px-4 py-3 transition-colors ${active === results.length ? "border-sky-300 bg-sky-400/15" : "border-white/25"}`}>
                    <span className="block text-base font-semibold text-white">{c.manual}</span>
                    <span className="block text-xs text-white/70">{c.manualNote}</span>
                  </li>
                </ul>
              </div>
            )}
          </form>
        </section>)}

        {profile && completeness && simulation && (
          <section aria-labelledby={`${ids}-preview`} className="mt-8 space-y-5" data-testid="scan-preview">
            {confirmationNotice && (
              <div role="status" aria-live="polite" data-testid="scan-confirmation-notice"
                className={confirmationNotice === "unconfirmed"
                  ? "rounded-2xl border border-red-300/30 border-t-2 border-t-red-400 bg-red-950/40 px-4 py-3 text-sm leading-relaxed text-red-100"
                  : "rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-white/90"}>
                {c.confirmationNotice[confirmationNotice]}
              </div>
            )}
            <div className={`${glass} p-5`}>
              <h2 id={`${ids}-preview`} ref={previewRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-white focus:outline-none">{c.previewTitle}</h2>
              <p className="mt-1 text-sm text-white/80">{c.previewLead}</p>
              <p className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/85" data-testid="scan-source-note">
                <span className="block font-semibold text-white">{sourceLine(profile.source, profile.sourceDate)}</span>
                {c.sourceNote[profile.source]}
                {profile.profilePath && <Link to={profile.profilePath} className="mt-1 block font-semibold text-sky-300 underline underline-offset-4">{c.viewProfile}</Link>}
              </p>
              <div className="mt-4 space-y-4">
                {(["name", "city", "specialties", "territory", "projects", "rbq"] as const).map((field) => {
                  const list = field === "specialties" || field === "territory";
                  const value = list ? listText[field] : profile[field];
                  const help = field === "specialties" || field === "territory" || field === "projects" ? c.help[field] : null;
                  return (
                    <div key={field}>
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor={`${ids}-${field}`} className="text-sm font-medium text-white">{c.fields[field]}</label>
                        {tag(field)}
                      </div>
                      <input id={`${ids}-${field}`} type="text" value={value} maxLength={200} autoComplete="off"
                        aria-describedby={help ? `${ids}-${field}-help` : undefined}
                        onChange={(e) => { if (list) setListText((t) => ({ ...t, [field]: e.target.value })); edit(field, e.target.value); }}
                        className={inputCls} />
                      {help && <p id={`${ids}-${field}-help`} className="mt-1 text-xs text-white/70">{help}</p>}
                    </div>
                  );
                })}
              </div>

            </div>

            <div className={`${glass} p-5`}>
              <div className="flex items-end justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">{c.scoreTitle}</h2>
                <p className="text-3xl font-bold tracking-tight text-white" data-testid="scan-score">{completeness.score}<span className="text-base font-medium text-white/70"> / 100</span></p>
              </div>
              <div role="progressbar" aria-label={c.scoreTitle} aria-valuemin={0} aria-valuemax={100} aria-valuenow={completeness.score} className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${completeness.score}%` }} />
              </div>
              <ul className="mt-4 space-y-2">
                {completeness.items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-start gap-2 text-white/90">
                      <Check className={`mt-0.5 h-4 w-4 shrink-0 ${item.filled ? "text-emerald-300" : "text-white/25"}`} aria-hidden />
                      <span className="break-words">{c.fields[item.id]}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-white/80">{item.earned} / {item.points}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-white/70">{c.scoreNote}</p>
            </div>

            <div className={`${glass} p-5`} data-testid="scan-simulation">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-white">{c.simTitle}</h2>
                <span className="rounded-full border border-amber-300/60 bg-amber-300/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-200">{c.simBadge}</span>
              </div>
              <p className="mt-4 ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-white/10 px-4 py-3 text-sm text-white">
                <span className="mb-0.5 block text-xs text-white/70">{c.simOwner}</span>{simulation.question}
              </p>
              <p className="mt-2 max-w-[92%] break-words rounded-2xl rounded-bl-md border border-sky-300/25 bg-sky-400/10 px-4 py-3 text-sm leading-relaxed text-white">
                <span className="mb-0.5 block text-xs font-semibold text-sky-200">Clara</span>{simulation.answer}
              </p>
              {simulation.missing.length > 0 && (
                <p className="mt-3 text-sm text-white/85">{c.simMissing} {simulation.missing.map((id) => c.fields[id].toLowerCase()).join(", ")}.</p>
              )}
              <p className="mt-3 text-xs leading-relaxed text-white/70">{c.simNote}</p>
            </div>

            {next && <div className={`${glass} p-5`} data-testid="scan-next-step" data-kind={next.kind}>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-sky-200">{c.next.title}</h2>
              <p className="mt-2 text-lg font-semibold leading-snug text-white">{c.next[next.kind].title}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/85">{c.next[next.kind].text}</p>
              <Link to={next.href} onClick={() => rememberForActivation(profile)} data-testid="scan-next-cta"
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-[18px] border border-sky-300/60 bg-sky-400/10 px-5 py-3 text-center text-base font-semibold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none">
                {c.next[next.kind].cta}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
              <Link to={MEMBER_SPACE_PATH} data-testid="scan-member-link" className="mt-2 flex min-h-11 items-center justify-center text-center text-sm font-semibold text-sky-300 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300">{c.next.member}</Link>
            </div>}

            <div className={`${glass} border-sky-300/30 p-5`} data-testid="scan-offer">
              <h2 className="text-xl font-semibold tracking-tight text-white">{c.offerTitle}</h2>
              <ul className="mt-3 space-y-2">
                {c.offerLines.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-sm text-white/90"><Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden /><span>{line}</span></li>
                ))}
              </ul>
              <Link to={activationHref(sp, lang)} onClick={() => rememberForActivation(profile)} data-testid="scan-activate"
                className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-sky-400 px-5 py-3 text-center text-base font-semibold text-[#050816] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none">
                {c.cta}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
              <p className="mt-3 text-xs leading-relaxed text-white/70">{c.offerResume}</p>
            </div>
          </section>
        )}

        <section aria-labelledby={`${ids}-faq`} className="mt-12">
          <h2 id={`${ids}-faq`} className="text-2xl font-semibold tracking-tight text-white">{c.faqTitle}</h2>
          <div className="mt-4 space-y-3">
            {SCAN_FAQ[lang].map((f) => (
              <details key={f.question} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                <summary className="min-h-11 cursor-pointer py-2 text-base font-semibold text-white">{f.question}</summary>
                <p className="pb-2 text-sm leading-relaxed text-white/85">{f.answer}</p>
              </details>
            ))}
          </div>
          <Link to="/scan-ia/scan" className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-sky-300 underline underline-offset-4">{c.wizard}</Link>
        </section>
      </main>
    </div>
  );
}
