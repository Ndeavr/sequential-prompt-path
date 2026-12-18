import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { saveAuthIntent } from "@/services/auth/authIntentService";
import { supabase } from "@/integrations/supabase/client";
import { hasConsent, CONSENT_CHANGED_EVENT } from "@/lib/cookieConsent";
import { isPaintingAdLanding, measurePaintingRequest, syncPaintingPixelConsent } from "@/lib/paintingCampaign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export default function PaintingAppointmentRequest() {
  const { user, isLoading } = useAuth();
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
  useEffect(() => {
    if (user && draft) {
      try { sessionStorage.removeItem(draftKey); } catch { /* optional storage */ }
    }
  }, [user, draft]);
  const [step, setStep] = useState(draft ? 2 : 0);
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [city, setCity] = useState<string>(draft?.city ?? "");
  const [postal, setPostal] = useState(""), [description, setDescription] = useState<string>(draft?.rooms ?? ""), [preferred, setPreferred] = useState("");
  const [permission, setPermission] = useState(false), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"sent"|"pending"|"owner"|null>(null), [error, setError] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const locked = useRef(false);
  useEffect(() => {
    if (!paid) return;
    const sync = () => { try { syncPaintingPixelConsent(hasConsent("marketing")); } catch { /* no booking dependency */ } };
    sync(); window.addEventListener(CONSENT_CHANGED_EVENT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(CONSENT_CHANGED_EVENT, sync); window.removeEventListener("storage", sync); };
  }, [paid]);
  const t = (fr: string, english: string) => en ? english : fr;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (locked.current || !user) return;
    if (!preferred || !Number.isFinite(Date.parse(preferred))) {
      setError(t("Choisissez une date et une heure.", "Choose a date and time."));
      return;
    }
    if (Date.parse(preferred) <= Date.now()) {
      setError(t("Cette heure est déjà passée. Choisissez une date et une heure à venir.", "That time has already passed. Choose a future date and time."));
      return;
    }
    if (Date.parse(preferred) > Date.now() + 90 * 86400000) {
      setError(t("Choisissez une date dans les 90 prochains jours.", "Choose a date within the next 90 days."));
      return;
    }
    if (!/^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTVWXYZ]\d[ABCEGHJ-NPRSTVWXYZ]\d$/i.test(postal.replace(/\s/g, ""))) {
      setError(t("Vérifiez le code postal canadien (ex. H2Y 1H1).", "Check the Canadian postal code (e.g. H2Y 1H1)."));
      return;
    }
    if (!permission) {
      setError(t("Cochez l’autorisation de contact.", "Please allow us to contact you."));
      return;
    }
    locked.current = true; setBusy(true); setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("painting-appointment-request", { body: {
        name, phone, city, address, email: email ?? user.email, other_project: other, postal_code: postal, description, preferred_at: new Date(preferred).toISOString(), contact_permission: permission,
      } });
      if (invokeError || !data?.request_id || data?.status !== "pending") throw new Error("not_saved");
      if (data.route === "unpro") { setResult("owner"); return; }
      if (data.notification === "provider_accepted") {
        if (paid) measurePaintingRequest(data, hasConsent("marketing"));
        setResult("sent");
      } else setResult("pending");
    } catch {
      setError(t("La demande n’a pas pu être enregistrée. Vérifiez les informations et réessayez.", "The request could not be saved. Please check your details and try again."));
    } finally { locked.current = false; setBusy(false); }
  }
  return <main className="min-h-screen bg-background px-4 py-10">
    <section className="mx-auto max-w-lg space-y-5">
      <div className="flex justify-between items-center"><span className="font-semibold">UNPRO · Clara</span><Button type="button" variant="outline" size="sm" onClick={() => setEn(!en)}>{en ? "FR" : "EN"}</Button></div>
      <h1 className="text-2xl font-bold">{t("Peinture intérieure", "Interior painting")}</h1>
      {!result && step === 2 && <p>{t("Si La Boîte à Outils ne peut pas prendre votre projet, UNPRO fera le suivi.", "If La Boîte à Outils cannot take your project, UNPRO will follow up.")}</p>}
      {result ? <div className="rounded-xl border p-5 space-y-2" role="status">
        <h2 className="font-semibold">{result === "owner" ? t("Demande reçue par UNPRO", "UNPRO received your request") : result === "sent" ? t("Demande transmise", "Request sent") : t("Demande enregistrée", "Request saved")}</h2>
        <p>{t("Le rendez-vous n’est pas encore confirmé. Nous vous contacterons pour la suite.", "The appointment is not yet confirmed. We will contact you with the next steps.")}</p>
      </div> : step < 2 ?
        <form key={step} className="space-y-4" onSubmit={event => {
          event.preventDefault();
          const field = event.currentTarget.querySelector<HTMLInputElement | HTMLTextAreaElement>("input,textarea");
          if (!(step === 0 ? city : description).trim()) {
            field?.focus();
            return;
          }
          setCity(city.trim());
          setStep(step + 1);
        }}>
          {step === 0 ? <>
            <Label htmlFor="paint-city">{t("Bonjour, c’est Clara! Dans quelle ville se trouve votre projet de peinture intérieure?", "Hi, I’m Clara! What city is your interior painting project in?")}</Label>
            <div className="flex flex-wrap gap-2">
              {["Montréal", "Laval", "Longueuil"].map(place => (
                <Button key={place} type="button" variant="outline" className="min-h-11 rounded-full px-4"
                  onClick={() => { setCity(place); setStep(1); }}>{place}</Button>
              ))}
            </div>
            <Input id="paint-city" autoComplete="address-level2" enterKeyHint="next"
              placeholder={t("Ou écrivez votre ville", "Or type your city")}
              onInvalid={e => e.currentTarget.setCustomValidity(t("Choisissez ou écrivez une ville.", "Choose or enter a city."))}
              onInput={e => e.currentTarget.setCustomValidity("")} pattern=".*\S.*" required maxLength={100} value={city} onChange={e => setCity(e.target.value)} />
          </> : <>
            <p>{city}</p>
            <Label htmlFor="paint-rooms">{t("Quelles pièces souhaitez-vous faire peindre?", "Which rooms would you like painted?")}</Label>
            <Textarea id="paint-rooms" required maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} />
            <Button type="button" variant="outline" onClick={() => setStep(0)}>{t("Retour", "Back")}</Button>
          </>}
          <Button type="submit" className="w-full min-h-11 rounded-full" disabled={step === 1 && !description.trim()}>{t("Continuer", "Continue")}</Button>
        </form> : isLoading ? <p>{t("Chargement…","Loading…")}</p> : !user ?
        <><p>{city} · {description}</p><Button type="button" variant="outline" onClick={() => setStep(1)}>{t("Modifier", "Edit")}</Button><Button className="w-full" onClick={() => { try { sessionStorage.setItem(draftKey, JSON.stringify({city, rooms: description, until: Date.now() + 1800000})); } catch { /* editable after login */ } const query = new URLSearchParams(params); query.set("lang", en ? "en" : "fr"); const returnPath = location.pathname + "?" + query.toString(); saveAuthIntent({ returnPath, action: "painting_appointment_request", roleHint: "homeowner" }); navigate("/login?returnTo=" + encodeURIComponent(returnPath)); }}>{t("Se connecter pour envoyer ma demande", "Sign in to send my request")}</Button></> :
        <form className="space-y-4 rounded-xl border p-5" onSubmit={submit}>
          <div><Label htmlFor="p-name">{t("Nom", "Name")}</Label><Input id="p-name" value={name} onChange={e=>setName(e.target.value)} required maxLength={120}/></div>
          <div><Label htmlFor="p-phone">{t("Téléphone de rappel", "Callback phone")}</Label><Input id="p-phone" type="tel" value={phone} onChange={e=>setPhone(e.target.value)} required maxLength={40}/></div>
          <div><Label htmlFor="p-email">{t("Courriel", "Email")}</Label><Input id="p-email" type="email" required maxLength={254} value={email ?? user?.email ?? ""} onChange={e=>setEmail(e.target.value)} /></div>
          <div><Label htmlFor="p-address">{t("Adresse des travaux (facultatif)", "Project address (optional)")}</Label><Input id="p-address" maxLength={200} value={address} onChange={e=>setAddress(e.target.value)} /></div>
          <label className="flex gap-2"><input type="checkbox" checked={other} onChange={e=>setOther(e.target.checked)} />{t("Mon projet dépasse la peinture intérieure ou je souhaite un suivi direct par UNPRO.", "My project goes beyond interior painting or I want UNPRO to follow up directly.")}</label>
          <div><Label htmlFor="p-city">{t("Ville", "City")}</Label><Input id="p-city" value={city} onChange={e=>setCity(e.target.value)} required maxLength={100}/></div>
          <div><Label htmlFor="p-postal">{t("Code postal", "Postal code")}</Label><Input id="p-postal" value={postal} onChange={e=>{ setPostal(e.target.value); setError(""); }} required maxLength={12}/></div>
          <div><Label htmlFor="p-project">{t("Pièces à peindre et détails du projet", "Rooms to paint and project details")}</Label><Textarea id="p-project" value={description} onChange={e=>setDescription(e.target.value)} required maxLength={1000}/></div>
          <div><Label htmlFor="p-time">{t("Date et heure souhaitées (à confirmer)", "Preferred date and time (not confirmed)")}</Label><Input id="p-time" type="datetime-local" value={preferred} onChange={e=>{ setPreferred(e.target.value); setError(""); }} required/></div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} required className="mt-1"/>{t("J’autorise UNPRO à conserver mes coordonnées et à me contacter pour ce projet. Si ma demande convient à La Boîte à Outils et que je n’ai pas choisi le suivi direct, UNPRO peut lui transmettre ma demande et mon numéro.", "I authorize UNPRO to save my contact details and contact me about this project. If eligible and I have not selected direct follow-up, UNPRO may share my request and phone number with La Boîte à Outils.")}</label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy || !permission} className="w-full">{busy ? t("Transmission…","Sending…") : t("Envoyer ma demande","Send my request")}</Button>
        </form>}
    </section>
  </main>;
}
