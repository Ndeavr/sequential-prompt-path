import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { getClaraQualification, saveClaraQualification, flushClaraQualification } from "@/services/clara/claraContractorQualification";

export const AVAILABILITY_CAMPAIGN = "dites_le_a_clara";
const OPTIONS = [
  ["this_week", "Cette semaine", "This week"],
  ["2_weeks", "D’ici 2 semaines", "Within 2 weeks"],
  ["1_month", "D’ici 1 mois", "Within a month"],
  ["next_season", "Prochaine saison", "Next season"],
] as const;

/** Organic campaign entry: no new route, payment, lead or outreach. */
export default function ClaraAvailabilityCampaign({ onContinue }: { onContinue: () => void }) {
  const { lang } = useLanguage();
  const fr = lang !== "en";
  const [initial] = useState(getClaraQualification);
  const [company, setCompany] = useState(initial.business_name || "");
  const [trade, setTrade] = useState(initial.primary_trade || "");
  const [territory, setTerritory] = useState(initial.service_areas?.join(", ") || "");
  const [availability, setAvailability] = useState<string>(() => OPTIONS.some(([key]) => key === initial.availability) ? initial.availability! : "");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const valid = company.trim().length > 1 && trade.trim().length > 1 && territory.trim().length > 1 && OPTIONS.some(([key]) => key === availability) && consent;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || state === "saving" || state === "saved") return;
    setState("saving");
    try {
      saveClaraQualification({
        business_name: company.trim(),
        primary_trade: trade.trim(),
        service_areas: territory.split(",").map(v => v.trim()).filter(Boolean),
        availability,
        availability_consent: { purpose: "matching_profile", source: AVAILABILITY_CAMPAIGN, version: 1, accepted_at: new Date().toISOString() },
      }, "declared", { replaceLists: true });
      await flushClaraQualification();
      setState("saved");
    } catch {
      setState("error");
    }
  }

  return <section className="mb-7 max-w-xl rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="clara-availability-heading">
    <h2 id="clara-availability-heading" className="text-xl font-bold">{fr ? "Vous êtes disponibles ? Dites-le à Clara !" : "Have availability? Tell Clara!"}</h2>
    <p className="mt-2 text-sm text-muted-foreground">{fr ? "Je tiens compte de votre spécialité, de votre territoire et de vos disponibilités pour votre profil UNPRO." : "I take your trade, service area and availability into account for your UNPRO profile."}</p>
    {state === "saved" ? <div className="mt-4 space-y-3" role="status">
      <p className="font-semibold text-success">{fr ? "Vos disponibilités ont été enregistrées." : "Your availability has been saved."}</p>
      <p className="text-sm">{fr ? "Continuez vers l’audit gratuit pour compléter votre profil. Aucun paiement effectué." : "Continue to the free audit to complete your profile. No payment was made."}</p>
      <Button type="button" onClick={onContinue}>{fr ? "Continuer mon profil" : "Continue my profile"}</Button>
    </div> : <form onSubmit={submit} className="mt-4 space-y-3">
      <label className="block text-sm font-medium">{fr ? "Entreprise" : "Business"}<Input required maxLength={150} value={company} onChange={e => setCompany(e.target.value)} /></label>
      <label className="block text-sm font-medium">{fr ? "Métier" : "Trade"}<Input required maxLength={100} value={trade} onChange={e => setTrade(e.target.value)} /></label>
      <label className="block text-sm font-medium">{fr ? "Territoires desservis (séparés par des virgules)" : "Service areas (comma-separated)"}<Input required maxLength={300} value={territory} onChange={e => setTerritory(e.target.value)} /></label>
      <label className="block text-sm font-medium">{fr ? "Prochaine disponibilité" : "Next availability"}<select required value={availability} onChange={e => setAvailability(e.target.value)} className="mt-1 block h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
        <option value="">{fr ? "Choisir" : "Choose"}</option>
        {OPTIONS.map(([key, label, en]) => <option key={key} value={key}>{fr ? label : en}</option>)}
      </select></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1" />{fr ? "J’accepte que UNPRO utilise ces renseignements pour préparer mon profil et évaluer les jumelages compatibles. Cela ne constitue pas un consentement aux messages promotionnels." : "I agree that UNPRO may use these details to prepare my profile and assess compatible matches. This is not consent to promotional messages."}</label>
      {state === "error" && <p role="alert" className="text-sm text-destructive">{fr ? "Sauvegarde non confirmée. Réessayez." : "Save not confirmed. Please retry."}</p>}
      <Button type="submit" disabled={!valid || state === "saving"} className="w-full min-h-12">{state === "saving" ? (fr ? "Enregistrement…" : "Saving…") : (fr ? "Transmettre mes disponibilités" : "Share my availability")}</Button>
      <p className="text-xs text-muted-foreground">{fr ? "Sans paiement ni engagement à cette étape." : "No payment or commitment at this step."}</p>
    </form>}
  </section>;
}
