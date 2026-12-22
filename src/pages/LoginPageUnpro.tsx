import { mobileLogin } from "@/components/auth/deviceDelivery";
import { supabase } from "@/integrations/supabase/client";
/**
 * UNPRO — Login Page (Unified)
 * SMS Code (primary) · Magic Link (secondary)
 * Post-login routing centralized via useAuthReturn (AuthReturnManager).
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuthReturn } from "@/hooks/useAuthReturn";
import AuthCardUnpro from "@/components/auth/AuthCardUnpro";
import PhoneOtpForm from "@/components/auth/PhoneOtpForm";
import LoginMagicLinkForm from "@/components/auth/LoginMagicLinkForm";
import { trackAuthEvent } from "@/services/auth/trackAuthEvent";
import { readRoleIntent } from "@/services/auth/roleIntent";
import { Smartphone, Mail, Lock, CheckCircle2, ArrowRight, AlertTriangle } from "lucide-react";
import { readFreeProfilePrefill } from "@/lib/forms/launchNotification";

const incoming = (typeof window === "undefined" ? {} : window) as Window & { __unproSms?: string };
let pendingSms = incoming.__unproSms;
delete incoming.__unproSms;

export default function LoginPageUnpro() {
  const [link, setLink] = useState(pendingSms);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const mobile = mobileLogin();
  const existingOnly = new URLSearchParams(window.location.search).get("existing") === "1";
  const [mode, setMode] = useState<"main" | "phone" | "email">(() => existingOnly || readFreeProfilePrefill() ? "email" : "main");
  const { destination, goNow, showFallback, redirected } = useAuthReturn({ auto: !link, delayMs: 350 });
  const [searchParams] = useSearchParams();
  const authError = searchParams.get("auth_error");
  const authErrorDescription = searchParams.get("auth_error_description");

  // A contractor arriving from an activation / onboarding link must never read
  // homeowner copy on the sign-in screen.
  const intent = useMemo(() => readRoleIntent(), []);
  const isContractor = intent?.role === "contractor";
  const business = isContractor ? (intent?.businessName ?? "").trim() : "";
  const title = "Bienvenue chez UNPRO";
  const subtitle = existingOnly ? "Retrouvez votre compte existant." : isContractor
    ? (business ? `Accédez à votre espace professionnel — ${business}` : "Accédez à votre espace professionnel")
    : "Créez votre compte ou connectez-vous.";
  const note = mode === "main" ? "Sans mot de passe." : undefined;

  if (link) return (
    <AuthCardUnpro title="Connexion par texto" subtitle="Confirmez seulement si vous avez demandé ce lien.">
      <button type="button" className="w-full h-12 rounded-xl bg-primary text-primary-foreground" disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { data, error } = await supabase.functions.invoke("verify-otp", { body: { link } });
            if (error || !data?.session?.access_token || !data.session.refresh_token) throw Error();
            const result = await supabase.auth.setSession(data.session);
            if (result.error || !result.data.session) throw Error();
            sessionStorage.removeItem("unpro_phone_otp_state");
          } catch { setFailed(true); }
          finally { pendingSms = undefined; setLink(undefined); setBusy(false); }
        }}>{busy ? "Connexion…" : "Se connecter"}</button>
      <button type="button" disabled={busy} onClick={() => { pendingSms = undefined; setLink(undefined); }} className="w-full py-3">Annuler</button>
    </AuthCardUnpro>
  );

  return (
    <AuthCardUnpro title={title} subtitle={subtitle} note={note}>
      {failed && <p role="alert">Lien inutilisable ou expiré. Demandez un nouveau lien par SMS.</p>}
      {authError && !redirected && (
        <div
          role="alert"
          className="mb-4 flex gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold">La connexion n'a pas abouti.</p>
            <p className="mt-1 text-muted-foreground">
              {authError === "otp_expired" ? "Ce lien a expiré ou a déjà été utilisé. Demandez une nouvelle connexion ci-dessous." : authErrorDescription || "Le fournisseur d'identité a refusé la demande."}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">Réf. : {authError}</p>
          </div>
        </div>
      )}

      {redirected && (
        <div className="flex flex-col items-center justify-center py-6 gap-3">
          <CheckCircle2 className="h-10 w-10 text-green-400" />
          <p className="text-sm text-muted-foreground">Redirection en cours…</p>
        </div>
      )}

      {!redirected && showFallback && (
        <div className="space-y-3 py-2">
          <div className="flex items-center justify-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-400" />
            <p className="text-sm font-medium text-foreground">Connexion réussie</p>
          </div>
          <button
            type="button"
            onClick={goNow}
            className="w-full h-12 flex items-center justify-center gap-2 rounded-xl text-sm font-semibold bg-primary text-primary-foreground active:scale-[0.98] transition-transform"
          >
            Continuer <ArrowRight className="h-4 w-4" />
          </button>
          <p className="text-[11px] text-center text-muted-foreground">Destination : {destination}</p>
        </div>
      )}

      {!redirected && !showFallback && mode === "main" && (
        <div className="space-y-3">

          <button
            type="button"
            onClick={() => {
              trackAuthEvent("auth_method_selected", { method: "sms" });
              setMode("phone");
            }}
            className="w-full h-12 flex items-center justify-center gap-3 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:brightness-110 transition-all active:scale-[0.98]"
          >
            <Smartphone className="h-4 w-4" />
            {mobile ? "Recevoir un lien par SMS" : "Recevoir un code par SMS"}
          </button>

          <button
            type="button"
            onClick={() => {
              trackAuthEvent("magic_link_selected");
              setMode("email");
            }}
            className="w-full h-12 flex items-center justify-center gap-3 rounded-xl border border-input bg-secondary text-sm font-semibold text-foreground hover:bg-accent transition-colors"
          >
            <Mail className="h-4 w-4" />
            Continuer par courriel
          </button>
        </div>
      )}

      {!redirected && !showFallback && mode === "phone" && (
        <div className="space-y-2">
          <PhoneOtpForm onSuccess={goNow} />
          <button type="button" onClick={() => setMode("email")}
            className="w-full min-h-12 rounded-xl border border-sky-400/60 bg-sky-400/10 px-3 py-2 text-sm font-semibold text-foreground hover:bg-sky-400/20">
            Texto non reçu? Continuer par courriel
          </button>
          <button type="button" onClick={() => existingOnly ? window.location.replace("/login") : setMode("main")} className="w-full min-h-11 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground">
            ← Retour aux choix de connexion
          </button>
        </div>
      )}

      {!redirected && !showFallback && mode === "email" && (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Connexion par courriel</h2>
          <p className="pb-1 text-sm text-muted-foreground">{existingOnly ? "Entrez le courriel de votre compte. Aucun nouveau compte ne sera créé." : !mobile ? "Entrez ici le code que vous recevrez par courriel." : "Nous vous enverrons un lien pour créer votre compte ou vous connecter."}</p>
          <LoginMagicLinkForm existingOnly={existingOnly} label="Courriel" placeholder="exemple@courriel.com" ctaLabel="Recevoir mon lien" />
          <button type="button" onClick={() => existingOnly ? window.location.replace("/login") : setMode("main")} className="w-full min-h-11 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground">
            ← Retour aux choix de connexion
          </button>
        </div>
      )}

      <div className="flex items-center justify-center gap-1.5 pt-4">
        <Lock className="h-3 w-3 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">
          Connexion sécurisée, sans mot de passe.
        </span>
      </div>
    </AuthCardUnpro>
  );
}
