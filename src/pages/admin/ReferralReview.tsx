import { useState } from "react";
import {
  referral,
  stages,
  type Action,
  type RecordView,
} from "@/lib/reciprocal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export function ReferralReview({
  record,
  accepted = true,
  separateBenefit = false,
  refresh,
}: {
  record: RecordView;
  accepted?: boolean;
  separateBenefit?: boolean;
  refresh: () => void;
}) {
  const [value, set] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const {
    stage,
    reference,
    appointment_id,
    contract_reference,
    credit_status,
  } = record;
  const action = (verb: Action, label: string, needsValue = false) => (
    <Button
      variant="outline"
      className="h-auto min-h-11 whitespace-normal"
      disabled={busy || (needsValue && !value.trim())}
      onClick={async () => {
        if (!window.confirm(reference + " · " + label + " ?")) return;
        wait(true);
        fail(false);
        try {
          await referral(verb, reference, needsValue ? value : "");
          set("");
          refresh();
        } catch {
          fail(true);
        } finally {
          wait(false);
        }
      }}
    >
      {label}
    </Button>
  );
  return (
    <div className="space-y-3 py-3 break-words">
      <p className="font-semibold">
        {stages[stage]?.[0]} ·{" "}
        {separateBenefit
          ? "Suivi du projet"
          : credit_status === "granted"
            ? "1 crédit accordé"
            : credit_status === "not_granted"
              ? "Aucun crédit"
              : "Crédit à évaluer"}
      </p>
      {appointment_id && <p>Rendez-vous · {appointment_id}</p>}
      {contract_reference && <p>Contrat · {contract_reference}</p>}
      {stage === "consented" && !accepted && (
        <p>Acceptez le dossier vérifié pour lier un rendez-vous.</p>
      )}
      {stage === "consented" && accepted && (
        <>
          <label>
            Après vérification du projet, saisir l’identifiant du rendez-vous
            confirmé
            <Input value={value} onChange={(e) => set(e.target.value.trim())} />
          </label>
          {action("book", "Lier le rendez-vous", true)}{" "}
          {action("lose", "Clore sans contrat")}
        </>
      )}
      {stage === "booked" && (
        <>
          <label>
            Référence du contrat signé vérifié, sans coordonnées
            <Input value={value} onChange={(e) => set(e.target.value)} />
          </label>
          {action("sign", "Confirmer le contrat signé", true)}{" "}
          {action("lose", "Clore sans contrat")}
        </>
      )}
      {stage === "signed" && (
        <div className="flex flex-wrap gap-2">
          {!separateBenefit &&
            credit_status !== "granted" &&
            action("grant", "Accorder 1 crédit interne")}
          {action(
            "cancel",
            separateBenefit
              ? "Annuler le contrat"
              : "Annuler le contrat et retirer le crédit éventuel",
          )}
        </div>
      )}
      {error && (
        <p role="alert">
          Opération refusée. Vérifiez la référence et le statut du dossier.
        </p>
      )}
    </div>
  );
}
