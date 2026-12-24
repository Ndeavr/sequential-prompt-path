import { useEffect, useId, useRef, useState } from "react";
import { Bell, ArrowRight, Home, MessageCircle, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { captureLaunchNotification, launchContactSchema, saveFreeProfilePrefill } from "@/lib/forms/launchNotification";
import { saveAuthIntent } from "@/services/auth/authIntentService";

export type RecoveryKind = "not-found" | "coming-soon" | "maintenance" | "unavailable";

/** Also works outside the router/providers when the public app error boundary fires. */
export default function PublicRecoveryConversion({ kind = "not-found", title, language, source, retry }: {
  kind?: RecoveryKind; title?: string; language?: "fr" | "en"; source?: string; retry?: () => void;
}) {
  const { lang } = useLanguage();
  const en = (language ?? lang) === "en" || window.location.pathname.startsWith("/en/");
  const id = useId();
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [hp, setHp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const inFlight = useRef(false);
  const heading = title || (kind === "not-found" ? en ? "Page not found" : "Page introuvable"
    : kind === "coming-soon" ? en ? "Coming soon on UNPRO" : "Bientôt sur UNPRO"
    : kind === "maintenance" ? en ? "Back soon" : "De retour bientôt"
    : en ? "Temporarily unavailable" : "Temporairement indisponible");

  useEffect(() => {
    const oldTitle = document.title;
    document.title = `${heading} — UNPRO`;
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const oldRobots = robots?.content;
    const added = !robots;
    if (!robots) { robots = document.createElement("meta"); robots.name = "robots"; document.head.appendChild(robots); }
    robots.content = "noindex, follow";
    return () => {
      document.title = oldTitle;
      if (added) robots?.remove(); else if (robots) robots.content = oldRobots || "";
    };
  }, [heading]);

  function contact() {
    const parsed = launchContactSchema.safeParse({ first_name: firstName, email });
    if (!parsed.success) { setError(en ? "Enter your first name and a valid email address." : "Entrez votre prénom et une adresse courriel valide."); return null; }
    return parsed.data;
  }
  async function notify(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    const value = contact();
    if (!value) return;
    if (!consent) { setError(en ? "Please agree to this notification only." : "Acceptez uniquement cette notification pour continuer."); return; }
    inFlight.current = true; setBusy(true); setError("");
    try {
      const saved = await captureLaunchNotification(value, source || window.location.pathname, en ? "en" : "fr", consent, hp);
      setReceipt(saved.reference_code);
    } catch { setError(en ? "Your request could not be confirmed. Please try again; your details are still here." : "Votre demande n’a pas pu être confirmée. Réessayez : vos renseignements restent ici."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  function buildProfile() {
    const value = contact();
    if (!value) return;
    try {
      saveFreeProfilePrefill(value);
      saveAuthIntent({ returnPath: "/role", action: "build_free_profile" });
      window.location.assign("/signup");
    } catch { setError(en ? "Your details could not be carried over. Please try again." : "Vos renseignements n’ont pas pu être transférés. Réessayez."); }
  }

  return <main className="min-h-screen bg-background text-foreground px-5 py-8 sm:py-14">
    <div className="mx-auto max-w-lg">
      <a href="/" className="inline-flex min-h-11 items-center text-2xl font-bold text-primary">UNPRO</a>
      <div className="mt-7 mb-6">
        <p className="mb-3 text-sm font-medium text-muted-foreground">{kind === "not-found" ? "404" : en ? "UNPRO · Stay connected" : "UNPRO · Gardons le contact"}</p>
        <h1 className="text-3xl sm:text-4xl font-semibold leading-tight break-words">{heading}</h1>
        <p className="mt-4 text-base text-muted-foreground">{en ? "Build your free profile today, or receive one email when this page opens." : "Bâtissez votre profil gratuit dès maintenant, ou recevez un courriel à l’ouverture de cette page."}</p>
      </div>
      <form onSubmit={notify} className="space-y-4" noValidate>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label htmlFor={`${id}-name`} className="block mb-2 text-sm font-medium">{en ? "First name" : "Prénom"}</label><Input id={`${id}-name`} autoComplete="given-name" maxLength={80} value={firstName} onChange={e => { setFirstName(e.target.value); setReceipt(""); }} className="h-12 text-base" required /></div>
          <div><label htmlFor={`${id}-email`} className="block mb-2 text-sm font-medium">{en ? "Email" : "Courriel"}</label><Input id={`${id}-email`} type="email" inputMode="email" autoComplete="email" maxLength={254} value={email} onChange={e => { setEmail(e.target.value); setReceipt(""); }} className="h-12 text-base" required /></div>
        </div>
        <div className="hidden" aria-hidden="true"><input tabIndex={-1} autoComplete="off" value={hp} onChange={e => setHp(e.target.value)} aria-label="Website" /></div>
        <div className="flex gap-3 items-start py-2"><Checkbox id={`${id}-consent`} checked={consent} onCheckedChange={v => setConsent(v === true)} className="mt-1" /><label htmlFor={`${id}-consent`} className="text-sm leading-relaxed cursor-pointer">{en ? "I agree to receive only one email when this page opens. No other marketing messages." : "J’accepte de recevoir uniquement un courriel à l’ouverture de cette page. Aucun autre message commercial."}</label></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {receipt && <p role="status" className="text-base text-foreground">{en ? "Your notification request is saved." : "Votre demande de notification est enregistrée."} <span className="block text-sm text-muted-foreground">{en ? "Reference" : "Référence"} : {receipt}</span></p>}
        <Button type="submit" disabled={busy || Boolean(receipt)} className="w-full min-h-12 h-auto py-3 whitespace-normal gap-2"><span className="shrink-0">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Bell className="h-5 w-5" />}</span>{busy ? en ? "Saving…" : "Enregistrement…" : en ? "Notify me at launch" : "M’aviser du lancement"}</Button>
        <Button type="button" variant="outline" onClick={buildProfile} disabled={busy} className="w-full min-h-12 h-auto py-3 whitespace-normal gap-2">{en ? "Build my profile now (free)" : "Bâtir mon profil maintenant (gratuit)"}<ArrowRight className="h-5 w-5 shrink-0" /></Button>
      </form>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="ghost" asChild><a href="/alex"><MessageCircle className="mr-2 h-4 w-4" />{en ? "Talk to Clara" : "Parler à Clara"}</a></Button>
        <Button variant="ghost" asChild><a href="/"><Home className="mr-2 h-4 w-4" />{en ? "Home" : "Accueil"}</a></Button>
        {retry && <Button variant="ghost" onClick={retry}><RotateCcw className="mr-2 h-4 w-4" />{en ? "Try again" : "Réessayer"}</Button>}
      </div>
    </div>
  </main>;
}