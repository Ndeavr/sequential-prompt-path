import { SuggestedInput } from "@/components/ui/SuggestedInput";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import PaintingAccountGate from "./PaintingAccountGate";
import { useProperties, useCreateProperty } from "@/hooks/useProperties";
import { useAuth } from "@/hooks/useAuth";
import { saveAuthIntent } from "@/services/auth/authIntentService";
import { supabase } from "@/integrations/supabase/client";
import { hasConsent, CONSENT_CHANGED_EVENT } from "@/lib/cookieConsent";
import { measurePaintingCall, isPaintingAdLanding, measurePaintingRequest, paintingAttribution, paintingReturnQuery, syncPaintingPixelConsent } from "@/lib/paintingCampaign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

function formatPostal(value: string) {
  const compact = value.toUpperCase().replace(/[\s-]+/g, "");
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(compact)
    ? compact.slice(0, 3) + " " + compact.slice(3) : value.trim();
}

export default function PaintingAppointmentRequest() {
  const { user, isLoading } = useAuth();
  const properties = useProperties();
  const createProperty = useCreateProperty();
  const verified = !!(user?.email_confirmed_at || user?.phone_confirmed_at);
  const location = useLocation(), navigate = useNavigate();
  const [params] = useSearchParams();
  const paid = isPaintingAdLanding(params);
  const [en, setEn] = useState(params.get("lang") === "en" || (params.get("lang") !== "fr" && navigator.language.startsWith("en")));
  const draftKey = "unpro:painting:login:v1";
  const [draft] = useState(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (d?.until > Date.now() && typeof d.city === "string" && typeof d.rooms === "string"
        && d.city.trim() && d.rooms.trim() && d.city.length <= 100 && d.rooms.length <= 1000) return d;
    } catch { /* optional storage */ }
    return null;
  });
  const [step, setStep] = useState(draft ? 2 : 0);
  useEffect(() => {
    if (verified && (draft || step === 2)) {
      try { sessionStorage.removeItem(draftKey); } catch { /* optional storage */ }
    }
  }, [verified, draft, step]);
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [city, setCity] = useState<string>(draft?.city ?? "");
  const [postal, setPostal] = useState(""), [description, setDescription] = useState<string>(draft?.rooms ?? ""), [preferred, setPreferred] = useState("");
  const [permission, setPermission] = useState(false), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"sent"|"pending"|"owner"|null>(null), [error, setError] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const [confirmed, setConfirmed] = useState("");
  const [propertyNote, setPropertyNote] = useState("");
  const addressKey = JSON.stringify([user?.id, address, city, postal]);
  const locked = useRef(false);
  const previousAccount = useRef(user?.id);
  useEffect(() => {
    if (previousAccount.current && previousAccount.current !== user?.id) {
      setName(""); setPhone(""); setEmail(null); setPermission(false);
      setAddress(""); setPostal(""); setConfirmed(""); setOther(false);
      setResult(null); setPropertyNote(""); setError(""); setPreferred("");
      setStep(0); setCity(""); setDescription("");
    }
    previousAccount.current = user?.id;
  }, [user?.id]);
  useEffect(() => {
    if (!paid) return;
    const sync = () => { try { syncPaintingPixelConsent(hasConsent("marketing")); } catch { /* no booking dependency */ } };
    sync(); window.addEventListener(CONSENT_CHANGED_EVENT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(CONSENT_CHANGED_EVENT, sync); window.removeEventListener("storage", sync); };
  }, [paid]);
  const t = (fr: string, english: string) => en ? english : fr;
  useEffect(() => {
    if (!user || !verified || step !== 2 || result) return;
    let active = true;
    const fallback = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
    setName(current => current || fallback);
    setPhone(current => current || user.phone || "");
    void supabase.from("profiles").select("full_name,phone").eq("user_id", user.id).maybeSingle()
      .then(({data}) => {
        if (!active || !data) return;
        setName(current => current || data.full_name || "");
        setPhone(current => current || data.phone || "");
      });
    return () => { active = false; };
  }, [user, verified, step, result]);

  function remember() {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({city, rooms:description, until:Date.now()+1800000}));
    } catch { /* inline auth keeps the current form */ }
  }

  function external() {
    window.__lovableEvents?.track?.("project.painting_step", { flow: "form", step: "auth_external", paid, lang: en ? "en" : "fr" });
    remember();
    const query = paintingReturnQuery(params);
    query.set("lang", en ? "en" : "fr");
    const returnPath = location.pathname + "?" + query.toString();
    saveAuthIntent({returnPath, action:"painting_appointment_request", roleHint:"homeowner"});
    navigate("/login?returnTo=" + encodeURIComponent(returnPath));
  }

  async function saveAddress() {
    if (!address.trim() || confirmed !== addressKey) return;
    const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[\s.,-]+/g," ").trim();
    try {
      const {data, error: readError} = await properties.refetch();
      if (readError || !data) throw new Error();
      if (data.some(p => normalize(p.address ?? "") === normalize(address) && normalize(p.city ?? "") === normalize(city))) {
        setPropertyNote(t("Cette propriété figure déjà dans votre profil.", "This property is already in your profile."));
        return;
      }
      const code = formatPostal(postal);
      await createProperty.mutateAsync({address:address.trim(), city:city.trim(), province:"QC",
        ...(/^[A-Z]\d[A-Z] \d[A-Z]\d$/.test(code) ? {postal_code:code} : {})});
      setPropertyNote(data.length ? t("Propriété ajoutée.", "Property added.") : t("Votre première propriété est enregistrée.", "Your first property has been saved."));
    } catch {
      setPropertyNote(t("Votre demande est enregistrée. L’adresse n’a pas pu être ajoutée à votre profil. Ne renvoyez pas la demande.",
        "Your request was saved. The address could not be added to your profile. Do not resend the request."));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (locked.current || !user || !verified || (address.trim() && confirmed !== addressKey)) return;
    if (!permission) {
      window.__lovableEvents?.track?.("project.painting_error", { flow: "form", step: "submit", code: "consent_missing", paid, lang: en ? "en" : "fr" });
      setError(t("Cochez l’autorisation de contact.", "Please allow us to contact you."));
      return;
    }
    locked.current = true; setBusy(true); setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("painting-appointment-request", { body: {
        name, phone, city, address, email: email ?? user.email, other_project: other, postal_code: formatPostal(postal), description, preferred_at: Number.isFinite(Date.parse(preferred)) ? new Date(preferred).toISOString() : null, contact_permission: permission,
        attribution: paintingAttribution(params),
      } });
      if (invokeError || !data?.request_id || data?.status !== "pending") throw new Error(invokeError ? "http_error" : "unexpected_response");
      window.__lovableEvents?.track?.("project.painting_step", { flow: "form", step: data.route === "unpro" ? "saved_unpro" : "saved_contractor", paid, lang: en ? "en" : "fr" });
      // Count only a provider-accepted SMS from a measurable request.
      if (paid) measurePaintingRequest(data, hasConsent("marketing"));
      if (data.is_test === false && !data.duplicate) await saveAddress();
      if (data.route === "unpro") { setResult("owner"); return; }
      if (data.notification === "provider_accepted") {
        setResult("sent");
      } else setResult("pending");
    } catch (failure) {
      window.__lovableEvents?.track?.("project.painting_error", { flow: "form", step: "submit", code: (failure as Error)?.message === "unexpected_response" ? "unexpected_response" : "http_error", paid, lang: en ? "en" : "fr" });
      setError(t("La demande n’a pas pu être enregistrée. Vérifiez les informations et réessayez.", "The request could not be saved. Please check your details and try again."));
    } finally { locked.current = false; setBusy(false); }
  }
  return <main onClickCapture={event => measurePaintingCall(event.target, paid && hasConsent("marketing"))} className="min-h-screen bg-background px-4 py-10">
    {!result && step < 2 && <PaintingHumanHelp en={en} />}
    <section className="mx-auto max-w-lg space-y-5">
      <div className="flex justify-between items-center"><span className="font-semibold">UNPRO · Clara</span><Button type="button" variant="outline" size="sm" onClick={() => setEn(!en)}>{en ? "FR" : "EN"}</Button></div>
      <h1 className="text-2xl font-bold">{t("Peinture intérieure", "Interior painting")}</h1>
      {!result && (
        <a href="sms:+14503286776" className="inline-flex min-h-11 items-center rounded-xl bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
          {t("Par texto (450) 328-6776", "Text (450) 328-6776")}
        </a>
      )}
      {!result && step === 2 && <p>{t("Si La Boîte à Outils ne peut pas prendre votre projet, UNPRO fera le suivi.", "If La Boîte à Outils cannot take your project, UNPRO will follow up.")}</p>}
      {result ? <div className="rounded-xl border p-5 space-y-2" role="status">
        <h2 className="font-semibold">{result === "owner" ? t("Demande reçue par UNPRO", "UNPRO received your request") : result === "sent" ? t("Demande transmise", "Request sent") : t("Demande enregistrée", "Request saved")}</h2>
        <p>{t("Le rendez-vous n’est pas encore confirmé. Nous vous contacterons pour la suite.", "The appointment is not yet confirmed. We will contact you with the next steps.")}</p>
        {propertyNote && <p>{propertyNote}</p>}
      </div> : step < 2 ?
        <form key={step} className="space-y-4" onSubmit={event => {
          event.preventDefault();
          const field = event.currentTarget.querySelector<HTMLInputElement | HTMLTextAreaElement>("input,textarea");
          if (!(step === 0 ? city : description).trim()) {
            field?.focus();
            return;
          }
          setCity(city.trim());
          window.__lovableEvents?.track?.("project.painting_step", { flow: "form", step: step === 0 ? "city_done" : "rooms_done", paid, lang: en ? "en" : "fr" });
          setStep(step + 1);
        }}>
          {step === 0 ? <>
            <Label htmlFor="paint-city">{t("Bonjour, c’est Clara! Dans quelle ville se trouve votre projet de peinture intérieure?", "Hi, I’m Clara! What city is your interior painting project in?")}</Label>
            <div className="flex flex-wrap gap-2">
              {["Montréal", "Laval", "Longueuil"].map(place => (
                <Button key={place} type="button" variant="outline" className="min-h-11 rounded-full px-4"
                  onClick={() => { setCity(place); window.__lovableEvents?.track?.("project.painting_step", { flow: "form", step: "city_done", paid, lang: en ? "en" : "fr" }); setStep(1); }}>{place}</Button>
              ))}
            </div>
            <SuggestedInput kind="city" id="paint-city" autoComplete="address-level2" enterKeyHint="next"
              placeholder={t("Ou écrivez votre ville", "Or type your city")}
              onInvalid={e => e.currentTarget.setCustomValidity(t("Choisissez ou écrivez une ville.", "Choose or enter a city."))}
              onInput={e => e.currentTarget.setCustomValidity("")} pattern=".*\S.*" required maxLength={100} value={city} onChange={e => setCity(e.target.value)} />
          </> : <>
            <p>{city}</p>
            <Label htmlFor="paint-rooms">{t("Quelles pièces souhaitez-vous faire peindre?", "Which rooms would you like painted?")}</Label>
            <Textarea id="paint-rooms" autoFocus className="border-2 border-blue-600 caret-blue-700 focus-visible:ring-blue-600" required maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} />
            <Button type="button" variant="outline" onClick={() => setStep(0)}>{t("Retour", "Back")}</Button>
          </>}
          <Button type="submit" className="w-full min-h-11 rounded-full" disabled={step === 1 && !description.trim()}>{t("Continuer", "Continue")}</Button>
        </form> : isLoading ? <p>{t("Chargement…","Loading…")}</p> : !user ?
        <><p>{city} · {description}</p>
          <Button type="button" variant="outline" onClick={() => setStep(1)}>{t("Modifier","Edit")}</Button>
          <PaintingAccountGate en={en} remember={remember} external={external}/>
        </> : !verified ? <div role="status">
          <p>{t("Confirmez votre compte par courriel ou téléphone avant d’envoyer la demande.", "Verify your email or phone before sending your request.")}</p>
          <Button type="button" onClick={()=>{remember();window.location.reload();}}>{t("Reprendre","Resume")}</Button>
        </div> :
        <form className="space-y-4 rounded-xl border p-5" onSubmit={submit}>
          <div><Label htmlFor="p-name">{t("Nom", "Name")}</Label><Input id="p-name" value={name} onChange={e=>setName(e.target.value)} required maxLength={120}/></div>
          <div><Label htmlFor="p-phone">{t("Téléphone de rappel", "Callback phone")}</Label><Input id="p-phone" type="tel" value={phone} onChange={e=>setPhone(e.target.value)} required maxLength={40}/></div>
          <div><Label htmlFor="p-email">{t("Courriel", "Email")}</Label><Input id="p-email" type="text" inputMode="email" autoComplete="email" onBlur={e=>setEmail(e.target.value.trim())} maxLength={320} value={email ?? user?.email ?? ""} onChange={e=>setEmail(e.target.value)} /></div>
          {properties.data?.length === 0 && <p>{t("Confirmez l’adresse des travaux pour enregistrer votre première propriété.", "Confirm the project address to save your first property.")}</p>}
          <div><Label htmlFor="p-address">{t("Adresse des travaux (facultatif)", "Project address (optional)")}</Label><Input id="p-address" maxLength={200} value={address} onChange={e=>setAddress(e.target.value)} /></div>
          <label className="flex gap-2"><input type="checkbox" checked={other} onChange={e=>setOther(e.target.checked)} />{t("Mon projet dépasse la peinture intérieure ou je souhaite un suivi direct par UNPRO.", "My project goes beyond interior painting or I want UNPRO to follow up directly.")}</label>
          <div><Label htmlFor="p-city">{t("Ville", "City")}</Label><SuggestedInput kind="city" id="p-city" value={city} onChange={e=>setCity(e.target.value)} required maxLength={100}/></div>
          <p className="text-sm">{t("Indiquez votre courriel et votre code postal pour faciliter la transmission au peintre. Si une information manque, UNPRO vous rappellera.", "Add your email and postal code to help route the request to the painter. If details are missing, UNPRO will call you back.")}</p>
          <div><Label htmlFor="p-postal">{t("Code postal", "Postal code")}</Label><Input id="p-postal" value={postal} onChange={e=>{ setPostal(e.target.value); setError(""); }} onBlur={e=>setPostal(formatPostal(e.target.value))} maxLength={120}/></div>
          {address.trim() && <label className="flex gap-2"><input type="checkbox" checked={confirmed===addressKey} required
            onChange={e=>setConfirmed(e.target.checked ? addressKey : "")}/>
            <span>{t("Je confirme cette adresse au Québec et je souhaite l’enregistrer dans mon profil", "I confirm this Québec address and want to save it to my profile")} — {address}, {city} {formatPostal(postal)}</span>
          </label>}
          <div><Label htmlFor="p-project">{t("Pièces à peindre et détails du projet", "Rooms to paint and project details")}</Label><Textarea id="p-project" value={description} onChange={e=>setDescription(e.target.value)} required maxLength={1000}/></div>
          <div><Label htmlFor="p-time">{t("Date et heure souhaitées (facultatif)", "Preferred date and time (optional)")}</Label><Input id="p-time" type="datetime-local" value={preferred} onChange={e=>{ setPreferred(e.target.value); setError(""); }} /></div>
          <p className="text-sm">{t("Si les coordonnées ou la date sont à préciser, UNPRO vous rappellera au numéro indiqué.", "If your contact details or date need clarification, UNPRO will call the number provided.")}</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} required className="mt-1"/>{t("J’autorise UNPRO à conserver mes coordonnées et à me contacter pour ce projet. Si ma demande convient à La Boîte à Outils et que je n’ai pas choisi le suivi direct, UNPRO peut lui transmettre ma demande et mon numéro.", "I authorize UNPRO to save my contact details and contact me about this project. If eligible and I have not selected direct follow-up, UNPRO may share my request and phone number with La Boîte à Outils.")}</label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy || !permission} className="w-full">{busy ? t("Transmission…","Sending…") : t("Envoyer ma demande","Send my request")}</Button>
        </form>}
    </section>
  </main>;
}

