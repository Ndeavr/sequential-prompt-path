import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MessageCircle, MapPin, List, Circle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import AddressVerifiedInput from "@/components/address/AddressVerifiedInput";
import PhoneOtpForm from "@/components/auth/PhoneOtpForm";
import { useAuthSession } from "@/stores/authSessionStore";
import { atticAddress, previewAtticMatches, readKnownAtticAddress, writeAtticBooking, type AtticMatch } from "@/services/atticProjectHandoff";
import { atticClaraText, buildAtticContext, type AtticLanguage } from "@/lib/atticIntelligence";
import type { AtticSessionDraft } from "@/lib/atticSessionDraft";
import { isVerified } from "@/types/address";

const ClaraConversationBox = lazy(() => import("@/components/home-light/ClaraConversationBox"));
export default function AtticMatchingDialog({ state, onChange, open, onOpenChange, lang, sourcePage, scope }: {
  state: AtticSessionDraft; onChange: (s: AtticSessionDraft) => void; open: boolean; onOpenChange: (v: boolean) => void;
  lang: AtticLanguage; sourcePage: string; scope: string;
}) {
  const fr = lang === "fr", t = (f: string, e: string) => fr ? f : e;
  const { session, loading: authLoading } = useAuthSession(); const userId = session?.user.id;
  const navigate = useNavigate(); const [editing, setEditing] = useState(!state.address);
  const [matches, setMatches] = useState<AtticMatch[]>([]); const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(false); const [reason, setReason] = useState<string | null>(null);
  const [clara, setClara] = useState(false); const [knownLoading, setKnownLoading] = useState(false);
  const stateRef = useRef(state); stateRef.current = state; const onChangeRef = useRef(onChange); onChangeRef.current = onChange;
  const location = atticAddress(state.address);
  useEffect(() => {
    if (!open || !userId || stateRef.current.address) return;
    let active = true; setKnownLoading(true);
    readKnownAtticAddress(userId).then(address => {
      if (active && address && !stateRef.current.address) { onChangeRef.current({ ...stateRef.current, address, confirmed: false }); setEditing(false); }
    }).catch(() => { /* The address can still be entered explicitly; no unrelated fallback. */ }).finally(() => { if (active) setKnownLoading(false); });
    return () => { active = false; };
  }, [open, userId]);
  const projectKey = JSON.stringify(state.draft);
  const addressKey = JSON.stringify(state.address);
  useEffect(() => {
    if (!open || !state.confirmed || state.draft.illustration || !userId) { setMatches([]); return; }
    let active = true; setPending(true); setFailure(false); setMatches([]);
    previewAtticMatches(stateRef.current.draft, lang, sourcePage, stateRef.current.address)
      .then(result => { if (active) { setMatches(result.matches); setReason(result.reason); } })
      .catch(() => { if (active) setFailure(true); }).finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [open, state.confirmed, userId, projectKey, addressKey, lang, sourcePage]);
  const context = { ...buildAtticContext(state.draft, lang, sourcePage), homeowner_property_address: state.confirmed ? location : null, address_confirmed: state.confirmed };
  const handoff = { id: `${state.handoffId}:${state.confirmed ? "confirmed" : "pending"}`, text: atticClaraText(state.draft, lang, sourcePage) + (state.confirmed && location ? `\n${t("Adresse confirmée par moi (déclarée, pas une vérification technique)", "Address confirmed by me (declared, not technical verification)")}: ${location.address}.` : ""), projectContext: context };
  const editAddress = () => { setEditing(true); setClara(false); onChange({ ...state, confirmed: false }); };
  const humanReason = (r: string) => fr ? r : ({ "Dessert la zone": "Serves the area", "Catégorie exacte": "Assigned insulation category", "Vérifié": "Verified", "Même langue": "Shared language" }[r] ?? (r.includes("avis") ? "Recorded reviews" : r.includes("expérience") ? "Recorded experience" : "Compatibility based on recorded declarations"));
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="home-light max-w-3xl max-h-[94dvh] overflow-y-auto bg-background text-foreground">
    <DialogHeader><DialogTitle>{t("Votre projet d’isolation d’entretoit", "Your attic insulation project")}</DialogTitle><DialogDescription>{t("Améliorer l’isolation de mon entretoit", "Improve my attic insulation")}</DialogDescription></DialogHeader>
    {state.draft.illustration && <div className="space-y-4"><p>{t("L’exemple décrit-il votre projet : maison, 1 000 pi², R-20 actuel et R-60 final?", "Does the example describe your project: house, 1,000 ft², existing R-20 and final R-60?")}</p><Button onClick={() => onChange({ ...state, draft: { ...state.draft, illustration: false } })}>{t("Confirmer ces valeurs pour mon projet", "Confirm these values for my project")}</Button><Button variant="outline" onClick={() => onOpenChange(false)}>{t("Modifier mes valeurs", "Edit my values")}</Button></div>}
    {!state.draft.illustration && !state.confirmed && <div className="space-y-4">
      {knownLoading && <p role="status">{t("Votre adresse…", "Your address…")}</p>}
      {state.address && !editing ? <><p className="font-medium break-words">{t("Est-ce pour votre maison au", "Is this for your home at")} {location?.address ?? (isVerified(state.address) ? state.address.fullAddress : state.address.raw)} ?</p><div className="flex gap-3"><Button disabled={!location} onClick={() => onChange({ ...state, confirmed: true })}>{t("Oui", "Yes")}</Button><Button variant="outline" onClick={editAddress}>{t("Modifier", "Edit")}</Button></div></> : <>
        <p>{t("J’aurais besoin de votre adresse pour trouver le bon entrepreneur.", "I need your address to find the right contractor.")}</p>
        <AddressVerifiedInput key={`${scope}:address`} value={state.address} onChange={address => onChange({ ...state, address, confirmed: false })} label={t("Adresse de la maison", "Home address")} placeholder={t("Votre adresse", "Your address")} locale={lang} />
        <Button disabled={!location || authLoading} onClick={() => { setEditing(false); }}><MapPin />{t("Vérifier cette adresse", "Review this address")}</Button>
      </>}
    </div>}
    {!state.draft.illustration && state.confirmed && <>
      <div className="flex flex-wrap items-start justify-between gap-3"><p className="break-words min-w-0">{location?.address}</p><Button variant="outline" onClick={editAddress}>{t("Modifier l’adresse", "Edit address")}</Button></div>
      {!session && <div className="space-y-4"><p>{t("Ouvrez votre session pour rechercher les entrepreneurs compatibles avec votre projet. Vos réponses restent ici.", "Sign in to search for contractors compatible with your project. Your answers stay here.")}</p><PhoneOtpForm /></div>}
      {session && <><div role="group" aria-label={t("Présentation des entrepreneurs", "Contractor view")} className="flex flex-wrap gap-2">
        <Button variant={state.view === "list" ? "default" : "outline"} aria-pressed={state.view === "list"} onClick={() => onChange({ ...state, view: "list" })}><List />{t("Entrepreneurs", "Contractors")}</Button>
        <Button variant={state.view === "bubbles" ? "default" : "outline"} aria-pressed={state.view === "bubbles"} onClick={() => onChange({ ...state, view: "bubbles" })}><Circle />Réno-Bulles</Button></div>
        {pending ? <p role="status" className="flex gap-2"><Loader2 className="animate-spin motion-reduce:animate-none" />{t("Recherche des compatibilités…", "Checking compatibility…")}</p> : failure ? <div role="alert" className="space-y-3"><p>{t("La recherche n’a pas abouti. Vos réponses sont conservées; relancez la recherche ou poursuivez avec Clara.", "The search could not be completed. Your answers are preserved; retry or continue with Clara.")}</p><Button variant="outline" onClick={() => onChange({ ...state, handoffId: crypto.randomUUID(), confirmed: false })}>{t("Revoir et relancer", "Review and retry")}</Button></div> : matches.length ?
          <div className={state.view === "bubbles" ? "attic-bubbles grid gap-4 sm:grid-cols-3" : "grid gap-4"} data-testid="attic-shortlist">
            {matches.map((m, i) => <article key={m.id} className={state.view === "bubbles" ? "rounded-full aspect-square border border-border bg-muted flex flex-col items-center justify-center text-center p-5 min-w-0" : "rounded-md border border-border p-5 space-y-3"}>
              <p className="text-sm text-muted-foreground">{i === 0 ? t("Compatibilité recommandée", "Recommended fit") : t("Autre compatibilité", "Alternative fit")}</p>
              <h3 className="font-semibold text-base break-words">{m.business_name ?? t("Entrepreneur", "Contractor")}</h3>
              {state.view === "list" && <ul className="text-sm space-y-1">{m.reasons.map(r => <li key={r}>{humanReason(r)}</li>)}</ul>}
              {m.slug ? <Button variant="outline" className="mt-3 max-w-full" onClick={() => { writeAtticBooking(m.slug ?? "", scope); navigate(`/book/${encodeURIComponent(m.slug ?? "")}`); }}>{t("Voir les rendez-vous", "View appointments")}</Button> : <p className="text-sm">{t("Rendez-vous à confirmer avec Clara.", "Appointments to confirm with Clara.")}</p>}
            </article>)}
          </div> : <div className="space-y-3"><p>{reason === "material_support_unconfirmed" ? t("Aucun entrepreneur avec une compatibilité confirmée pour ce matériau dans ce secteur. Clara peut aider à préciser une solution.", "No contractor has confirmed support for this material in this area. Clara can help clarify the solution.") : t("Aucun entrepreneur admissible et compatible trouvé pour ces renseignements.", "No eligible compatible contractor was found for these details.")}</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={editAddress}>{t("Modifier le lieu", "Edit location")}</Button><Button variant="outline" onClick={() => { onOpenChange(false); document.getElementById("attic-new-material")?.focus(); }}>{t("Modifier le matériau", "Edit material")}</Button></div></div>}
      </>}
    </>}
    {!state.draft.illustration && <Button variant="outline" aria-expanded={clara} onClick={() => setClara(v => !v)}><MessageCircle />{t("Poursuivre avec Clara", "Continue with Clara")}</Button>}
    {clara && <div className="home-light min-h-96"><Suspense fallback={<p>{t("Clara reprend votre projet…", "Clara is resuming your project…")}</p>}><ClaraConversationBox grantHandoff={handoff} surface="embedded" /></Suspense></div>}
  </DialogContent></Dialog>;
}