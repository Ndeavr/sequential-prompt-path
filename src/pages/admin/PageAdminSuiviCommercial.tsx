/**
 * UNPRO — Suivi commercial (/admin/suivi-commercial)
 * Daily sales view on the live CRM. Read model: src/lib/salesFollowup/model.ts.
 * No sending, booking or payment control exists on this page.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarClock, RefreshCw, Search, UserRound } from "lucide-react";
import LanguageToggle, { useLanguage } from "@/components/ui/LanguageToggle";
import {
  applyFilters, computeKpis, dueBucket, facet, myDay, workList,
  type DueFilter, type SalesFilters, type SalesRecord,
} from "@/lib/salesFollowup/model";
import { salesCopy, type Lang, type SalesCopy } from "@/lib/salesFollowup/i18n";
import { loadSalesFollowup, SalesAccessDeniedError, type SalesFollowupData } from "@/services/salesFollowupService";
import SalesRecordDrawer, { ProofBadge } from "@/components/admin/sales/SalesRecordDrawer";
import { fmtDate } from "@/lib/salesFollowup/format";

const TABS = ["day", "owners", "contractors", "conversions", "quality"] as const;
type Tab = (typeof TABS)[number];
const ALL = "__all";
const PAGE_SIZE = 60;
const FILTER_KEYS = ["q", "city", "service", "qualification", "status", "priority", "owner", "due"] as const;

function Kpi({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <Card>
      <CardContent className="p-3">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`mt-1 text-xl font-bold tabular-nums ${tone ?? ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function FilterSelect({ label, value, onChange, options, allLabel }: {
  label: string; value: string; onChange: (v: string) => void; allLabel: string;
  options: { value: string; label: string; n?: number }[];
}) {
  return (
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)}>
      <SelectTrigger className="h-11" aria-label={label}>
        <span className="truncate text-left"><span className="text-muted-foreground">{label} : </span><SelectValue /></span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}{o.n !== undefined ? ` (${o.n})` : ""}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function RecordCard({ r, t, lang, onOpen, ownerName }: { r: SalesRecord; t: SalesCopy; lang: Lang; onOpen: () => void; ownerName: string | null }) {
  const bucket = dueBucket(r.dueAt, new Date());
  return (
    <button type="button" onClick={onOpen} data-testid="sales-record" className="w-full rounded-lg border border-border/60 bg-card p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{r.name}</p>
          <p className="truncate text-xs text-muted-foreground">{[r.city, r.service].filter(Boolean).join(" · ") || "—"}</p>
        </div>
        <Badge variant={r.status === "converted" ? "default" : "secondary"} className="shrink-0">{t.status[r.status]}</Badge>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><UserRound className="h-3.5 w-3.5" />{ownerName ?? t.unassigned}</span>
        <span className={`flex items-center gap-1 ${bucket === "overdue" ? "font-semibold text-destructive" : ""}`}>
          <CalendarClock className="h-3.5 w-3.5" />
          {r.dueAt ? `${fmtDate(r.dueAt, lang)}${bucket === "overdue" ? ` · ${t.due.overdue}` : ""}` : t.due.none}
        </span>
        {r.nextAction && r.nextAction !== "none" && <span>{t.actions[r.nextAction] ?? r.nextAction}</span>}
        {r.priority && <span>{t.priority[r.priority] ?? r.priority}</span>}
      </div>
      {(r.sources.length > 1 || r.siblingProjects > 0) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {[r.sources.length > 1 ? `${r.sources.length - 1} ${t.duplicates}` : null, r.siblingProjects > 0 ? `${r.siblingProjects} ${t.projects}` : null].filter(Boolean).join(" · ")}
        </p>
      )}
    </button>
  );
}

export default function PageAdminSuiviCommercial() {
  const { lang, setLang } = useLanguage();
  const t = salesCopy[lang];
  const [params, setParams] = useSearchParams();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const tab: Tab = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? (params.get("tab") as Tab) : "day";
  const filters: SalesFilters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as SalesFilters;
  const setParam = (k: string, v: string) => {
    setLimit(PAGE_SIZE);
    setParams((prev) => { const n = new URLSearchParams(prev); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  };

  const q = useQuery({ queryKey: ["sales-followup"], queryFn: loadSalesFollowup, staleTime: 30_000, retry: false });
  const data = q.data;
  const records = useMemo(() => data?.records ?? [], [data]);
  const now = useMemo(() => new Date(), [data?.loadedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const kpis = useMemo(() => computeKpis(records, now), [records, now]);
  const base = useMemo(() => {
    if (tab === "owners") return workList(records, "proprietaire");
    if (tab === "contractors") return workList(records, "entrepreneur");
    if (tab === "day") return myDay(records, now, filters.owner === "me" ? data?.me ?? null : null);
    if (tab === "conversions") return records.filter((r) => Object.values(r.conversions).some((p) => p.state !== "none"));
    return [];
  }, [tab, records, now, filters.owner, data?.me]);
  const filtered = useMemo(() => applyFilters(base, filters, now, data?.me ?? null), [base, params, now, data?.me]); // eslint-disable-line react-hooks/exhaustive-deps

  const adminName = (id: string | null) => (id ? data?.admins.find((a) => a.id === id)?.name ?? id.slice(0, 8) : null);
  const ownerLabel = (r: SalesRecord) => adminName(r.ownerId) ?? (r.affiliateId ? `${t.affiliate} : ${data?.affiliateNames[r.affiliateId] ?? "—"}` : null);
  const open = records.find((r) => r.key === openKey) ?? null;
  const hasFilters = FILTER_KEYS.some((k) => params.get(k));

  const tabLabel = (k: Tab) => t.tabs[k];
  const dueOptions = (["overdue", "today", "week", "none"] as DueFilter[]).map((v) => ({ value: v, label: t.due[v] }));

  return (
    <div className="space-y-4 p-3 md:p-6" data-testid="sales-followup-page">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold md:text-2xl">{t.title}</h1>
          <p className="text-sm text-muted-foreground">{t.subtitle}</p>
          {data && <p className="text-xs text-muted-foreground">{t.loadedAt} {fmtDate(data.loadedAt, lang, true)}</p>}
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle lang={lang} onChange={setLang} />
          <Button variant="outline" className="h-11" onClick={() => q.refetch()} disabled={q.isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} />{t.refresh}
          </Button>
        </div>
      </header>

      <nav className="flex gap-1.5 overflow-x-auto pb-1" aria-label={t.title}>
        {TABS.map((k) => (
          <Button key={k} variant={tab === k ? "default" : "outline"} className="h-11 shrink-0" aria-current={tab === k ? "page" : undefined}
            onClick={() => setParam("tab", k === "day" ? "" : k)}>{tabLabel(k)}</Button>
        ))}
      </nav>

      {q.isLoading && <p className="py-10 text-center text-sm text-muted-foreground" role="status">{t.loading}</p>}
      {q.isError && (
        <Card><CardContent className="space-y-3 p-4">
          <p className="text-sm text-destructive" role="alert">
            {q.error instanceof SalesAccessDeniedError ? t.denied : `${t.error} ${(q.error as Error).message}`}
          </p>
          <Button variant="outline" className="h-11" onClick={() => q.refetch()}>{t.retry}</Button>
        </CardContent></Card>
      )}

      {data && (
        <>
          {data.truncated.length > 0 && <p className="text-sm text-destructive" role="alert">{t.truncated} {data.truncated.join(", ")}</p>}

          {tab === "day" && (
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Kpi label={t.kpi.overdue} value={kpis.overdue} tone={kpis.overdue ? "text-destructive" : ""} />
              <Kpi label={t.kpi.today} value={kpis.today} />
              <Kpi label={t.kpi.unassigned} value={kpis.unassigned} />
              <Kpi label={t.kpi.noNext} value={kpis.noNextAction} />
              <Kpi label={t.kpi.contractors} value={kpis.entrepreneurs} />
              <Kpi label={t.kpi.owners} value={kpis.proprietaires} />
              <Kpi label={t.kpi.executed} value={kpis.contactsExecuted} />
              <Kpi label={t.kpi.prepared} value={kpis.contactsPrepared} />
              <Kpi label={t.kpi.unverified} value={kpis.contactsUnverified} />
            </div>
          )}

          {tab === "conversions" && (
            <>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Kpi label={t.kpi.profiles} value={kpis.profiles} />
                <Kpi label={t.kpi.appointments} value={kpis.appointments} />
                <Kpi label={t.kpi.payments} value={kpis.payments} />
                <Kpi label={t.kpi.toVerify} value={kpis.toVerify} />
              </div>
              <p className="text-sm text-muted-foreground">{t.convHint}</p>
            </>
          )}

          {tab === "quality" ? (
            <QualityPanel t={t} data={data} kpis={kpis} />
          ) : (
            <>
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input value={filters.q ?? ""} onChange={(e) => setParam("q", e.target.value)} placeholder={t.filters.search} aria-label={t.filters.search} className="h-11 pl-9" />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <FilterSelect label={t.filters.city} allLabel={t.filters.all} value={filters.city ?? ""} onChange={(v) => setParam("city", v)} options={facet(base, (r) => r.city, true)} />
                  <FilterSelect label={t.filters.service} allLabel={t.filters.all} value={filters.service ?? ""} onChange={(v) => setParam("service", v)} options={facet(base, (r) => r.service, true)} />
                  <FilterSelect label={t.filters.qualification} allLabel={t.filters.all} value={filters.qualification ?? ""} onChange={(v) => setParam("qualification", v)} options={facet(base, (r) => r.qualification)} />
                  <FilterSelect label={t.filters.status} allLabel={t.filters.all} value={filters.status ?? ""} onChange={(v) => setParam("status", v)}
                    options={facet(base, (r) => r.status).map((o) => ({ ...o, label: t.status[o.value as keyof SalesCopy["status"]] }))} />
                  <FilterSelect label={t.filters.priority} allLabel={t.filters.all} value={filters.priority ?? ""} onChange={(v) => setParam("priority", v)}
                    options={facet(base, (r) => r.priority).map((o) => ({ ...o, label: t.priority[o.value] ?? o.label }))} />
                  <FilterSelect label={t.filters.owner} allLabel={t.filters.all} value={filters.owner ?? ""} onChange={(v) => setParam("owner", v)}
                    options={[{ value: "me", label: t.filters.me }, { value: "none", label: t.filters.none }, ...data.admins.filter((a) => a.id !== data.me).map((a) => ({ value: a.id, label: a.name }))]} />
                  <FilterSelect label={t.filters.due} allLabel={t.due.all} value={filters.due ?? ""} onChange={(v) => setParam("due", v)} options={dueOptions} />
                  {hasFilters && (
                    <Button variant="ghost" className="h-11 justify-start" onClick={() => { setLimit(PAGE_SIZE); setParams((p) => { const n = new URLSearchParams(); if (p.get("tab")) n.set("tab", p.get("tab")!); return n; }, { replace: true }); }}>
                      {t.filters.reset}
                    </Button>
                  )}
                </div>
              </div>

              <p className="text-sm text-muted-foreground" data-testid="sales-count">{filtered.length} {t.results}</p>

              {filtered.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">{tab === "day" && !hasFilters ? t.emptyDay : t.empty}</p>
              ) : tab === "conversions" ? (
                <div className="grid gap-2 md:grid-cols-2">
                  {filtered.slice(0, limit).map((r) => (
                    <button key={r.key} type="button" onClick={() => setOpenKey(r.key)} data-testid="sales-record" className="rounded-lg border border-border/60 bg-card p-3 text-left hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <p className="truncate text-sm font-semibold">{r.name}</p>
                      <p className="mb-2 truncate text-xs text-muted-foreground">{[r.city, r.service, r.archived ? t.status.archived : null].filter(Boolean).join(" · ") || "—"}</p>
                      {(["profile", "appointment", "payment"] as const).filter((k) => r.conversions[k].state !== "none").map((k) => (
                        <div key={k} className="flex flex-wrap items-center justify-between gap-2 py-0.5 text-xs">
                          <span>{t.conv[k]}</span><ProofBadge proof={r.conversions[k]} t={t} lang={lang} />
                        </div>
                      ))}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {filtered.slice(0, limit).map((r) => (
                    <RecordCard key={r.key} r={r} t={t} lang={lang} onOpen={() => setOpenKey(r.key)} ownerName={ownerLabel(r)} />
                  ))}
                </div>
              )}
              {filtered.length > limit && (
                <Button variant="outline" className="h-11 w-full" onClick={() => setLimit((l) => l + PAGE_SIZE)}>{t.more}</Button>
              )}
            </>
          )}

          <SalesRecordDrawer record={open} onClose={() => setOpenKey(null)} t={t} lang={lang} admins={data.admins} affiliateNames={data.affiliateNames} />
        </>
      )}
    </div>
  );
}

function QualityPanel({ t, data, kpis }: { t: SalesCopy; data: SalesFollowupData; kpis: ReturnType<typeof computeKpis> }) {
  const work = workList(data.records);
  const a = data.audit;
  const rows: [string, number][] = [
    [`${t.quality.raw} · contractor_leads`, a.raw.contractor_leads],
    [`${t.quality.raw} · leads`, a.raw.leads],
    [`${t.quality.raw} · project_requests`, a.raw.project_requests],
    [t.quality.excluded, a.excludedTotal],
    ...Object.entries(a.excluded).filter(([, n]) => n > 0).map(([k, n]) => [`— ${t.quality.reasons[k]}`, n] as [string, number]),
    [t.quality.duplicates, a.duplicatesMerged],
    [t.quality.groups, a.duplicateGroups],
    [t.quality.shared, a.sharedContactsIgnored],
    [t.quality.archived, a.archivedKept],
    [t.quality.work, work.length],
    [t.quality.missingContact, work.filter((r) => !r.email && !r.phone).length],
    [t.quality.missingCity, work.filter((r) => !r.city).length],
    [t.quality.missingService, work.filter((r) => !r.service).length],
    [t.quality.toVerify, kpis.toVerify],
  ];
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <p className="text-sm text-muted-foreground">{t.quality.intro}</p>
        <dl className="divide-y divide-border/50" data-testid="sales-quality">
          {rows.map(([label, n]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-2 text-sm">
              <dt className="min-w-0 break-words">{label}</dt>
              <dd className="font-semibold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
