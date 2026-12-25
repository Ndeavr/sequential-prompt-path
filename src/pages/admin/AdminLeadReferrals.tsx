import { useBenefits } from "@/lib/referralBenefits";
import { BenefitCase } from "@/components/entrepreneur/BenefitCase";
import { ReferralReview } from "./ReferralReview";
import { historyRows, type RecordView } from "@/lib/reciprocal";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Row = {
  id: string;
  reference: string;
  created_at: string;
  client_name: string;
  client_phone: string | null;
  client_email: string | null;
  city_or_postal: string;
  service_requested: string;
  project_description: string;
  transfer_reason: string;
  status: string;
  credit_status: string;
  admin_notes: string | null;
  is_synthetic: boolean;
};
const STATUSES = ["received", "in_review", "accepted", "refused"] as const;

/** Leads recyclés par les entrepreneurs — lecture/évaluation admin via RLS; réviseur et date estampillés par le serveur. */
export default function AdminLeadReferrals() {
  const benefits = useBenefits();
  const hasClaim = (ref: string) =>
    !!benefits.data?.claims.some((c) => c.reference === ref);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const selectedClaims =
    benefits.data?.claims.filter(
      (c) => !filter || c.kind === filter || c.status === filter,
    ) ?? [];
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [network, setNetwork] = useState<RecordView[]>([]);
  const load = () => {
    setErr("");
    setNetwork([]);
    void historyRows()
      .then(setNetwork)
      .catch(() => setErr("Suivi des contrats indisponible."));
    const query = supabase
      .from("contractor_lead_referrals")
      .select(
        "id, reference, created_at, client_name, client_phone, client_email, city_or_postal, service_requested, project_description, transfer_reason, status, credit_status, admin_notes, is_synthetic",
      )
      .eq("is_synthetic", false)
      .order("created_at", { ascending: false })
      .limit(200);
    if (selected) query.eq("reference", selected);
    let active = true;
    void query.then(({ data, error }) => {
      if (!active) return;
      if (error) setErr("Lecture impossible : accès administrateur requis.");
      else setRows((data ?? []) as Row[]);
    });
    return () => {
      active = false;
    };
  };
  useEffect(load, [selected]);
  const update = async (id: string, patch: Partial<Row>) => {
    const { error } = await supabase
      .from("contractor_lead_referrals")
      .update(patch)
      .eq("id", id);
    if (error) setErr("Mise à jour refusée.");
    else load();
  };
  return (
    <div className="admin-theme min-h-screen bg-background text-foreground p-6">
      <h1 className="text-2xl font-semibold mb-4">
        Garantie UNPRO, rachats et référencement
      </h1>
      {benefits.isError && (
        <button className="underline" onClick={() => void benefits.refetch()}>
          Avantages indisponibles. Réessayer
        </button>
      )}
      {benefits.data && (
        <p className="mb-4">
          Demandes à vérifier ·{" "}
          {benefits.data.claims.filter((c) => c.status === "pending").length} —
          Crédits disponibles ·{" "}
          {benefits.data.claims.filter((c) => c.status === "approved").length}
        </p>
      )}
      <p className="mb-4">
        CRM · {network.filter((n) => n.stage === "signed").length} contrat(s)
        signé(s) ·{" "}
        {
          network.filter(
            (n) => n.stage === "signed" && n.credit_status === "granted",
          ).length
        }{" "}
        crédit(s) interne(s)
      </p>
      {benefits.data && (
        <div className="mb-4 flex flex-wrap gap-3">
          <select
            className="min-h-11 max-w-full rounded-lg border bg-background p-2"
            aria-label="Filtrer les avantages"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setSelected("");
            }}
          >
            <option value="">Tous les dossiers</option>
            <option value="pending">À vérifier</option>
            <option value="guarantee">Garantie UNPRO</option>
            <option value="buyback">Rachats</option>
            <option value="approved">Crédits disponibles</option>
            <option value="redeemed">Crédits utilisés</option>
            <option value="rejected">Demandes refusées</option>
          </select>
          <select
            className="min-h-11 max-w-full rounded-lg border bg-background p-2"
            aria-label="Retrouver une référence"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Dossiers récents</option>
            {selectedClaims.map((c) => (
              <option key={c.reference} value={c.reference}>
                {c.reference} · {c.kind === "guarantee" ? "Garantie" : "Rachat"}
              </option>
            ))}
          </select>
        </div>
      )}
      {err && (
        <p role="alert" className="text-destructive">
          {err}
        </p>
      )}
      {!rows && !err && <p role="status">Chargement…</p>}
      {rows?.length === 0 && <p>Aucun lead pour le moment.</p>}
      <div className="space-y-3">
        {rows
          ?.filter(
            (r) =>
              !r.is_synthetic &&
              (!selected || selected === r.reference) &&
              (!filter ||
                selectedClaims.some((c) => c.reference === r.reference)),
          )
          .map((r) => (
            <article
              key={r.id}
              className="break-words rounded-xl border border-border bg-card p-4 text-sm space-y-1"
            >
              <p className="font-semibold">
                {r.reference} · {r.service_requested} · {r.city_or_postal}
                {r.is_synthetic && " · SYNTHÉTIQUE"}
              </p>
              <p>
                {r.client_name} · {r.client_phone ?? "—"} ·{" "}
                {r.client_email ?? "—"} · {r.transfer_reason} ·{" "}
                {new Date(r.created_at).toLocaleString("fr-CA")}
              </p>
              <p>{r.project_description}</p>
              <div className="flex flex-wrap gap-2">
                <select
                  disabled={
                    benefits.data?.claims.some(
                      (c) =>
                        c.reference === r.reference &&
                        ["approved", "redeemed"].includes(c.status),
                    ) ||
                    network.some(
                      (n) =>
                        n.reference === r.reference &&
                        ["booked", "signed"].includes(n.stage),
                    )
                  }
                  aria-label="Statut"
                  value={r.status}
                  onChange={(e) =>
                    void update(r.id, { status: e.target.value })
                  }
                  className="rounded border border-input bg-background px-2 py-1"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {
                        {
                          received: "Reçu",
                          in_review: "En révision",
                          accepted: "Accepté",
                          refused: "Refusé",
                        }[s]
                      }
                    </option>
                  ))}
                </select>
              </div>
              {benefits.data && !benefits.isError && (
                <BenefitCase
                  key={
                    r.reference +
                    benefits.data.claims.find(
                      (c) => c.reference === r.reference,
                    )?.status
                  }
                  reference={r.reference}
                  overview={benefits.data}
                  canApprove={
                    r.status === "accepted" &&
                    network.some(
                      (n) =>
                        n.reference === r.reference &&
                        ["consented", "booked", "signed"].includes(n.stage),
                    )
                  }
                  admin
                  en={false}
                  refresh={() => {
                    void benefits.refetch();
                    load();
                  }}
                />
              )}
              {network
                .filter((n) => n.reference === r.reference)
                .map((n) => (
                  <ReferralReview
                    separateBenefit={
                      hasClaim(r.reference) ||
                      !benefits.data ||
                      benefits.isError
                    }
                    key={n.reference}
                    record={n}
                    accepted={r.status === "accepted"}
                    refresh={load}
                  />
                ))}
            </article>
          ))}
      </div>
    </div>
  );
}
