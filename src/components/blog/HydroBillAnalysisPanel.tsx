import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, FileText, Loader2, Upload, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { saveAuthIntent } from "@/services/auth/authIntentService";
import { saveReturnPath } from "@/lib/authReturn";
import type { UploadedFile } from "@/services/alexUploadService";
import {
  analyzeHydroBillFile,
  HYDRO_BILL_ARTICLE_SLUG,
  HYDRO_BILL_MAX_FILES,
  HYDRO_BILL_PANEL_ID,
  saveHydroBillsToClara,
  type HydroBillResult,
  type HydroBillSavedResult,
} from "@/services/clara/hydroBillAnalysisClient";

type Item = {
  id: string;
  file: File;
  status: "ready" | "uploading" | "analyzing" | "done" | "failed";
  progress: number;
  result?: HydroBillResult;
  error?: string;
};

const number = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" });
const amount = (value: number | null) => value === null ? "Non lu" : money.format(value);
const figure = (value: number | null, unit = "") => value === null ? "Non lu" : `${number.format(value)}${unit}`;
const fileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}:${file.type}`;
const uid = () => crypto.randomUUID();
const dailyConsumption = (result: HydroBillResult) => {
  const a = result.analysis;
  return a.days !== null && a.days > 0 && a.consumption_kwh !== null && a.consumption_kwh >= 0
    ? a.consumption_kwh / a.days : null;
};

export default function HydroBillAnalysisPanel() {
  const { user, isLoading } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploaded = useRef(new Map<string, UploadedFile>());
  const running = useRef(false);
  const batch = useRef<string | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const pendingSave = useRef<{ results: HydroBillSavedResult[]; id: string; userId: string } | null>(null);
  const userId = user?.id;
  const returnPath = `/blog/${HYDRO_BILL_ARTICLE_SLUG}#${HYDRO_BILL_PANEL_ID}`;

  // A different account must never inherit the prior reader's documents/results.
  useEffect(() => {
    generation.current += 1;
    controller.current?.abort();
    uploaded.current.clear();
    running.current = false;
    batch.current = null;
    pendingSave.current = null;
    setItems([]);
    setBusy(false);
    setError(null);
    setSaved(false);
    setSaveError(false);
    return () => { generation.current += 1; controller.current?.abort(); };
  }, [userId]);

  const rememberReturn = () => {
    saveAuthIntent({ returnPath, action: "analyze_hydro_bill" });
    saveReturnPath(returnPath, "manual");
  };

  const choose = (files: FileList | null) => {
    if (!files || running.current) return;
    const added = Array.from(files);
    const existing = new Set(items.map((item) => fileKey(item.file)));
    const next = [...items];
    for (const file of added) {
      const key = fileKey(file);
      if (existing.has(key)) continue;
      existing.add(key);
      next.push({ id: uid(), file, status: "ready", progress: 0 });
    }
    setError(next.length > HYDRO_BILL_MAX_FILES ? `Ajoutez au maximum ${HYDRO_BILL_MAX_FILES} factures à la fois.` : null);
    setItems(next.slice(0, HYDRO_BILL_MAX_FILES));
    batch.current = null;
    pendingSave.current = null;
    setSaved(false);
    setSaveError(false);
  };

  const persist = async (results: HydroBillSavedResult[], batchId: string, expectedUserId: string, run: number) => {
    pendingSave.current = { results, id: batchId, userId: expectedUserId };
    try {
      await saveHydroBillsToClara(results, batchId, expectedUserId);
      if (generation.current === run) { setSaved(true); setSaveError(false); }
    } catch {
      if (generation.current === run) { setSaved(false); setSaveError(true); }
    }
  };

  const analyze = async () => {
    if (!userId || running.current || items.length === 0) return;
    running.current = true;
    const run = ++generation.current;
    const abort = new AbortController();
    controller.current = abort;
    const batchId = batch.current ?? (batch.current = uid());
    setBusy(true);
    setError(null);
    setSaved(false);
    setSaveError(false);
    const finished = new Map<string, HydroBillResult>();
    const patch = (id: string, change: Partial<Item>) => {
      if (generation.current === run) setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...change } : item));
    };
    try {
      for (const item of items) {
        if (generation.current !== run || abort.signal.aborted) return;
        if (item.result && item.status === "done") { finished.set(item.id, item.result); continue; }
        patch(item.id, { status: "uploading", progress: 0, error: undefined });
        try {
          const { result } = await analyzeHydroBillFile(item.file, {
            userId,
            uploadedFile: uploaded.current.get(item.id),
            signal: abort.signal,
            onProgress: (progress) => patch(item.id, { progress }),
            onUploaded: (file) => { if (generation.current === run) uploaded.current.set(item.id, file); },
            onAnalyzing: () => patch(item.id, { status: "analyzing", progress: 1 }),
          });
          if (generation.current !== run) return;
          finished.set(item.id, result);
          patch(item.id, { status: "done", result });
        } catch (cause) {
          patch(item.id, { status: "failed", error: cause instanceof Error ? cause.message : "Cette facture n’a pas pu être analysée." });
        }
      }
      if (generation.current === run && finished.size > 0) {
        await persist([...finished].map(([id, result]) => ({ id, result })), batchId, userId, run);
      }
    } finally {
      if (generation.current === run) { running.current = false; setBusy(false); }
    }
  };

  const retrySave = async () => {
    const pending = pendingSave.current;
    if (!pending || running.current || pending.userId !== userId) return;
    running.current = true;
    setBusy(true);
    const run = generation.current;
    try { await persist(pending.results, pending.id, pending.userId, run); }
    finally { if (generation.current === run) { running.current = false; setBusy(false); } }
  };

  const hasPending = items.some((item) => item.status === "ready" || item.status === "failed");
  const completed = items.flatMap((item, index) => item.result ? [{ id: item.id, number: index + 1, result: item.result }] : []);

  return (
    <section id={HYDRO_BILL_PANEL_ID} aria-labelledby="hydro-bill-title" className="scroll-mt-24 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6 space-y-5">
      <div className="space-y-2">
        <h2 id="hydro-bill-title" className="text-xl sm:text-2xl font-semibold text-foreground">Téléversez vos factures Hydro-Québec pour analyse</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">Clara relève la période, les kWh et les montants lisibles. Elle distingue le coût de votre consommation du solde à payer et vérifie le tarif D lorsque les données le permettent.</p>
        <p className="text-xs text-muted-foreground">PDF ou photos JPG, PNG et WebP · 10 Mo par fichier · 3 factures à la fois · Une facture par fichier.</p>
      </div>

      {isLoading ? <p role="status" className="text-sm text-muted-foreground">Vérification de votre session…</p>
        : !user ? (
          <div className="space-y-3">
            <p className="text-sm text-foreground">Connectez-vous pour ajouter vos factures dans votre espace privé et retrouver l’analyse avec Clara.</p>
            <Button asChild className="min-h-11 rounded-full"><Link to={`/login?returnTo=${encodeURIComponent(returnPath)}`} onClick={rememberReturn}>Me connecter pour analyser mes factures</Link></Button>
          </div>
        ) : (
          <>
            <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp" multiple className="sr-only" aria-label="Choisir mes factures Hydro-Québec" disabled={busy} onChange={(event) => { choose(event.currentTarget.files); event.currentTarget.value = ""; }} />
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={busy || items.length >= HYDRO_BILL_MAX_FILES} onClick={() => inputRef.current?.click()}><Upload className="mr-2 h-4 w-4" aria-hidden="true" />Ajouter mes factures</Button>
              <Button type="button" className="min-h-11 rounded-full" disabled={busy || !hasPending} onClick={analyze}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}{busy ? "Analyse en cours…" : items.some((item) => item.status === "failed") ? "Réessayer les factures en erreur" : "Analyser mes factures"}</Button>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {items.length > 0 && <ul className="space-y-4" aria-live="polite">
              {items.map((item, index) => (
                <li key={item.id} className="rounded-xl border border-border bg-background p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <FileText className="h-5 w-5 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0 flex-1"><p className="text-sm font-medium break-all">{item.file.name}</p><p className="text-xs text-muted-foreground">{item.status === "ready" ? "Prête à être analysée" : item.status === "uploading" ? `Téléversement ${Math.round(item.progress * 100)} %` : item.status === "analyzing" ? "Clara lit votre facture…" : item.status === "done" ? "Lecture terminée" : "Analyse à reprendre"}</p></div>
                    {!busy && <button type="button" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full hover:bg-muted" aria-label={`Retirer la facture ${index + 1}`} onClick={() => { if (running.current) return; setItems((previous) => previous.filter((entry) => entry.id !== item.id)); uploaded.current.delete(item.id); batch.current = null; pendingSave.current = null; setSaved(false); setSaveError(false); }}><X className="h-4 w-4" /></button>}
                  </div>
                  {item.error && <p role="alert" className="text-sm text-destructive">{item.error}</p>}
                  {item.result && <BillResult result={item.result} />}
                </li>
              ))}
            </ul>}
            {completed.length > 1 && <div className="space-y-2">
              <h3 id="hydro-comparison-title" className="font-semibold">Vos consommations par jour</h3>
              <div role="region" aria-labelledby="hydro-comparison-title" tabIndex={0} className="overflow-x-auto rounded-xl border border-border bg-background">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50"><tr>{["Facture", "Période de consommation", "Jours", "kWh", "kWh par jour"].map((label) => <th key={label} scope="col" className="whitespace-nowrap p-3 font-medium">{label}</th>)}</tr></thead>
                  <tbody>{completed.map((entry) => <tr key={entry.id} className="border-t border-border">
                    <th scope="row" className="p-3 font-medium">{entry.number}</th>
                    <td className="p-3 whitespace-nowrap">{entry.result.analysis.period_start && entry.result.analysis.period_end ? `${entry.result.analysis.period_start} au ${entry.result.analysis.period_end}` : "Non lue"}</td>
                    <td className="p-3">{figure(entry.result.analysis.days)}</td>
                    <td className="p-3">{figure(entry.result.analysis.consumption_kwh)}</td>
                    <td className="p-3 font-semibold">{figure(dailyConsumption(entry.result))}</td>
                  </tr>)}</tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">Chaque moyenne utilise les kWh et les jours de sa propre période. La météo, l’occupation et les usages peuvent varier : ces factures seules ne permettent pas de diagnostiquer votre maison ni de garantir des économies.</p>
            </div>}
            {saved && <div className="flex items-center gap-2 text-sm text-foreground"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span>Le résumé est enregistré dans votre conversation Clara.</span></div>}
            {saveError && <div role="alert" className="space-y-2"><p className="text-sm text-foreground">L’analyse est affichée ici, mais son enregistrement dans Clara n’a pas abouti.</p><Button type="button" variant="outline" disabled={busy} onClick={retrySave}>Réessayer l’enregistrement</Button></div>}
            {saved && <Button asChild variant="outline" className="min-h-11 rounded-full"><Link to="/#clara-home">Continuer avec Clara</Link></Button>}
            <p className="text-xs text-muted-foreground">Vos factures restent privées. Vérifiez les valeurs lues avant de vous appuyer sur le calcul; un montant illisible reste indiqué comme tel.</p>
          </>
        )}
    </section>
  );
}

