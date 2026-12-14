import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { BROKER_VALUE_PITCH, brokerProgress, nextBrokerQuestion, toBrokerProfileRow, type BrokerAnswers } from "@/lib/clara/brokerIntake";

/** Clara — inscription courtier immobilier, une question à la fois. */
export default function BrokerClaraIntake() {
  const { user } = useAuth();
  const [answers, setAnswers] = useState<BrokerAnswers>({});
  const [draft, setDraft] = useState("");
  const [code, setCode] = useState("AGENT01");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const q = nextBrokerQuestion(answers);
  const { done, total } = brokerProgress(answers);
  const row = toBrokerProfileRow(answers);

  const submit = () => { if (!q || !draft.trim()) return; setAnswers(a => ({ ...a, [q.field]: draft.trim() })); setDraft(""); };

  const save = async () => {
    if (!user) { toast.error("Connectez-vous pour créer votre fiche."); return; }
    setBusy(true);
    try {
      const { error } = await supabase.from("broker_profiles").insert({ profile_id: user.id, ...row } as never);
      if (error) throw error;
      setSaved(true);
      const { data } = await (supabase.rpc as any)("broker_activate_promo", { p_code: code });
      const status = (data as { status?: string } | null)?.status;
      toast.success(status === "activated" ? "12 mois gratuits activés." : status === "pending_verification"
        ? "Code AGENT01 enregistré : il s'active dès la vérification de votre permis OACIQ." : "Fiche enregistrée.");
    } catch { toast.error("Je n'ai pas pu enregistrer votre fiche. Réessayez dans un instant."); }
    finally { setBusy(false); }
  };

  return (
    <div className="max-w-2xl mx-auto px-5 py-10 space-y-6">
      <p className="text-sm text-muted-foreground">Clara · {done}/{total}</p>
      <p className="rounded-[28px] border p-4 text-foreground">{BROKER_VALUE_PITCH}</p>
      {q ? (
        <form onSubmit={e => { e.preventDefault(); submit(); }} className="space-y-3">
          <p className="text-lg font-semibold text-foreground">{q.fr}</p>
          <Input aria-label={q.fr} value={draft} onChange={e => setDraft(e.target.value)} autoFocus />
          <Button type="submit" className="w-full">Continuer</Button>
        </form>
      ) : (
        <section className="space-y-4 rounded-[28px] border p-6">
          <h2 className="text-2xl font-bold text-primary">{row.agency_name}</h2>
          <p className="text-foreground">{row.bio} · {row.service_areas.join(", ")}</p>
          {row.specialties.length > 0 && <p className="text-sm text-foreground">Spécialités : {row.specialties.join(", ")}</p>}
          <p className="text-sm text-foreground">Permis OACIQ {row.license_number} — Déclaré, vérification en attente</p>
          <Input aria-label="Code promotionnel" value={code} onChange={e => setCode(e.target.value)} />
          <p className="text-xs text-muted-foreground">AGENT01 : 12 mois gratuits dès l'activation, réservé aux courtiers vérifiés. Aucune carte, aucun renouvellement payant.</p>
          <Button className="w-full" disabled={busy || saved} onClick={save}>{saved ? "Fiche enregistrée" : "Créer ma fiche"}</Button>
        </section>
      )}
    </div>
  );
}
