import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import AdminLayout from "@/layouts/AdminLayout";
import { PageHeader, LoadingState, EmptyState } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useLanguage } from "@/components/ui/LanguageToggle";
import {
  fetchPifAdminReports, resolvePifReport, PifError, type PifAdminReport,
} from "@/features/payItForward/payItForwardApi";

const COPY = {
  fr: {
    title: "Donnez au suivant",
    description: "Commentaires confidentiels signalés ou contestés, masqués jusqu'à votre décision.",
    refresh: "Actualiser",
    kind: "Type", about: "Concerne", all: "Tous",
    report: "Signalement", contest: "Contestation",
    contractor: "Un entrepreneur", homeowner: "Un propriétaire",
    aboutContractor: "Commentaire sur un entrepreneur", aboutHomeowner: "Commentaire sur un propriétaire",
    noReason: "Aucun motif indiqué",
    empty: "Aucun signalement ni contestation à traiter.",
    emptyFiltered: "Aucun résultat avec ces filtres.",
    error: "Impossible de charger la liste.", denied: "Réservé aux administrateurs.",
    retry: "Réessayer",
    restore: "Restaurer", remove: "Retirer", cancel: "Annuler",
    restoreTitle: "Restaurer ce commentaire ?", removeTitle: "Retirer ce commentaire ?",
    restoreScope: (n: number, who: string) =>
      `Le commentaire redevient admissible parmi les 3 derniers affichés sur ${who}. Cette décision ferme ${n} demande${n > 1 ? "s" : ""} ouverte${n > 1 ? "s" : ""} sur ce commentaire.`,
    removeScope: (n: number, who: string) =>
      `Le commentaire ne sera plus jamais affiché sur ${who}. Cette décision ferme ${n} demande${n > 1 ? "s" : ""} ouverte${n > 1 ? "s" : ""} sur ce commentaire et ne touche aucun autre commentaire.`,
    whoContractor: "cet entrepreneur", whoHomeowner: "ce propriétaire",
    restored: "Commentaire restauré.", removed: "Commentaire retiré.",
    conflict: "Cette demande a déjà été traitée. La liste est à jour.",
    failed: "Décision non enregistrée. Réessayez.",
    requests: (n: number) => `${n} demande${n > 1 ? "s" : ""} ouverte${n > 1 ? "s" : ""}`,
  },
  en: {
    title: "Pay it forward",
    description: "Confidential comments that were reported or contested, hidden until you decide.",
    refresh: "Refresh",
    kind: "Type", about: "About", all: "All",
    report: "Report", contest: "Objection",
    contractor: "A contractor", homeowner: "A homeowner",
    aboutContractor: "Comment about a contractor", aboutHomeowner: "Comment about a homeowner",
    noReason: "No reason given",
    empty: "No reports or objections to review.",
    emptyFiltered: "No results with these filters.",
    error: "The list could not be loaded.", denied: "Administrators only.",
    retry: "Try again",
    restore: "Restore", remove: "Remove", cancel: "Cancel",
    restoreTitle: "Restore this comment?", removeTitle: "Remove this comment?",
    restoreScope: (n: number, who: string) =>
      `The comment becomes eligible again among the last 3 shown about ${who}. This decision closes ${n} open request${n > 1 ? "s" : ""} on this comment.`,
    removeScope: (n: number, who: string) =>
      `The comment will never be shown about ${who} again. This decision closes ${n} open request${n > 1 ? "s" : ""} on this comment and affects no other comment.`,
    whoContractor: "this contractor", whoHomeowner: "this homeowner",
    restored: "Comment restored.", removed: "Comment removed.",
    conflict: "This request was already handled. The list is up to date.",
    failed: "Decision not saved. Try again.",
    requests: (n: number) => `${n} open request${n > 1 ? "s" : ""}`,
  },
} as const;

type Decision = "restore" | "remove";
interface Group { commentId: string; about: PifAdminReport["about"]; body: string; reports: PifAdminReport[] }
const KINDS = ["all", "report", "contest"] as const;
const ABOUTS = ["all", "contractor", "homeowner"] as const;