function BillResult({ result }: { result: HydroBillResult }) {
  const { analysis: a, calculation: c } = result;
  const daily = dailyConsumption(result);
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
        <Fact label="Fournisseur" value={a.provider || "À confirmer"} />
        <Fact label="Tarif lu" value={a.rate_label || "Non lu"} />
        <Fact label="Période" value={a.period_start && a.period_end ? `${a.period_start} au ${a.period_end}` : "Non lue"} />
        <Fact label="Nombre de jours" value={figure(a.days)} />
        <Fact label="Consommation" value={figure(a.consumption_kwh, " kWh")} />
        <Fact label="Moyenne par jour" value={figure(daily, " kWh/jour")} />
        <Fact label="Consommation avant taxes lue" value={amount(a.current_consumption_before_tax)} />
        <Fact label="Consommation avec taxes lue" value={amount(a.current_consumption_after_tax)} />
        <Fact label="Solde total à payer lu" value={amount(a.amount_due)} />
        {a.equalized_payment !== null && <Fact label="Versement MVE lu" value={amount(a.equalized_payment)} />}
      </dl>
      {c.eligible && <div className="rounded-lg bg-muted/50 p-3 space-y-2">
        <h3 className="font-semibold">Vérification au tarif D de 2026</h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
          <Fact label="Première tranche" value={figure(c.first_tier_kwh, " kWh")} />
          <Fact label="Deuxième tranche" value={figure(c.second_tier_kwh, " kWh")} />
          <Fact label="Frais d’accès calculés" value={amount(c.access)} />
          <Fact label="Coût calculé avant taxes" value={amount(c.subtotal)} />
          <Fact label="TPS calculée" value={amount(c.gst)} />
          <Fact label="TVQ calculée" value={amount(c.qst)} />
          <Fact label="Coût calculé avec taxes" value={amount(c.total)} />
          {c.difference_before_tax !== null && <Fact label="Écart avant taxes à examiner" value={amount(c.difference_before_tax)} />}
        </dl>
      </div>}
      <p className="whitespace-pre-line leading-relaxed">{result.summary}</p>
      {a.observations.length > 0 && <ul className="list-disc pl-5 space-y-1">{a.observations.map((observation, index) => <li key={index}>{observation}</li>)}</ul>}
      {a.unreadable_fields.length > 0 && <p className="text-xs text-muted-foreground">Données à confirmer : {a.unreadable_fields.join(", ")}.</p>}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>;
}
