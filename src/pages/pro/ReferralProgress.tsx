import { useState } from "react";
import { referralPath, stages, type RecordView } from "@/lib/reciprocal";
import { Button } from "@/components/ui/button";
export function ShareConsent({
  reference,
  en,
}: {
  reference: string;
  en: boolean;
}) {
  const [result, set] = useState("");
  const url = window.location.origin + referralPath(reference, en);
  return (
    <div className="space-y-2 py-2">
      <p>
        {en
          ? "Send this private link to the homeowner. They must sign in with the same email or phone and confirm before Clara starts."
          : "Transmettez ce lien privé au propriétaire. Il doit se connecter avec le même courriel ou téléphone et confirmer avant que Clara commence."}
      </p>
      <Button
        variant="outline"
        className="min-h-11 h-auto whitespace-normal"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set(en ? "Copied" : "Lien copié");
          } catch {
            set(url);
          }
        }}
      >
        {en ? "Copy consent link" : "Copier le lien de consentement"}
      </Button>
      <p role="status" className="break-all">
        {result}
      </p>
    </div>
  );
}
export function Progress({ record, en }: { record: RecordView; en: boolean }) {
  return (
    <p>
      {stages[record.stage]?.[en ? 1 : 0]}
      {record.stage === "signed" &&
        record.credit_status === "granted" &&
        (en ? " · 1 referral credit" : " · 1 crédit de référencement")}
    </p>
  );
}
