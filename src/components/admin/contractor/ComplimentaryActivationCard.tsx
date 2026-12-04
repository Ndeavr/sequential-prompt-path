import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export default function ComplimentaryActivationCard({ contractorId }: { contractorId: string }) {
  const qc = useQueryClient();
  const [licence, setLicence] = useState("");
  const [legalName, setLegalName] = useState("");
  const [source, setSource] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expiry, setExpiry] = useState<string | null>(null);
  async function activate() {
    if (!confirmed || busy) return;
    setBusy(true);
    try {
      const rpc = supabase as unknown as { rpc: (name: string, args: Record<string, string>) => Promise<{
        data: { ok?: boolean; expires_at?: string } | null; error: { message: string } | null;
      }> };
      const { data, error } = await rpc.rpc("admin_activate_free_year", {
        p_contractor_id: contractorId, p_rbq_number: licence.trim(), p_legal_name: legalName.trim(),
        p_source_url: source.trim(), p_reason: reason.trim(),
      });
      if (error) throw new Error(error.message);
      if (!data?.ok || !data.expires_at) throw new Error("Activation non confirmée par le serveur.");
      setExpiry(data.expires_at);
      await qc.invalidateQueries();
      toast.success("12 mois offerts activés — aucun paiement enregistré.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Activation non confirmée.");
    } finally { setBusy(false); }
  }
  return <Card>
    <CardHeader><CardTitle>Activation offerte — 12 mois</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Pour un entrepreneur en construction dont l’identité et la licence ont été vérifiées. Conserve les services et territoires existants. Aucun paiement, aucun renouvellement automatique.</p>
      {expiry ? <p role="status">Offre activée jusqu’au {new Date(expiry).toLocaleDateString("fr-CA")}.</p> : <>
        <div><Label htmlFor="free-legal-name">Nom légal du titulaire de la licence</Label><Input id="free-legal-name" value={legalName} onChange={e => setLegalName(e.target.value)} /></div>
        <div><Label htmlFor="free-licence">Licence RBQ vérifiée</Label><Input id="free-licence" value={licence} onChange={e => setLicence(e.target.value)} placeholder="0000-0000-00" /></div>
        <div><Label htmlFor="free-source">Lien de la source officielle RBQ ou Données Québec</Label><Input id="free-source" type="url" value={source} onChange={e => setSource(e.target.value)} /></div>
        <div><Label htmlFor="free-reason">Motif de gratuité et constat de vérification</Label><Textarea id="free-reason" value={reason} onChange={e => setReason(e.target.value)} /></div>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />J’ai vérifié l’identité de l’entreprise contractante, sa licence active et l’adéquation aux services de cette fiche.</label>
        <Button onClick={activate} disabled={busy || !confirmed || reason.trim().length < 30 || !licence || !legalName || !source}>{busy ? "Activation…" : "Valider et activer les 12 mois offerts"}</Button>
      </>}
    </CardContent>
  </Card>;
}
