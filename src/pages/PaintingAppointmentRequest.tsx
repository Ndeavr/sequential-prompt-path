import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { saveAuthIntent } from "@/services/auth/authIntentService";
import { supabase } from "@/integrations/supabase/client";
import { hasConsent, CONSENT_CHANGED_EVENT } from "@/lib/cookieConsent";
import { isPaintingPostalCode, measurePaintingRequest, syncPaintingPixelConsent } from "@/lib/paintingCampaign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export default function PaintingAppointmentRequest() {
  const { user, isLoading } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  const [params] = useSearchParams();
  const [en, setEn] = useState(params.get("lang") === "en" || (params.get("lang") !== "fr" && navigator.language.startsWith("en")));
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [city, setCity] = useState("");
  const [postal, setPostal] = useState(""), [description, setDescription] = useState(""), [preferred, setPreferred] = useState("");
  const [permission, setPermission] = useState(false), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"sent"|"pending"|null>(null), [error, setError] = useState("");
  const locked = useRef(false);
  useEffect(() => {
    const sync = () => { try { syncPaintingPixelConsent(hasConsent("marketing")); } catch { /* no booking dependency */ } };
    sync(); window.addEventListener(CONSENT_CHANGED_EVENT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(CONSENT_CHANGED_EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const t = (fr: string, english: string) => en ? english : fr;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (locked.current || !user) return;
    if (!isPaintingPostalCode(postal) || !permission || !preferred || !Number.isFinite(Date.parse(preferred)) || Date.parse(preferred) <= Date.now()) {
      setError(t("Vérifiez votre code postal, la date souhaitée et votre autorisation.", "Check your postal code, preferred time and permission."));
      return;
    }
    locked.current = true; setBusy(true); setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("painting-appointment-request", { body: {
        name, phone, city, postal_code: postal, description, preferred_at: new Date(preferred).toISOString(), contact_permission: permission,
      } });
      if (invokeError || !data?.request_id || data?.status !== "pending") throw new Error("not_saved");
      if (data.notification === "provider_accepted") {
        measurePaintingRequest(data, hasConsent("marketing")); setResult("sent");
      } else setResult("pending");
    } catch {
      setError(t("La demande n’a pas pu être enregistrée. Vérifiez les informations et réessayez.", "The request could not be saved. Please check your details and try again."));
    } finally { locked.current = false; setBusy(false); }
  }
  return <main className="min-h-screen bg-background px-4 py-10">
    <section className="mx-auto max-w-lg space-y-5">
      <div className="flex justify-between items-center"><span className="font-semibold">UNPRO · Clara</span><Button type="button" variant="outline" size="sm" onClick={() => setEn(!en)}>{en ? "FR" : "EN"}</Button></div>
      <h1 className="text-2xl font-bold">{t("Peinture intérieure", "Interior painting")}</h1>
      <p className="text-muted-foreground">{t("Demandez un rendez-vous à La Boîte à Outils. L’équipe vous rappellera pour confirmer la date.", "Request an appointment with La Boîte à Outils. The team will call you to confirm the date.")}</p>
      {result ? <div className="rounded-xl border p-5 space-y-2" role="status">
        <h2 className="font-semibold">{result === "sent" ? t("Demande transmise", "Request sent") : t("Demande enregistrée", "Request saved")}</h2>
        <p>{t("Le rendez-vous n’est pas encore confirmé. Nous vous contacterons pour la suite.", "The appointment is not yet confirmed. We will contact you with the next steps.")}</p>
      </div> : isLoading ? <p>{t("Chargement…","Loading…")}</p> : !user ?
        <Button className="w-full" onClick={() => { saveAuthIntent({ returnPath: location.pathname + location.search, action: "painting_appointment_request", roleHint: "homeowner" }); navigate("/login?returnTo=" + encodeURIComponent(location.pathname + location.search)); }}>{t("Se connecter pour envoyer ma demande", "Sign in to send my request")}</Button> :
        <form className="space-y-4 rounded-xl border p-5" onSubmit={submit}>
          <div><Label htmlFor="p-name">{t("Nom", "Name")}</Label><Input id="p-name" value={name} onChange={e=>setName(e.target.value)} required maxLength={120}/></div>
          <div><Label htmlFor="p-phone">{t("Téléphone de rappel", "Callback phone")}</Label><Input id="p-phone" type="tel" value={phone} onChange={e=>setPhone(e.target.value)} required maxLength={40}/></div>
          <div><Label htmlFor="p-city">{t("Ville", "City")}</Label><Input id="p-city" value={city} onChange={e=>setCity(e.target.value)} required maxLength={100}/></div>
          <div><Label htmlFor="p-postal">{t("Code postal", "Postal code")}</Label><Input id="p-postal" value={postal} onChange={e=>setPostal(e.target.value)} required maxLength={12}/></div>
          <div><Label htmlFor="p-project">{t("Pièces à peindre et détails du projet", "Rooms to paint and project details")}</Label><Textarea id="p-project" value={description} onChange={e=>setDescription(e.target.value)} required maxLength={1000}/></div>
          <div><Label htmlFor="p-time">{t("Date et heure souhaitées (à confirmer)", "Preferred date and time (not confirmed)")}</Label><Input id="p-time" type="datetime-local" value={preferred} onChange={e=>setPreferred(e.target.value)} required/></div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} required className="mt-1"/>{t("J’autorise UNPRO à transmettre ma demande et mon numéro de rappel à l’équipe chargée du rendez-vous.", "I authorize UNPRO to share my request and callback number with the team arranging the appointment.")}</label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy || !permission} className="w-full">{busy ? t("Transmission…","Sending…") : t("Envoyer ma demande","Send my request")}</Button>
        </form>}
    </section>
  </main>;
}