export default function AdminPayItForward() {
  const { lang } = useLanguage();
  const t = COPY[lang === "en" ? "en" : "fr"];
  const [params, setParams] = useSearchParams();
  const kind = (KINDS as readonly string[]).includes(params.get("type") ?? "") ? params.get("type")! : "all";
  const about = (ABOUTS as readonly string[]).includes(params.get("about") ?? "") ? params.get("about")! : "all";
  const [pending, setPending] = useState<{ group: Group; decision: Decision } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    // Confidential text: never kept after leaving the page, never persisted.
    queryKey: ["admin-pay-it-forward"],
    queryFn: fetchPifAdminReports,
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false,
  });

  // One card per comment: several reports on the same comment are decided together.
  const groups = useMemo(() => {
    const map = new Map<string, Group>();
    for (const row of data ?? []) {
      const g = map.get(row.comment_id) ?? { commentId: row.comment_id, about: row.about, body: row.body, reports: [] };
      g.reports.push(row); map.set(row.comment_id, g);
    }
    return [...map.values()];
  }, [data]);
  const visible = groups.filter((g) =>
    (about === "all" || g.about === about) && (kind === "all" || g.reports.some((r) => r.kind === kind)));

  const setFilter = (key: "type" | "about", value: string) =>
    setParams((prev) => { const next = new URLSearchParams(prev); value === "all" ? next.delete(key) : next.set(key, value); return next; }, { replace: true });

  const decide = async () => {
    if (!pending) return;
    setBusy(true); setNotice(null);
    try {
      await resolvePifReport(pending.group.reports[0].report_id, pending.decision);
      setNotice(pending.decision === "restore" ? t.restored : t.removed);
    } catch (e) {
      setNotice(e instanceof PifError && e.code === "not_found" ? t.conflict : t.failed);
    } finally {
      setBusy(false); setPending(null);
      await refetch();
    }
  };

  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === "en" ? "en-CA" : "fr-CA", { dateStyle: "medium", timeStyle: "short" });
  const chips = (label: string, key: "type" | "about", options: readonly string[], current: string, names: Record<string, string>) => (
    <div role="group" aria-label={label} className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {options.map((o) => (
        <Button key={o} size="sm" variant={current === o ? "default" : "outline"} aria-pressed={current === o}
          className="min-h-11" onClick={() => setFilter(key, o)}>{names[o]}</Button>
      ))}
    </div>
  );
  const who = (g: Group) => (g.about === "contractor" ? t.whoContractor : t.whoHomeowner);

  return (
    <AdminLayout>
      <PageHeader title={t.title} description={t.description}
        action={<Button variant="outline" className="min-h-11" onClick={() => { setNotice(null); refetch(); }} disabled={isFetching}>
          <RefreshCw className={`mr-1 h-4 w-4 ${isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden /> {t.refresh}
        </Button>} />
      <div className="mb-4 space-y-3">
        {chips(t.kind, "type", KINDS, kind, { all: t.all, report: t.report, contest: t.contest })}
        {chips(t.about, "about", ABOUTS, about, { all: t.all, contractor: t.contractor, homeowner: t.homeowner })}
      </div>
      {notice && <p role="status" className="mb-4 rounded-lg border border-border bg-muted p-3 text-sm text-foreground">{notice}</p>}

      {isLoading ? <LoadingState /> : error ? (
        <div role="alert" className="space-y-3 rounded-xl border border-destructive/40 bg-card p-4">
          <p className="text-sm text-foreground">{error instanceof PifError && error.code === "admin_only" ? t.denied : t.error}</p>
          <Button variant="outline" className="min-h-11" onClick={() => refetch()}>{t.retry}</Button>
        </div>
      ) : !visible.length ? (
        <EmptyState message={groups.length ? t.emptyFiltered : t.empty} />
      ) : (
        <ul className="space-y-4" data-testid="pif-admin-list">
          {visible.map((g) => (
            <li key={g.commentId} className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{g.about === "contractor" ? t.aboutContractor : t.aboutHomeowner}</Badge>
                <span className="text-xs text-muted-foreground">{t.requests(g.reports.length)}</span>
              </div>
              <p className="whitespace-pre-line break-words rounded-lg bg-muted/60 p-3 text-sm text-foreground">{g.body}</p>
              <ul className="space-y-2">
                {g.reports.map((r) => (
                  <li key={r.report_id} className="min-w-0 text-sm">
                    <span className="font-medium text-foreground">{r.kind === "contest" ? t.contest : t.report}</span>
                    <span className="text-muted-foreground"> · {fmt(r.reported_at)}</span>
                    <p className="break-words text-muted-foreground">{r.reason || t.noReason}</p>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <Button className="min-h-11" variant="outline" disabled={busy} onClick={() => setPending({ group: g, decision: "restore" })}>{t.restore}</Button>
                <Button className="min-h-11" variant="destructive" disabled={busy} onClick={() => setPending({ group: g, decision: "remove" })}>{t.remove}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={!!pending} onOpenChange={(o) => { if (!o && !busy) setPending(null); }}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.decision === "remove" ? t.removeTitle : t.restoreTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {pending && (pending.decision === "remove"
                ? t.removeScope(pending.group.reports.length, who(pending.group))
                : t.restoreScope(pending.group.reports.length, who(pending.group)))}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={busy}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" disabled={busy} onClick={(e) => { e.preventDefault(); decide(); }}>
              {pending?.decision === "remove" ? t.remove : t.restore}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
