import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle2, Loader2, Mic, MicOff, Pencil, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { openAuthOverlay } from "@/hooks/useAuthOverlay";
import LanguageToggle, { useLanguage } from "@/components/ui/LanguageToggle";
import { growthRequest, useGrowthVoice, type SpeechTicket } from "@/hooks/useGrowthVoice";
import { BROKER_QUESTIONS, brokerAnswerError, brokerAnswersFromProfile, brokerProgress, brokerValuePitch, nextBrokerQuestion, prefillAnnualMandateGoal, sanitizeBrokerAnswers, toBrokerProfileRow, type BrokerAnswers, type BrokerField } from "@/lib/clara/brokerIntake";

type Draft = { answers: BrokerAnswers; draft: string; editing: BrokerField | null; code: string; updatedAt: number };
type Promo = { status: "activated" | "already_activated" | "pending_verification"; expires_at?: string; active?: boolean; amount_cents?: number; auto_renew?: boolean };
type RpcResult<T> = { data: T | null; error: { message?: string; code?: string } | null };
const rpc = <T,>(name: string, args?: Record<string, unknown>) => supabase.rpc(name as never, args as never) as unknown as Promise<RpcResult<T>>;
const answerSignature = (answers: BrokerAnswers) => JSON.stringify(sanitizeBrokerAnswers(answers));
const draftKey = (scope: string) => `unpro:broker-intake:v1:${scope}`;
const emptyDraft = (): Draft => ({ answers: {}, draft: "", editing: null, code: "AGENT01", updatedAt: 0 });
function readDraft(scope: string): Draft {
  try {
    const raw = sessionStorage.getItem(draftKey(scope));
    if (!raw) return emptyDraft();
    const value = JSON.parse(raw) as Partial<Draft>;
    return { answers: sanitizeBrokerAnswers(value.answers), draft: typeof value.draft === "string" ? value.draft.slice(0, 2000) : "", editing: BROKER_QUESTIONS.some(q => q.field === value.editing) ? value.editing! : null, code: typeof value.code === "string" ? value.code.slice(0, 40) : "AGENT01", updatedAt: Number(value.updatedAt) || 0 };
  } catch { return emptyDraft(); }
}
const copy = {
  fr: { title: "Votre fiche de courtier avec Clara", answer: "Votre réponse", next: "Continuer", update: "Enregistrer la réponse", edit: "Modifier", review: "Vérifiez vos réponses", preview: "Aperçu de votre fiche", declared: "Déclaré, vérification en attente", verified: "Permis vérifié", code: "Code promotionnel", terms: "AGENT01 : 12 mois gratuits dès l'activation, réservé aux courtiers vérifiés. Aucune carte de crédit, aucun renouvellement payant automatique.", save: "Créer ma fiche", updateProfile: "Enregistrer ma fiche", saving: "Enregistrement…", saved: "Fiche enregistrée.", pending: "Votre code AGENT01 est enregistré. Vos 12 mois gratuits commencent dès la vérification de votre permis OACIQ.", activated: "Vos 12 mois gratuits sont activés.", expires: "Fin de la période", retryPromo: "Réessayer l'activation gratuite", retry: "Réessayer", connect: "Me connecter pour enregistrer ma fiche", mic: "Activer le micro avec mon accord", pause: "Mettre la voix et le micro en pause", repeat: "Réécouter Clara", listening: "Je vous écoute…", thinking: "Clara prépare sa réponse…", speaking: "Clara vous parle", idle: "Clara · Maude", consent: "Le micro s'active avec votre accord et celui de votre navigateur. Vous pouvez aussi écrire.", voiceError: "L'audio est indisponible pour le moment. Votre réponse écrite reste disponible.", loadError: "Je n'ai pas pu récupérer votre fiche. Vos réponses dans cet onglet sont conservées.", saveError: "Je n'ai pas pu enregistrer votre fiche. Vos réponses sont conservées; réessayez.", authError: "Votre session a expiré. Reconnectez-vous pour reprendre avec vos réponses conservées.", promoError: "Votre fiche est enregistrée, mais l'activation gratuite n'a pas abouti. Vous pouvez réessayer sans créer une autre fiche.", invalidCode: "Ce code promotionnel n'est pas reconnu. Vérifiez-le puis réessayez.", licenseConflict: "Ce permis est déjà lié à une activation. Faites vérifier votre dossier avant de continuer.", dashboard: "Ouvrir mon espace courtier", resume: "Votre progression est conservée dans cet onglet.", loading: "Je retrouve votre fiche…", cancelEdit: "Annuler la modification" },
  en: { title: "Your broker profile with Clara", answer: "Your answer", next: "Continue", update: "Save answer", edit: "Edit", review: "Review your answers", preview: "Your profile preview", declared: "Declared, verification pending", verified: "Licence verified", code: "Promotional code", terms: "AGENT01: 12 free months from activation for verified brokers. No credit card and no automatic paid renewal.", save: "Create my profile", updateProfile: "Save my profile", saving: "Saving…", saved: "Profile saved.", pending: "Your AGENT01 code is saved. Your 12 free months start once your OACIQ licence is verified.", activated: "Your 12 free months are activated.", expires: "Period ends", retryPromo: "Retry free activation", retry: "Retry", connect: "Sign in to save my profile", mic: "Enable the microphone with my consent", pause: "Pause voice and microphone", repeat: "Hear Clara again", listening: "I'm listening…", thinking: "Clara is preparing a response…", speaking: "Clara is speaking", idle: "Clara · Maude", consent: "The microphone starts with your consent and your browser's permission. You can also type.", voiceError: "Audio is unavailable for now. You can still type your answer.", loadError: "I couldn't retrieve your profile. Your answers in this tab are saved.", saveError: "I couldn't save your profile. Your answers are preserved; please retry.", authError: "Your session expired. Sign in again to continue with your saved answers.", promoError: "Your profile is saved, but free activation did not finish. Retry without creating another profile.", invalidCode: "This promotional code is not recognized. Check it and try again.", licenseConflict: "This licence is already linked to an activation. Please have your profile reviewed before continuing.", dashboard: "Open my broker dashboard", resume: "Your progress is saved in this tab.", loading: "Retrieving your profile…", cancelEdit: "Cancel editing" },
};

