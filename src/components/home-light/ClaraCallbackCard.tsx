import { SuggestedInput } from "@/components/ui/SuggestedInput";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { saveAuthIntent } from "@/services/auth/authIntentService";
import { submitClaraCallback, validCallbackPhone } from "@/services/clara/claraCallback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

interface Props {
  lang: string;
  /** Read at submission time so the saved request carries the conversation as it stands. */
  describe: () => string;
  onSaved: () => void;
}

/** Callback request inside the Clara conversation: prefilled, editable, sent only on the visitor's tap. */
export default function ClaraCallbackCard({ lang, describe, onSaved }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const t = (fr: string, en: string) => (lang === "en" ? en : fr);
  const verified = !!(user?.email_confirmed_at || user?.phone_confirmed_at);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsAuth, setNeedsAuth] = useState(false);
  const locked = useRef(false);

  // Prefill from the visitor's own account only; every value stays editable.
  useEffect(() => {
    if (!user || !verified) return;
    let active = true;
    const fallback = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
    setName((current) => current || fallback);
    setPhone((current) => current || user.phone || "");
    void supabase.from("profiles").select("full_name,phone").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      if (!active || !data) return;
      setName((current) => current || data.full_name || "");
      setPhone((current) => current || data.phone || "");
    });
    return () => { active = false; };
  }, [user, verified]);

  function signIn(create: boolean) {
    const returnPath = location.pathname + location.search;
    saveAuthIntent({ returnPath, action: "clara_callback_request", roleHint: "homeowner" });
    navigate((create ? "/signup" : "/login") + "?returnTo=" + encodeURIComponent(returnPath));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    if (!name.trim()) return setError(t("Indiquez votre nom.", "Enter your name."));
    if (!validCallbackPhone(phone)) return setError(t("Indiquez un numéro de téléphone à 10 chiffres.", "Enter a 10-digit phone number."));
    if (city.trim().length < 2) return setError(t("Indiquez la ville.", "Enter your city."));
    if (!consent) return setError(t("Cochez l’autorisation de rappel.", "Please allow us to call you back."));
    locked.current = true; setBusy(true); setError("");
    const result = await submitClaraCallback({ name, phone, city, description: describe() });
    locked.current = false; setBusy(false);
    if (result === "saved") return onSaved();
    if (result === "auth") return setNeedsAuth(true);
    setError(t("Votre demande n’a pas été envoyée. Vos coordonnées sont conservées : réessayez.", "Your request was not sent. Your details are still here. Please try again."));
  }

  if (!user || !verified || needsAuth) {
    return (
      <section className="home-clara-callback" data-testid="clara-callback" aria-label={t("Demande de rappel", "Callback request")}>
        <p>{t("Connectez-vous pour envoyer votre demande de rappel. Votre conversation est conservée.", "Sign in to send your callback request. Your conversation is kept.")}</p>
        <Button type="button" className="min-h-12 w-full" onClick={() => signIn(false)}>{t("Me connecter", "Sign in")}</Button>
        <Button type="button" variant="outline" className="min-h-12 w-full" onClick={() => signIn(true)}>{t("Créer un compte", "Create an account")}</Button>
      </section>
    );
  }

  return (
    <form className="home-clara-callback" data-testid="clara-callback" onSubmit={submit} noValidate aria-label={t("Demande de rappel", "Callback request")}>
      <div><Label htmlFor="clara-callback-name">{t("Nom", "Name")}</Label>
        <Input id="clara-callback-name" className="h-12 text-base" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div><Label htmlFor="clara-callback-phone">{t("Téléphone", "Phone")}</Label>
        <Input id="clara-callback-phone" className="h-12 text-base" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      <div><Label htmlFor="clara-callback-city">{t("Ville", "City")}</Label>
        <SuggestedInput kind="city" id="clara-callback-city" className="h-12 text-base" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} /></div>
      <div className="home-clara-callback-consent">
        <input id="clara-callback-consent" type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-primary" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <Label htmlFor="clara-callback-consent" className="font-normal leading-snug">
          {t("J’autorise UNPRO à me rappeler à ce numéro au sujet de ce projet.", "I allow UNPRO to call me back at this number about this project.")}
        </Label>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" className="min-h-12 w-full" disabled={busy}>
        {busy ? t("Envoi…", "Sending…") : error ? t("Réessayer", "Try again") : t("Demander un rappel", "Request a callback")}
      </Button>
    </form>
  );
}
