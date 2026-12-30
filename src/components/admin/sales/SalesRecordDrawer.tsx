/**
 * UNPRO — Suivi commercial: record sheet (owner, next action, date, notes,
 * communication history). No sending control exists here by design.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { NEXT_ACTIONS, type DeliveryState, type Proof, type SalesRecord } from "@/lib/salesFollowup/model";
import type { Lang, SalesCopy } from "@/lib/salesFollowup/i18n";
import { fmtDate } from "@/lib/salesFollowup/format";
import { addNote, loadRecordDetail, saveFollowup, type Person } from "@/services/salesFollowupService";

const NONE = "__none";
const toneOf: Record<DeliveryState, string> = {
  executed: "border-emerald-500/50 text-emerald-600 dark:text-emerald-300",
  prepared: "border-amber-500/50 text-amber-600 dark:text-amber-300",
  failed: "border-destructive/50 text-destructive",
  to_verify: "border-sky-500/50 text-sky-600 dark:text-sky-300",
  log: "",
};

export function ProofBadge({ proof, t, lang }: { proof: Proof; t: SalesCopy; lang: Lang }) {
  if (proof.state === "none") return <span className="text-xs text-muted-foreground">{t.proof.none}</span>;
  if (proof.state === "to_verify") return <Badge variant="outline" className="border-amber-500/50 text-amber-600 dark:text-amber-300">{t.proof.to_verify}</Badge>;
  const money = typeof proof.cents === "number"
    ? new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD" }).format(proof.cents / 100) : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant="outline" className="border-emerald-500/50 text-emerald-600 dark:text-emerald-300"><ShieldCheck className="mr-1 h-3 w-3" />{t.proof.verified}</Badge>
      <span className="text-xs text-muted-foreground">{[fmtDate(proof.at, lang) ?? t.proof.to_verify, money, proof.count && proof.count > 1 ? `×${proof.count}` : null].filter(Boolean).join(" · ")}</span>
    </span>
  );
}

interface Props {
  record: SalesRecord | null; onClose: () => void; t: SalesCopy; lang: Lang;
  admins: Person[]; affiliateNames: Record<string, string>;
}

export default function SalesRecordDrawer({ record, onClose, t, lang, admins, affiliateNames }: Props) {
  const qc = useQueryClient();
  const [owner, setOwner] = useState(NONE);
  const [action, setAction] = useState("none");
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!record) return;
    setOwner(record.ownerId ?? NONE);
    setAction(record.nextAction ?? "none");
    setDue(record.dueAt ? record.dueAt.slice(0, 10) : "");
    setNote("");
  }, [record?.key, record?.ownerId, record?.nextAction, record?.dueAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const detail = useQuery({
    queryKey: ["sales-followup-detail", record?.key],
    queryFn: () => loadRecordDetail(record!),
    enabled: !!record,
  });

  const save = useMutation({
    mutationFn: () => saveFollowup(record!, {
      ownerId: owner === NONE ? null : owner,
      nextAction: action,
      // Noon local time keeps the chosen calendar day stable across time zones.
      dueAt: due ? new Date(`${due}T12:00:00`).toISOString() : null,
    }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["sales-followup"] }); toast.success(t.saved); },
    onError: (e: Error) => toast.error(t.saveFailed, { description: e.message === "automation_queue_locked" ? t.queueLocked : e.message }),
  });

  const saveNote = useMutation({
    mutationFn: () => addNote(record!, note),
    onSuccess: async () => { setNote(""); await qc.invalidateQueries({ queryKey: ["sales-followup-detail", record?.key] }); toast.success(t.noteSaved); },
    onError: (e: Error) => toast.error(t.noteFailed, { description: e.message }),
  });

  if (!record) return null;
  const crmLink = record.verifiedProspectIds.length > 0 ? `/admin/crm?q=${encodeURIComponent(record.name)}` : null;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl" data-testid="sales-record-drawer">
        <SheetHeader>
          <SheetTitle className="text-left">{record.name}</SheetTitle>
          <SheetDescription className="text-left">{t.noSend}</SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-5">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {record.contactName && <span>{record.contactName}</span>}
            {record.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{record.city}</span>}
            {record.phone && <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{record.phone}</span>}
            {record.email && <span className="flex items-center gap-1 break-all"><Mail className="h-3.5 w-3.5" />{record.email}</span>}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary">{t.status[record.status]}</Badge>
            {record.service && <Badge variant="outline">{record.service}</Badge>}
            {record.qualification && <Badge variant="outline">{record.qualification}</Badge>}
            {record.priority && <Badge variant="outline">{t.priority[record.priority] ?? record.priority}</Badge>}
            {record.affiliateId && <Badge variant="outline">{t.affiliate} : {affiliateNames[record.affiliateId] ?? "—"}</Badge>}
          </div>

          <section className="space-y-2">
            {(["profile", "appointment", "payment"] as const).map((k) => (
              <div key={k} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{t.conv[k]}</span>
                <ProofBadge proof={record.conversions[k]} t={t} lang={lang} />
              </div>
            ))}
          </section>

          <Separator />

          <section className="space-y-3">
            {!record.editable && <p className="text-sm text-muted-foreground">{t.readOnly}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sf-owner">{t.owner}</Label>
                <Select value={owner} onValueChange={setOwner} disabled={!record.editable}>
                  <SelectTrigger id="sf-owner" className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t.unassigned}</SelectItem>
                    {admins.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sf-action">{t.nextAction}</Label>
                <Select value={action} onValueChange={setAction} disabled={!record.editable}>
                  <SelectTrigger id="sf-action" className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {NEXT_ACTIONS.map((a) => <SelectItem key={a} value={a}>{t.actions[a]}</SelectItem>)}
                    {!(NEXT_ACTIONS as readonly string[]).includes(action) && <SelectItem value={action}>{action}</SelectItem>}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sf-due">{t.dueDate}</Label>
                <Input id="sf-due" type="date" className="h-11" value={due} onChange={(e) => setDue(e.target.value)} disabled={!record.editable} />
              </div>
            </div>
            <Button className="h-11 w-full sm:w-auto" disabled={!record.editable || save.isPending} onClick={() => save.mutate()}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t.save}
            </Button>
          </section>

          <Separator />

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t.notes}</h3>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.notePlaceholder} aria-label={t.notes} className="min-h-[80px]" />
            <Button variant="outline" className="h-11" disabled={!note.trim() || saveNote.isPending} onClick={() => saveNote.mutate()}>
              {saveNote.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t.addNote}
            </Button>
            {detail.data?.notes.length === 0 && <p className="text-sm text-muted-foreground">{t.noNotes}</p>}
            {detail.data?.notes.map((n) => (
              <div key={n.id} className="rounded-md border border-border/50 p-2 text-sm">
                <p className="whitespace-pre-wrap break-words">{n.note}</p>
                <p className="mt-1 text-xs text-muted-foreground">{fmtDate(n.created_at, lang, true)}{n.author_id ? ` · ${admins.find((a) => a.id === n.author_id)?.name ?? ""}` : ""}</p>
              </div>
            ))}
          </section>

          <Separator />

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t.history}</h3>
            {detail.isLoading && <p className="text-sm text-muted-foreground">{t.loading}</p>}
            {detail.isError && <p className="text-sm text-destructive">{t.historyError} {(detail.error as Error).message}</p>}
            {detail.data?.history.length === 0 && <p className="text-sm text-muted-foreground">{t.noHistory}</p>}
            <ol className="space-y-2">
              {detail.data?.history.map((h, i) => (
                <li key={i} className="rounded-md border border-border/50 p-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{t.channel[h.channel]} · {h.label}</span>
                    <Badge variant="outline" className={toneOf[h.state]}>{t.delivery[h.state]}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{[fmtDate(h.at, lang, true), h.detail].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ol>
          </section>

          <Separator />

          <section className="space-y-1 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">{t.sourceRecords}</p>
            {record.sources.map((s) => <p key={`${s.table}:${s.id}`} className="break-all font-mono">{s.table} · {s.id}</p>)}
            {record.contractorIds.map((id) => <p key={id} className="break-all font-mono">contractors · {id}</p>)}
            {record.verifiedProspectIds.map((id) => <p key={id} className="break-all font-mono">verified_contractor_prospects · {id}</p>)}
            {record.sourceLabel && <p>{t.source} : {record.sourceLabel}</p>}
            {record.lastContactAt && <p>{t.lastContact} : {fmtDate(record.lastContactAt, lang, true)}</p>}
            <p>{t.created} {fmtDate(record.createdAt, lang)}</p>
            {crmLink && <Link to={crmLink} className="inline-block py-2 text-sm text-primary underline">{t.openCrm}</Link>}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