function PaintingHumanHelp({ en }: { en: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const key = "unpro:reno:human-help:v1";
    try { if (sessionStorage.getItem(key)) return; } catch { /* private browsing */ }
    let timer: number;
    const events = ["pointerdown", "input", "keydown", "visibilitychange", "focusout"];
    function stop() {
      window.clearTimeout(timer);
      events.forEach(event => document.removeEventListener(event, reset, true));
    }
    function reset() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.hidden || document.activeElement?.matches("input,textarea,select,[contenteditable]") ||
            document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return;
        stop();
        try { sessionStorage.setItem(key, "1"); } catch { /* private browsing */ }
        setVisible(true);
      }, 15000);
    }
    events.forEach(event => document.addEventListener(event, reset, true));
    reset();
    return stop;
  }, []);
  useEffect(() => {
    if (!visible) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisible(false);
    };
    const resume = (event: Event) => {
      if (event.target instanceof Element && !event.target.closest("#humanHelp")) setVisible(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", resume);
    document.addEventListener("focusin", resume);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", resume);
      document.removeEventListener("focusin", resume);
    };
  }, [visible]);

  if (!visible) return null;
  return <aside id="humanHelp" aria-labelledby="humanTitle" lang={en ? "en" : "fr"}
    className="fixed right-3 top-3 z-50 max-h-[90dvh] w-[min(340px,calc(100vw-24px))] overflow-auto rounded-3xl border border-[#6095a8] bg-[#092033] p-5 text-white shadow-xl">
    <button type="button" className="absolute right-1 top-1 h-11 w-11 text-2xl"
      aria-label={en ? "Close" : "Fermer"} onClick={() => setVisible(false)}>×</button>
    <h2 id="humanTitle" className="mb-4 mr-8 text-xl font-semibold leading-tight">
      {en ? "Prefer to speak to a person?" : "Vous préférez parler à un humain?"}
    </h2>
    <a className="grid min-h-11 place-items-center rounded-xl bg-[#72f1d5] font-bold text-[#062135]"
      href="tel:4503286776" onClick={() => setVisible(false)}>
      {en ? "Call" : "Appeler le"} 450 328-6776
    </a>
    <button type="button" className="min-h-11 w-full" onClick={() => setVisible(false)}>
      {en ? "Continue with Clara" : "Continuer avec Clara"}
    </button>
  </aside>;
}