/** Existing broker route, deterministic intake and the shared Maude voice transport. */
export default function BrokerClaraIntake() {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const requestedGoal = (location.state as { desiredAnnualMandates?: unknown } | null)?.desiredAnnualMandates;
  const { lang, setLang } = useLanguage();
  const c = copy[lang];
  const scope = user?.id ?? "guest";
  const [answers, setAnswers] = useState<BrokerAnswers>({});
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<BrokerField | null>(null);
  const [code, setCode] = useState("AGENT01");
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [promo, setPromo] = useState<Promo | null>(null);
  const [promoActive, setPromoActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [loadRevision, setLoadRevision] = useState(0);
  const [voiceError, setVoiceError] = useState(false);
  const [voicePaused, setVoicePaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const scopeRef = useRef("guest");
  const lastSaved = useRef("");
  const saveLock = useRef<string | null>(null);
  const hydrated = loadedScope === scope && !isLoading;
  const question = editing ? BROKER_QUESTIONS.find(q => q.field === editing)! : nextBrokerQuestion(answers);
  const current = useRef({ question, answers, busy, hydrated });
  current.current = { question, answers, busy, hydrated };
  const voice = useGrowthVoice(lang, text => acceptAnswer(text));
  const voiceRef = useRef(voice); voiceRef.current = voice;
  const firstSpoken = useRef(false);
  const promptField = question?.field ?? "review";
  const { done, total } = brokerProgress(answers);
  const row = toBrokerProfileRow(answers);
  const dirty = answerSignature(answers) !== lastSaved.current;

  useEffect(() => {
    if (isLoading) return;
    let active = true;
    const previousScope = scopeRef.current;
    if (previousScope !== scope) voiceRef.current.clearTranscript();
    scopeRef.current = scope;
    const stored = readDraft(scope);
    const ownDraftExists = Object.keys(stored.answers).length > 0 || !!stored.draft;
    const transferGuest = scope !== "guest" && previousScope === "guest" && !ownDraftExists;
    const local = transferGuest ? readDraft("guest") : stored;
    const localAnswers = prefillAnnualMandateGoal(local.answers, requestedGoal);
    setLoadedScope(null); setLoadFailed(false); setAuthNeeded(false); setError(""); setPromo(null); setPromoActive(false); setProfile(null); setProfileSaved(false); setBusy(false); lastSaved.current = "";
    setAnswers(localAnswers); setDraft(local.draft); setEditing(local.editing); setCode(local.code);
    if (scope === "guest") { setLoadedScope(scope); return () => { active = false; }; }
    void rpc<Record<string, unknown>>("broker_get_my_profile").then(result => {
      if (!active) return;
      if (result.error) { setLoadFailed(true); setAuthNeeded(/auth_required|jwt.*expired|session.*(expired|missing)/i.test(result.error.message ?? "")); return; }
      const saved = result.data;
      if (saved) {
        const restored = brokerAnswersFromProfile(saved);
        // Account data wins a guest handoff; an explicit same-account edit stays a draft.
        const serverTime = Date.parse(String(saved.updated_at ?? ""));
        const newerDraft = !transferGuest && (!Number.isFinite(serverTime) || local.updatedAt > serverTime);
        setAnswers(prefillAnnualMandateGoal(newerDraft ? { ...restored, ...local.answers } : { ...local.answers, ...restored }, requestedGoal));
        lastSaved.current = answerSignature(restored); setProfile(saved); setProfileSaved(true);
        if (typeof saved.promo_activated_at === "string" && typeof saved.promo_expires_at === "string") setPromo({ status: "already_activated", expires_at: saved.promo_expires_at });
        else if (saved.promo_pending === true) setPromo({ status: "pending_verification" });
        setPromoActive(saved.promo_active === true);
      }
      if (previousScope === "guest") { try { sessionStorage.removeItem(draftKey("guest")); } catch { /* memory draft is preserved */ } }
    }).catch(() => { if (active) setLoadFailed(true); }).finally(() => { if (active) setLoadedScope(scope); });
    return () => { active = false; };
  }, [scope, isLoading, loadRevision, requestedGoal]);

  useEffect(() => {
    if (!hydrated) return;
    try { sessionStorage.setItem(draftKey(scope), JSON.stringify({ answers, draft, editing, code, updatedAt: Date.now() } satisfies Draft)); } catch { /* Private browsing: keep the draft in memory. */ }
  }, [answers, draft, editing, code, hydrated, scope]);

  useEffect(() => {
    if (!hydrated || voicePaused) return;
    const controller = new AbortController();
    let active = true;
    voiceRef.current.preparing(); setVoiceError(false);
    void growthRequest("broker-intake-prompt", { field: promptField, lang, intro: !firstSpoken.current }, controller.signal).then(response => response.json()).then((data: { reply?: string; audioTicket?: SpeechTicket | null }) => {
      if (!active) return;
      if (typeof data.reply !== "string" || !data.audioTicket) throw new Error("voice_unavailable");
      firstSpoken.current = true;
      return voiceRef.current.speak(data.audioTicket, data.reply);
    }).catch(() => { if (active) { setVoiceError(true); void voiceRef.current.speak(null, ""); } });
    return () => { active = false; controller.abort(); voiceRef.current.preparing(); };
  }, [hydrated, promptField, lang, replay, voicePaused]);

  function acceptAnswer(text: string) {
    const state = current.current;
    if (!state.question || state.busy || !state.hydrated) { voiceRef.current.fail(); return; }
    const validation = brokerAnswerError(state.question.field, text, lang);
    if (validation) { setDraft(text); setError(validation); setReplay(n => n + 1); voiceRef.current.fail(); return; }
    voiceRef.current.preparing();
    setAnswers(previous => ({ ...previous, [state.question!.field]: text.trim() }));
    setDraft(""); setEditing(null); setError(""); setPromo(null); setPromoActive(false);
  }

  function startEdit(field: BrokerField) {
    voiceRef.current.preparing(); setEditing(field); setDraft(answers[field] ?? ""); setError("");
  }

  function signIn() {
    setAuthNeeded(false);
    openAuthOverlay({ label: c.connect, returnPath: "/courtiers/onboarding", action: "broker_intake" });
  }

  async function save() {
    if (saveLock.current === scope || !hydrated || nextBrokerQuestion(answers)) return;
    if (!user || authNeeded) { signIn(); return; }
    if (loadFailed) { setLoadRevision(n => n + 1); return; }
    const invalid = BROKER_QUESTIONS.filter(q => !q.skip?.(answers)).find(q => brokerAnswerError(q.field, answers[q.field] ?? "", lang));
    if (invalid) { startEdit(invalid.field); setError(brokerAnswerError(invalid.field, answers[invalid.field] ?? "", lang)!); return; }
    saveLock.current = scope; setBusy(true); setError("");
    let saved = profileSaved;
    const savingScope = scope;
    try {
      if (!profileSaved || dirty) {
        const result = await rpc<{ broker_id: string; status: string }>("broker_save_intake", { p_answers: answers });
        if (result.error) throw result.error;
        if (!result.data?.broker_id || result.data.status !== "saved") throw new Error("save_unconfirmed");
        if (scopeRef.current !== savingScope) return;
        saved = true; setProfileSaved(true); lastSaved.current = answerSignature(answers);
      }
      if (code.trim()) {
        const result = await rpc<Promo>("broker_activate_promo", { p_code: code.trim().toUpperCase() });
        if (result.error) throw result.error;
        if (!result.data || !["activated", "already_activated", "pending_verification"].includes(result.data.status) || result.data.amount_cents !== 0 || result.data.auto_renew !== false) throw new Error("activation_unconfirmed");
        if (scopeRef.current !== savingScope) return;
        setPromo(result.data);
        setPromoActive(result.data.active === true);
      }
    } catch (failure) {
      if (scopeRef.current !== savingScope) return;
      const message = failure && typeof failure === "object" && "message" in failure ? String(failure.message) : "";
      const expired = /auth_required|jwt.*expired|session.*(expired|missing)/i.test(message);
      setAuthNeeded(expired);
      setError(expired ? c.authError : /invalid.*code|code.*invalid|unsupported_promo/i.test(message) ? c.invalidCode : /license.*(used|conflict|claimed)|duplicate_license|promotion_already_used/i.test(message) ? c.licenseConflict : saved ? c.promoError : c.saveError);
    } finally { if (saveLock.current === savingScope) saveLock.current = null; if (scopeRef.current === savingScope) setBusy(false); }
  }

  const verified = (promoActive && !dirty) || (profile?.license_verification_status === "verified" && !!profile?.license_verified_at && profile?.license_number === row.license_number && profile?.professional_name === row.professional_name && profile?.agency_name === row.agency_name);
  const activePeriod = promoActive && promo?.expires_at && Date.parse(promo.expires_at) > Date.now();
  return <div className="mx-auto max-w-2xl space-y-6 px-5 py-8">
    <div className="flex items-start justify-between gap-4"><div><p className="text-sm text-primary">Clara · {done}/{total}</p><h1 className="mt-1 text-2xl font-semibold text-foreground">{c.title}</h1></div><LanguageToggle lang={lang} onChange={setLang} className="shrink-0" /></div>
    <Progress value={total ? done / total * 100 : 0} aria-label={c.title} />
    <p className="rounded-[28px] border border-primary/20 bg-primary/5 p-5 text-foreground">{brokerValuePitch(lang)}</p>
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal rounded-full py-2" disabled={!hydrated || busy} aria-label={voice.enabled ? c.pause : c.mic} onClick={() => { setVoicePaused(voice.enabled); voice.activate(); }}><>{voice.enabled ? <Mic className="mr-2 h-4 w-4" /> : <MicOff className="mr-2 h-4 w-4" />}{voice.enabled ? c.pause : c.mic}</></Button><Button type="button" variant="ghost" className="min-h-11 rounded-full" disabled={!hydrated} onClick={() => { setVoicePaused(false); setReplay(n => n + 1); }}><Volume2 className="mr-2 h-4 w-4" />{c.repeat}</Button></div>
      <p className="text-sm text-muted-foreground" role="status">{c[voice.state]}</p>
      {hydrated && voice.transcript && <p aria-live="polite" className="break-words text-sm text-foreground">{voice.transcript}</p>}
      <p className="text-xs text-muted-foreground">{c.consent}</p>
      {(voiceError || voice.notice) && <p className="text-sm text-muted-foreground">{voiceError ? c.voiceError : voice.notice}</p>}
    </div>
    {!hydrated ? <p role="status" className="flex gap-2"><Loader2 className="h-4 w-4 animate-spin" />{c.loading}</p> : <>
      {loadFailed && <div role="alert" className="rounded-2xl border p-4"><p>{authNeeded ? c.authError : c.loadError}</p><Button className="mt-3 h-auto min-h-11 max-w-full whitespace-normal rounded-full" variant="outline" onClick={authNeeded ? signIn : () => setLoadRevision(n => n + 1)}>{authNeeded ? c.connect : c.retry}</Button></div>}
      {question ? <form onSubmit={event => { event.preventDefault(); acceptAnswer(draft); }} className="space-y-4">
        <label htmlFor="broker-answer" className="block text-lg font-semibold text-foreground" aria-live="polite">{question[lang]}</label>
        <Textarea id="broker-answer" key={question.field} autoFocus rows={3} maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} className="min-h-24 text-base" />
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy || !draft.trim()} className="h-auto min-h-12 min-w-0 flex-1 whitespace-normal rounded-full py-3">{editing ? c.update : c.next}</Button>{editing && <Button type="button" variant="ghost" className="h-auto min-h-12 max-w-full whitespace-normal rounded-full py-3" onClick={() => { setEditing(null); setDraft(""); setError(""); }}>{c.cancelEdit}</Button>}</div>
      </form> : <section className="space-y-5 rounded-[28px] border border-primary/20 bg-card p-6">
        <p className="text-sm text-primary">{c.preview}</p><h2 className="break-words text-2xl font-semibold text-primary">{row.professional_name}</h2><p className="break-words text-foreground">{row.agency_name} · {row.service_areas.join(", ")}</p><p className="text-sm text-foreground">{row.specialties.join(", ")}</p>
        <p className="text-sm text-foreground">OACIQ {row.license_number} · {verified ? c.verified : c.declared}</p>
        <label className="block text-sm">{c.code}<Input aria-label={c.code} value={code} maxLength={40} onChange={event => { setCode(event.target.value); setError(""); setPromo(null); }} className="mt-2 h-12 text-base" /></label>
        <p className="text-xs leading-relaxed text-muted-foreground">{c.terms}</p>
        {profileSaved && !dirty && <div role="status" className="rounded-2xl bg-primary/5 p-4"><p className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{c.saved}</p>{promo?.status === "pending_verification" && <p className="mt-2 text-sm">{c.pending}</p>}{activePeriod && <p className="mt-2 text-sm">{c.activated} {c.expires} : {new Date(promo!.expires_at!).toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA")}.</p>}{promo?.status === "already_activated" && !promoActive && <p className="mt-2 text-sm">{lang === "en" ? "This free activation has already been used and is currently inactive." : "Cette activation gratuite a déjà été utilisée et n’est pas active actuellement."}</p>}</div>}
        <Button className="h-auto min-h-12 w-full whitespace-normal rounded-full py-3" disabled={busy || loadFailed || (profileSaved && !dirty && !!promo && !error)} onClick={() => void save()}>{busy ? c.saving : !user || authNeeded ? c.connect : profileSaved && !dirty && error ? c.retryPromo : profileSaved ? c.updateProfile : c.save}</Button>
        {profileSaved && <Button asChild variant="outline" className="h-auto min-h-12 w-full whitespace-normal rounded-full py-3"><Link to="/broker">{c.dashboard}</Link></Button>}
      </section>}
      {error && <p role="alert" className="rounded-2xl border border-destructive/40 p-4 text-sm">{error}</p>}
      {done > 0 && <details className="rounded-2xl border p-4"><summary className="cursor-pointer text-sm font-medium">{c.review}</summary><dl className="mt-4 space-y-5">{BROKER_QUESTIONS.filter(q => answers[q.field]?.trim() && !q.skip?.(answers)).map(q => <div key={q.field} className="space-y-1"><dt className="text-xs text-muted-foreground">{q[lang]}</dt><dd className="flex items-start justify-between gap-3"><span className="min-w-0 break-words text-sm">{answers[q.field]}</span><Button type="button" variant="ghost" size="sm" className="min-h-10 shrink-0 rounded-full" disabled={busy} aria-label={`${c.edit} : ${q[lang]}`} onClick={() => startEdit(q.field)}><Pencil className="mr-1 h-3 w-3" />{c.edit}</Button></dd></div>)}</dl></details>}
      <p className="text-xs text-muted-foreground">{c.resume}</p>
    </>}
  </div>;
}
