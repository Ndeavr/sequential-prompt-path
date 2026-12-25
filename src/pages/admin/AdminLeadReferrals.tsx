import {ReferralReview} from "./ReferralReview";
import {historyRows,type RecordView} from "@/lib/reciprocal";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Row = { id: string; reference: string; created_at: string; client_name: string; client_phone: string | null; client_email: string | null; city_or_postal: string; service_requested: string; project_description: string; transfer_reason: string; status: string; credit_status: string; admin_notes: string | null; is_synthetic: boolean };
const STATUSES = ["received", "in_review", "accepted", "refused"] as const;


/** Leads recyclés par les entrepreneurs — lecture/évaluation admin via RLS; réviseur et date estampillés par le serveur. */
export default function AdminLeadReferrals() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [network, setNetwork]=useState<RecordView[]>([]);
  const load = () => {
    setErr(""); setNetwork([]);
    void historyRows().then(setNetwork).catch(()=>setErr("Suivi des contrats indisponible."));
    void supabase.from("contractor_lead_referrals").select("id, reference, created_at, client_name, client_phone, client_email, city_or_postal, service_requested, project_description, transfer_reason, status, credit_status, admin_notes, is_synthetic").order("created_at", { ascending: false }).limit(200)
    .then(({ data, error }) => { if (error) setErr("Lecture impossible : accès administrateur requis."); else setRows((data ?? []) as Row[]); });
  };
  useEffect(load, []);
  const update = async (id: string, patch: Partial<Row>) => {
    const { error } = await supabase.from("contractor_lead_referrals").update(patch).eq("id", id);
    if (error) setErr("Mise à jour refusée."); else load();
  };
  return (
    <div className="admin-theme min-h-screen bg-background text-foreground p-6">
      <h1 className="text-2xl font-semibold mb-4">Référencement réciproque</h1>
      <p className="mb-4">CRM · {network.filter(n=>n.stage==="signed").length} contrat(s) signé(s) · {network.filter(n=>n.stage==="signed"&&n.credit_status==="granted").length} crédit(s) interne(s)</p>
      {err && <p role="alert" className="text-destructive">{err}</p>}
      {!rows && !err && <p role="status">Chargement…</p>}
      {rows?.length === 0 && <p>Aucun lead pour le moment.</p>}
      <div className="space-y-3">
        {rows?.filter(r=>!r.is_synthetic).map((r) => (
          <article key={r.id} className="break-words rounded-xl border border-border bg-card p-4 text-sm space-y-1">
            <p className="font-semibold">{r.reference} · {r.service_requested} · {r.city_or_postal}{r.is_synthetic && " · SYNTHÉTIQUE"}</p>
            <p>{r.client_name} · {r.client_phone ?? "—"} · {r.client_email ?? "—"} · {r.transfer_reason} · {new Date(r.created_at).toLocaleString("fr-CA")}</p>
            <p>{r.project_description}</p>
            <div className="flex flex-wrap gap-2">
              <select disabled={network.some(n=>n.reference===r.reference&&["booked","signed"].includes(n.stage))} aria-label="Statut" value={r.status} onChange={(e) => void update(r.id, { status: e.target.value })} className="rounded border border-input bg-background px-2 py-1">{STATUSES.map((s) => <option key={s} value={s}>{{received:"Reçu",in_review:"En révision",accepted:"Accepté",refused:"Refusé"}[s]}</option>)}</select>
            </div>
            {network.filter(n=>n.reference===r.reference).map(n=><ReferralReview key={n.reference} record={n} accepted={r.status==="accepted"} refresh={load}/>)}
          </article>
        ))}
      </div>
    </div>
  );
}
