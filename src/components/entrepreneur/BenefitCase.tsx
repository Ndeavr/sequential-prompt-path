import { useState } from "react";
import { Button } from "@/components/ui/button";

import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/formatting";
import { benefitCall, type Claim, type Overview } from "@/lib/referralBenefits";
import type { Program } from "@/lib/benefitIntent";

export function nameFor(kind: Program, en: boolean) {
  return kind === "guarantee"
    ? en
      ? "UNPRO Guarantee"
      : "Garantie UNPRO"
    : en
      ? "External lead buyback"
      : "Rachat d’un lead externe";
}
const labels = {
  pending: ["À vérifier", "Pending review"],
  approved: ["Crédit disponible", "Credit available"],
  rejected: ["Refusé", "Declined"],
  redeemed: ["Crédit utilisé", "Credit used"],
};
const button = "h-auto min-h-11 whitespace-normal";
export const sources = {
  website: ["Site Web", "Website"],
  facebook: ["Facebook", "Facebook"],
  referral: ["Bouche-à-oreille", "Word of mouth"],
  platform: ["Autre plateforme", "Another platform"],
  other: ["Autre", "Other"],
};
const bases = {
  local: ["service et ville", "service and city"],
  category: ["médiane du service", "service median"],
  median: ["médiane du réseau", "network median"],
};
export function BenefitCase({
  reference,
  en,
  overview,
  admin = false,
  canApprove = true,
  program,
  refresh,
}: {
  reference: string;
  en: boolean;
  overview: Overview;
  admin?: boolean;
  canApprove?: boolean;
  program?: Program;
  refresh: () => void;
}) {
  const claim = overview.claims.find((c) => c.reference === reference);
  const [mode, choose] = useState<Program | undefined>(program);
  const kind = claim?.kind ?? mode;
  const [appointment, setAppointment] = useState("");
  const [platform, setPlatform] = useState("");

  const [note, setNote] = useState("");
  const [confirmed, confirm] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const [saved, save] = useState(false);
  const buy = kind === "buyback";

  const ready =
    ((buy && !admin && !!platform) || note.trim().length >= 10) &&
    !busy &&
    !saved;
  async function act(action: "request" | "approve" | "reject" | "redeem") {
    if (!ready || !kind || (action === "approve" && !canApprove)) return;
    const payload: Record<string, string | number> = {};
    if (action === "request") {
      if (!overview.eligible || (!buy && !confirmed)) return;
      payload.kind = kind;
      if (buy) payload.platform = platform;
      else {
        payload.appointment_id = appointment;
        payload.reason = note.trim();
      }
    } else {
      if (!admin || !claim) return;
      payload.decision = note.trim();

      if (
        !window.confirm(
          reference +
            " · " +
            (action === "approve"
              ? buy
                ? formatCurrency((claim.credit_cents ?? 0) / 100, "fr-CA")
                : "1 rendez-vous"
              : action === "reject"
                ? "Refuser cette demande"
                : "Confirmer l’utilisation du crédit") +
            " ?",
        )
      )
        return;
    }
    wait(true);
    fail(false);
    try {
      await benefitCall(action, reference, payload);
      save(true);
      refresh();
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  if (!claim && (admin || !overview.eligible)) return null;
  const needsReview = admin && claim?.status === "pending";
  const redeem = admin && claim?.status === "approved";
  return (
    <div className="my-3 space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm [overflow-wrap:anywhere]">
      {!claim && (
        <div className="flex flex-wrap gap-2">
          {(["guarantee", "buyback"] as const).map((k) => (
            <Button
              type="button"
              className={button}
              variant={mode === k ? "default" : "outline"}
              key={k}
              aria-pressed={mode === k}
              disabled={busy || saved}
              onClick={() => {
                choose(k);
                confirm(false);
                fail(false);
                setNote("");
              }}
            >
              {nameFor(k, en)}
            </Button>
          ))}
        </div>
      )}
      {claim && (
        <>
          <p className="font-bold">
            {nameFor(claim.kind, en)} · {labels[claim.status]?.[en ? 1 : 0]}
          </p>
          {buy ? (
            <p>
              {sources[claim.platform as keyof typeof sources]?.[en ? 1 : 0]} ·{" "}
              {en ? "Clara’s estimate" : "Estimation de Clara"}{" "}
              <strong className="whitespace-nowrap">
                {formatCurrency(
                  (claim.credit_cents ?? 0) / 100,
                  en ? "en-CA" : "fr-CA",
                )}
              </strong>{" "}
              {claim.valuation_basis && bases[claim.valuation_basis] && (
                <span>({bases[claim.valuation_basis][en ? 1 : 0]})</span>
              )}
            </p>
          ) : (
            admin && <p>Rendez-vous initial · {claim.appointment_id}</p>
          )}
          {!buy && <p>{claim.reason}</p>}
          {claim.decision && <p>{claim.decision}</p>}
          {!buy && ["approved", "redeemed"].includes(claim.status) && (
            <strong className="block">
              {en
                ? "1 replacement appointment"
                : "1 rendez-vous de remplacement"}
            </strong>
          )}
        </>
      )}
      {!claim &&
        kind &&
        (buy ? (
          <LeadSource
            en={en}
            platform={platform}
            setPlatform={setPlatform}
            disabled={busy || saved}
          />
        ) : (
          <label className="block">
            {en ? "Original UNPRO appointment" : "Rendez-vous UNPRO initial"}
            <select
              className="mt-2 min-h-12 w-full max-w-full rounded border bg-background p-2"
              value={appointment}
              onChange={(e) => setAppointment(e.target.value)}
            >
              <option value="">
                {overview.appointments.length
                  ? en
                    ? "Choose an appointment"
                    : "Choisir un rendez-vous"
                  : en
                    ? "No eligible appointments"
                    : "Aucun rendez-vous admissible"}
              </option>
              {overview.appointments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.scheduled_at &&
                    new Date(a.scheduled_at).toLocaleString(
                      en ? "en-CA" : "fr-CA",
                      { timeZone: "America/Toronto" },
                    )}{" "}
                  · {a.project_category} · {a.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </label>
        ))}
      {((!claim && kind) || needsReview || redeem) && !saved && (
        <>
          {(admin || !buy) && (
            <label className="block">
              {admin
                ? redeem
                  ? "Référence de l’utilisation déjà effectuée (visible par le membre)"
                  : "Décision motivée, visible par le membre"
                : en
                  ? "Why was this project not a fit?"
                  : "Pourquoi ce projet ne convenait-il pas?"}
              <Textarea
                minLength={10}
                maxLength={500}
                value={note}
                placeholder={
                  en
                    ? "10 characters minimum, no contact details"
                    : "10 caractères minimum, sans coordonnées"
                }
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          )}
          {!redeem && (admin || !buy) && (
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="size-5 shrink-0"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              {admin
                ? buy
                  ? "J’ai vérifié la qualification du projet et l’accord du propriétaire."
                  : "J’ai validé l’incompatibilité et le rendez-vous initial."
                : en
                  ? "I confirm these details and my right to refer this project. Only one credit program applies."
                  : "Je confirme ces renseignements et mon droit de recommander ce projet. Un seul programme de crédit s’applique."}
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {!claim && (
              <Button
                type="button"
                className={button}
                disabled={
                  !ready || (buy ? !platform : !confirmed || !appointment)
                }
                onClick={() => act("request")}
              >
                {buy
                  ? en
                    ? "Ask Clara for an estimate"
                    : "Faire évaluer par Clara"
                  : en
                    ? "Submit for review"
                    : "Soumettre pour évaluation"}
              </Button>
            )}
            {needsReview && !canApprove && (
              <p>
                Pour accorder le crédit, attendez le consentement et acceptez le
                dossier vérifié.
              </p>
            )}
            {needsReview && (
              <>
                <Button
                  className={button}
                  disabled={
                    !canApprove ||
                    !ready ||
                    !confirmed ||
                    (buy && !claim.credit_cents)
                  }
                  onClick={() => act("approve")}
                >
                  Accorder le crédit
                </Button>
                <Button
                  variant="outline"
                  className={button}
                  disabled={!ready}
                  onClick={() => act("reject")}
                >
                  Refuser
                </Button>
              </>
            )}
            {redeem && (
              <Button
                className={button}
                disabled={!ready}
                onClick={() => act("redeem")}
              >
                Enregistrer l’utilisation manuelle
              </Button>
            )}
          </div>
        </>
      )}
      {saved && !claim && (
        <p role="status">
          {en
            ? "Saved. Refresh to view the latest status."
            : "Enregistré. Actualisez pour voir le statut."}
        </p>
      )}
      {error && (
        <p role="alert">
          {en
            ? "Request refused. Check the active profile, referral, consent and duplicates."
            : "Opération refusée. Vérifiez le profil actif, le dossier, le consentement et les doublons."}
        </p>
      )}
    </div>
  );
}

export function LeadSource({
  en,
  platform,
  setPlatform,
  disabled,
}: {
  en: boolean;
  platform: string;
  setPlatform: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <>
      <p>
        {en
          ? "Where did the lead come from? No purchase or receipt required."
          : "D’où vient ce lead? Aucun achat ni justificatif requis."}
      </p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(sources).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            disabled={disabled}
            aria-pressed={platform === key}
            variant={platform === key ? "default" : "outline"}
            className={button}
            onClick={() => setPlatform(key)}
          >
            {label[en ? 1 : 0]}
          </Button>
        ))}
      </div>
    </>
  );
}
