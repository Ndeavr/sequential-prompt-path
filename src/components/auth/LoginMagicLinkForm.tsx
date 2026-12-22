import { projectMarker } from "@/services/auth/projectResume";
import { mobileLogin } from "./deviceDelivery";
/**
 * UNPRO — Magic Link Email Form (premium dark, mobile-first)
 *
 * Fixes:
 *  - Visible white text + light placeholder on dark surfaces
 *  - Trim + lowercase + validate before submit
 *  - Active CTA only when email is valid
 *  - 3s soft timeout — UI never sticks in "Envoi…" forever
 *  - inputMode/email + autocomplete + autocapitalize off + spellcheck off
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Mail, CheckCircle, Loader2 } from "lucide-react";
import { authDebug } from "@/services/auth/authDebugBus";
import { readRoleIntent } from "@/services/auth/roleIntent";
import { issueRoleIntentToken, withIntentToken, stashDesktopIntent } from "@/services/auth/crossDeviceRoleIntent";
import { clearFreeProfilePrefill, readFreeProfilePrefill } from "@/lib/forms/launchNotification";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface Props {
  existingOnly?: boolean;
  ctaLabel?: string;
  successMessage?: string;
  label?: string;
  placeholder?: string;
}

export default function LoginMagicLinkForm({
  existingOnly = false,
  ctaLabel = "Recevoir un lien de connexion",
  successMessage = "Lien envoyé ! Vérifiez votre courriel.",
  label,
  placeholder = "votre@courriel.com",
}: Props) {
  const [email, setEmail] = useState(() => existingOnly ? "" : readFreeProfilePrefill()?.email || "");
  const [loading, setLoading] = useState(false);
  const mobile = mobileLogin();
  const [pin, setPin] = useState("");
  const [sent, setSent] = useState(false);
  const [touched, setTouched] = useState(false);

  const cleaned = email.trim().toLowerCase();
  const isValid = EMAIL_RE.test(cleaned);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) {
      setTouched(true);
      toast.error("Adresse courriel invalide");
      return;
    }
    setLoading(true);
    authDebug.set({
      auth_step: "magic_link_submitting",
      auth_method: "magic_link",
      last_error: null,
      last_error_step: null,
    });
    // Hard 8s safety — never leave the user staring at a spinner
    const safety = window.setTimeout(() => {
      setLoading(false);
      toast.error("Envoi trop long. Réessayez.");
    }, 8000);

    try {
      // Cross-device: carry the public role choice in an opaque server-side
      // token so the magic link works in another browser/device.
      const resume = projectMarker();
      const callback = new URL("/auth/callback", window.location.origin);
      if (!mobile) callback.searchParams.set("delivery", "code");
      if (resume) callback.searchParams.set("resume", resume);
      const intentResult = existingOnly || resume ? { status: "none" as const } : await issueRoleIntentToken(cleaned, readRoleIntent());
      if (intentResult.status === "failed") {
        // Fail closed: never send a link that would silently lose the role.
        window.clearTimeout(safety);
        authDebug.set({ auth_step: "error", last_error: intentResult.reason, last_error_step: "applying_prelogin_role" });
        setLoading(false);
        toast.error("Impossible de préparer votre lien de connexion. Réessayez dans un instant.");
        return;
      }
      const intentToken = intentResult.status === "ok" ? intentResult.token : null;
      const prefill = existingOnly ? null : readFreeProfilePrefill();
      const { error } = await supabase.auth.signInWithOtp({
        email: cleaned,
        options: {
          shouldCreateUser: !existingOnly,
          emailRedirectTo: withIntentToken(callback.href, intentToken),
          ...(prefill?.email === cleaned ? { data: { first_name: prefill.first_name } } : {}),
        },
      });
      window.clearTimeout(safety);
      if (error && !(existingOnly && error.code === "signup_disabled")) throw error;
      if (!mobile) stashDesktopIntent(intentToken);
      clearFreeProfilePrefill();
      authDebug.set({ auth_step: "magic_link_sent" });
      setSent(true);
      toast.success(!mobile ? "Vérifiez votre courriel." : existingOnly ? "Si ce compte existe, un lien vous sera envoyé." : successMessage);
    } catch (err: any) {
      window.clearTimeout(safety);
      authDebug.error(err, "magic_link_submitting");
      toast.error(err?.message || "Erreur lors de l'envoi");
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 py-4">
        <CheckCircle className="h-10 w-10" style={{ color: "hsl(142 70% 55%)" }} />
        <p className="text-sm text-center" style={{ color: "hsl(220 20% 90%)" }}>
          {existingOnly ? "Si votre compte existe, vérifiez la boîte de" : mobile ? "Lien demandé pour" : "Code demandé pour"} <strong style={{ color: "white" }}>{cleaned}</strong>
        </p>
        <p className="text-xs text-center" style={{ color: "hsl(220 14% 60%)" }}>
          {mobile ? "Ouvrez le lien le plus récent sur ce téléphone." : "Saisissez ici le code reçu par courriel."}
        </p>
        {!mobile && <form className="w-full space-y-3" onSubmit={async event => {
          event.preventDefault();
          if (loading || !/^\d{6,10}$/.test(pin)) return;
          setLoading(true);
          try {
            const { data, error } = await supabase.auth.verifyOtp({ email: cleaned, token: pin, type: "email" });
            if (error || !data.session) throw Error();
            setPin("");
          } catch { toast.error("Code invalide ou expiré. Vérifiez le dernier courriel reçu."); }
          finally { setLoading(false); }
        }}>
          <label htmlFor="email-code">Code reçu par courriel</label>
          <input id="email-code" autoFocus inputMode="numeric" autoComplete="one-time-code" value={pin}
            className="w-full rounded-xl p-3 text-center text-slate-950 bg-white tracking-widest"
            onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0,10))} />
          <Button className="w-full" disabled={loading || pin.length < 6} type="submit">Se connecter</Button>
        </form>}
        <button
          type="button"
          onClick={() => { setPin(""); setSent(false); setEmail(""); setTouched(false); }}
          className="text-xs underline underline-offset-2"
          style={{ color: "hsl(222 100% 75%)" }}
        >
          Utiliser un autre courriel
        </button>
      </div>
    );
  }

  const showError = touched && email.length > 0 && !isValid;

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div>
        {label && (
          <label htmlFor="magic-link-email" className="mb-1.5 block text-sm font-medium" style={{ color: "hsl(220 30% 92%)" }}>
            {label}
          </label>
        )}
        <input
          id="magic-link-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          placeholder={placeholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched(true)}
          required
          aria-invalid={showError || undefined}
          aria-describedby={showError ? "magic-link-error" : undefined}
          className="w-full h-12 px-4 rounded-xl text-[16px] outline-none transition-colors"
          style={{
            background: "hsl(228 20% 14% / 0.85)",
            border: showError
              ? "1px solid hsl(0 75% 60% / 0.7)"
              : "1px solid hsl(220 30% 34%)",
            color: "white",
            // @ts-ignore — vendor placeholder color
            ["--tw-placeholder-opacity" as any]: 1,
            caretColor: "hsl(222 100% 75%)",
          }}
        />
        {showError && (
          <p id="magic-link-error" className="mt-1.5 text-xs" style={{ color: "hsl(0 75% 70%)" }}>
            Entrez une adresse courriel valide
          </p>
        )}
      </div>
      <Button
        type="submit"
        disabled={loading || !isValid}
        className="w-full h-12 rounded-xl gap-2 text-sm font-semibold"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Envoi…
          </>
        ) : (
          <>
            <Mail className="h-4 w-4" />
            {mobile ? ctaLabel : "Recevoir mon code"}
          </>
        )}
      </Button>
      <style>{`
        input[type="email"]::placeholder { color: hsl(220 18% 68%); opacity: 1; }
      `}</style>
    </form>
  );
}
