import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck } from "lucide-react";

type Result = { id: string; decision: string; reason?: string; evaluation?: { legal_reasons?: string[]; block_reasons?: string[] } };
export default function CommercialQualification() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const qualify = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data, error } = await supabase.functions.invoke("enrich-official-website", { body: { action: "qualify_commercial_email" } });
      if (error || !data?.ok) throw new Error("Qualification refusée ou indisponible. Une session administrateur est requise.");
      setResults(previous => [...previous, ...(data.results ?? []), ...(data.apchq_unlinked ?? [])].filter((r, i, all) => all.findIndex(x => x.id === r.id) === i));
      setRemaining(data.remaining ?? 0);
      await Promise.all([client.invalidateQueries({ queryKey: ["admin-commercial-eligibility"] }), client.invalidateQueries({ queryKey: ["apchq-eligibility"] })]);
    } catch (e) { setError(e instanceof Error ? e.message : "Qualification indisponible."); }
    finally { setBusy(false); }
  };
  const labels: Record<string, string> = { auto_validated: "Admissible", blocked: "Exclu", not_captured: "À revoir", needs_review: "À revoir", priority_review: "À revoir", hold: "À revoir" };
  return <section className="space-y-3 border-y border-border py-4">
    <Button onClick={qualify} disabled={busy}>
      {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
      {remaining ? "Reprendre la qualification" : "Qualifier les dossiers"}
    </Button>
    <p role="status" className="text-sm text-muted-foreground">{busy ? "Qualification du lot en cours…" : `${results.length} résultats affichés${remaining !== null ? ` · ${remaining} preuves restantes` : ""}. Aucun envoi.`}</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <ul className="max-h-64 overflow-auto space-y-2 text-sm">{results.map((r, i) => <li key={r.id} className="border-b border-border pb-2">Dossier {i + 1} · {labels[r.decision] ?? "À revoir"} — {[...(r.evaluation?.block_reasons ?? []), ...(r.evaluation?.legal_reasons ?? []), ...(r.reason ? [r.reason.replace(/_/g, " ")] : [])].join(" · ") || "Décision du moteur enregistrée"}</li>)}</ul>
    <p className="text-sm text-muted-foreground">Gmail : contrôle final d’envoi distinct. SMS : mobile et preuve propres au canal. Paiements : inchangés.</p>
  </section>;
}