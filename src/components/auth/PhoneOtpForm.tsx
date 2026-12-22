import { projectMarker } from "@/services/auth/projectResume";
import { mobileLogin } from "./deviceDelivery";
/**
 * UNPRO — Phone OTP Authentication (Twilio Messaging)
 * Premium mobile-first UI · Canada formatting · 30s resend · 5 max sends
 */

import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useOtpAutoSubmit } from "@/hooks/useOtpAutoSubmit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Phone, ArrowLeft, RefreshCw, ShieldCheck, Loader2, CheckCircle2 } from "lucide-react";
import { trackAuthEvent } from "@/services/auth/trackAuthEvent";
import { authDebug } from "@/services/auth/authDebugBus";
import { motion, AnimatePresence } from "framer-motion";
import { logFunnelEvent } from "@/lib/analytics/logFunnelEvent";

interface PhoneOtpFormProps {
  onSuccess?: () => void;
  loading?: boolean;
  className?: string;
  /**
   * Attribution du parcours en cours (prospect, jeton, aperçu).
   * Sans elle, une vérification entrepreneur est indiscernable d'une
   * vérification propriétaire dans le suivi du tunnel.
   */
  attribution?: { prospect_id?: string | null; token?: string | null; is_test?: boolean };
}

const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;
const OTP_STATE_KEY = "unpro_phone_otp_state";

function nationalDigits(value: string): string {
  return value.replace(/\D/g, "").replace(/^1/, "").slice(0, 10);
}

function formatPhoneDisplay(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
}

function toE164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("1") && digits.length === 11) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  return `+${digits}`;
}

export default function PhoneOtpForm({ onSuccess, loading: externalLoading, className = "", attribution }: PhoneOtpFormProps) {
  const attr = attribution ?? {};
  const mobile = mobileLogin();
  const [linkReady, setLinkReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (!mobile) return;
    let active = true;
    const timer = window.setTimeout(() => { if (active) setLinkReady(false); }, 8000);
    void supabase.functions.invoke("send-otp", { body: { action: "delivery_capabilities" } })
      .then(({ data, error }) => { if (active) setLinkReady(!error && data?.smsLink === true); })
      .catch(() => { if (active) setLinkReady(false); })
      .finally(() => window.clearTimeout(timer));
    return () => { active = false; window.clearTimeout(timer); };
  }, [mobile]);
  const [step, setStep] = useState<"phone" | "code" | "link">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(OTP_STATE_KEY) || "null") as
        | { phone?: string; attempts?: number; cooldownUntil?: number; linkSent?: boolean; codeSent?: boolean }
        | null;
      if (!saved) return;
      if ((saved.cooldownUntil ?? 0) + 570000 <= Date.now()) {
        sessionStorage.removeItem(OTP_STATE_KEY);
        return;
      }
      if (saved.phone) setPhone(nationalDigits(saved.phone));
      setAttempts(saved.attempts ?? 0);
      setCooldown(Math.max(0, Math.ceil(((saved.cooldownUntil ?? 0) - Date.now()) / 1000)));
      if (mobile && saved.linkSent && (saved.cooldownUntil ?? 0) + 270000 > Date.now()) setStep("link");
      if (!mobile && saved.codeSent && saved.phone && (saved.cooldownUntil ?? 0) + 270000 > Date.now()) setStep("code");
    } catch { /* recover with a fresh OTP form */ }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const callOtp = async (fnName: "send-otp" | "verify-otp", body: Record<string, string>): Promise<{
    ok?: boolean;
    delivery?: string;
    error?: string;
    fallback?: boolean;
    isNewUser?: boolean;
    code?: string;
    session?: { access_token: string; refresh_token: string };
  }> => {
    const { data, error } = await supabase.functions.invoke(fnName, { body });
    if (error) {
      console.error(`[PhoneOtp] ${fnName} invoke error`, error);
      return { error: error.message || "network_error" };
    }
    return (data ?? {}) as {
      error?: string;
      fallback?: boolean;
      isNewUser?: boolean;
      code?: string;
      session?: { access_token: string; refresh_token: string };
    };
  };

  const handleSendOtp = async () => {
    if (sending || cooldown > 0 || (mobile && !linkReady)) return;
    const e164 = toE164(phone);
    if (e164.length < 12) {
      toast.error("Numéro de téléphone invalide");
      return;
    }
    if (attempts >= MAX_ATTEMPTS) {
      toast.error("Nombre maximum de tentatives atteint. Réessayez plus tard.");
      return;
    }

    setSending(true);
    authDebug.set({
      auth_step: "sms_sending",
      auth_method: "sms",
      provider: "phone",
      last_error: null,
      last_error_step: null,
    });
    void logFunnelEvent({ event_type: "auth_started", step: "phone_otp", metadata: { method: "phone_otp" } });
    // Hard 8s safety so the button never looks frozen (Twilio Verify can take 4-5s)
    const safety = window.setTimeout(() => {
      setSending(false);
      toast.error("Envoi trop long. Réessayez.");
    }, 8000);

    try {
      const data = await callOtp("send-otp", { phone: e164, delivery: mobile ? "link" : "code", resume: projectMarker() });
      window.clearTimeout(safety);
      if (data.fallback || data.error || data.ok !== true || (mobile && data.delivery !== "link")) {
        authDebug.error(data.code ?? "sms_unconfirmed", "sms_sending");
        toast.error(data.code === "rate_limit"
          ? "Trop de demandes. Réessayez plus tard ou continuez par courriel."
          : "Envoi du texto non confirmé. Réessayez ou continuez par courriel.", { duration: 6500 });
        return;
      } else {
        trackAuthEvent("sms_sent");
        void logFunnelEvent({ event_type: "otp_sent", step: "phone_otp" });
        authDebug.set({ auth_step: "sms_sent" });
        setCode(Array(6).fill(""));
        setStep(mobile ? "link" : "code");
        setCooldown(COOLDOWN_SECONDS);
        setAttempts((a) => {
          const next = a + 1;
          try { sessionStorage.setItem(OTP_STATE_KEY, JSON.stringify({ phone: e164, attempts: next, cooldownUntil: Date.now() + COOLDOWN_SECONDS * 1000, codeSent: !mobile, linkSent: mobile })); } catch { /* noop */ }
          return next;
        });
        setTimeout(() => codeRefs.current[0]?.focus(), 100);
      }
    } catch (e) {
      window.clearTimeout(safety);
      authDebug.error(e, "sms_sending");
      toast.error("Erreur réseau. Réessayez.");
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    const otp = code.join("");
    if (otp.length !== 6) {
      toast.error("Entrez le code à 6 chiffres");
      return;
    }
    if (verifying) return; // anti double-soumission

    setVerifying(true);

    authDebug.set({ auth_step: "otp_verifying" });
    try {
      const data = await callOtp("verify-otp", {
        phone: toE164(phone),
        code: otp,
      });

      if (data.error) {
        const map: Record<string, string> = {
          invalid_code: "Code invalide.",
          expired_or_invalid: "Code expiré. Demandez un nouveau code.",
          too_many_attempts: "Trop de tentatives. Réessayez plus tard.",
          invalid_input: "Code à 6 chiffres requis.",
        };
        const msg = map[data.error] || "Erreur. Réessayez.";
        authDebug.error(data.error, "otp_verifying");
        toast.error(msg);
        if (data.error === "expired_or_invalid") handleExpiredRecovery();
        setCode(["", "", "", "", "", ""]);
        codeRefs.current[0]?.focus();
        return;
      }

      // Set the session from the returned tokens
      if (data.session) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }

      trackAuthEvent("sms_success");
      void logFunnelEvent({ event_type: "otp_verified", step: "phone_otp", ...attr });
      if (data.isNewUser) {
        void logFunnelEvent({
          event_type: "account_created",
          step: "phone_otp",
          metadata: { method: "phone_otp" },
          ...attr,
        });
      }
      void logFunnelEvent({ event_type: "auth_completed", step: "phone_otp", metadata: { method: "phone_otp" }, ...attr });
      authDebug.set({ auth_step: "otp_verified" });
      setVerified(true);
      try { sessionStorage.removeItem(OTP_STATE_KEY); } catch { /* noop */ }

      // Brief success animation then callback (≤500ms per AuthReturnManager spec)
      setTimeout(() => onSuccess?.(), 400);
    } catch (e) {
      authDebug.error(e, "otp_verifying");
      toast.error("Erreur réseau. Réessayez.");
    } finally {
      setVerifying(false);
    }
  };

  const handleCodeChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newCode = [...code];
    newCode[index] = value.slice(-1);
    setCode(newCode);
    if (value && index < 5) codeRefs.current[index + 1]?.focus();
    // Auto-remplissage OUI, auto-validation OUI (via useOtpAutoSubmit).
  };

  const handleCodeKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !code[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  };

  const handleCodePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length === 6) {
      e.preventDefault();
      setCode(pasted.split(""));
      codeRefs.current[5]?.focus();
      // Auto-validation prise en charge par useOtpAutoSubmit.
    }
  };

  const otpAuto = useOtpAutoSubmit({
    code: code.join(""),
    enabled: step === "code" && !verifying && !sending && !verified,
    onSubmit: () => handleVerifyOtp(),
  });


  const handleResend = async () => {
    if (cooldown > 0) return;
    await handleSendOtp();
  };

  const handleExpiredRecovery = () => {
    setCode(["", "", "", "", "", ""]);
    setCooldown(0);
    toast.info("Demandez un nouveau code; votre activation est conservée.");
  };

  if (mobile && linkReady !== true) {
    return <p className="py-3 text-sm text-center" role="status">
      {linkReady === null ? "Vérification du service SMS…" : "Le lien par SMS est temporairement indisponible. Continuez par courriel."}
    </p>;
  }
  const isDisabled = externalLoading || sending || verifying;


  return (
    <div className={className}>
      <AnimatePresence mode="wait">
        {step === "link" ? (
          <div key="link" className="space-y-3 text-center">
            <p role="status">Ouvrez le lien reçu par texto et confirmez la connexion dans les 5 minutes.</p>
            <Button type="button" disabled={cooldown > 0 || isDisabled || attempts >= MAX_ATTEMPTS} onClick={handleSendOtp}>
              {cooldown > 0 ? `Renvoyer (${cooldown}s)` : "Renvoyer le lien"}
            </Button>
            <button type="button" className="block w-full py-3" onClick={() => setStep("phone")}>Modifier le numéro</button>
          </div>
        ) : step === "phone" ? (
          <motion.div
            key="phone-step"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label className="text-muted-foreground text-xs">Numéro de téléphone</Label>
              <div className="flex gap-2">
                <div
                  className="flex items-center justify-center px-3 rounded-xl text-sm font-medium shrink-0 h-12"
                  style={{
                    background: "hsl(228 20% 14% / 0.85)",
                    border: "1px solid hsl(220 30% 34%)",
                    color: "white",
                  }}
                >
                  🇨🇦 +1
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  aria-label="Téléphone au Canada (+1)"
                  autoComplete="tel-national"
                  enterKeyHint="send"
                  value={formatPhoneDisplay(phone)}
                  onChange={(e) => setPhone(nationalDigits(e.target.value))}
                  placeholder="(514) 555-1234"
                  className="flex-1 h-12 px-4 rounded-xl text-[16px] outline-none transition-colors"
                  style={{
                    background: "hsl(228 20% 14% / 0.85)",
                    border: "1px solid hsl(220 30% 34%)",
                    color: "white",
                    caretColor: "hsl(222 100% 75%)",
                  }}
                  autoFocus
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {mobile ? "Recevez un lien à usage unique par texto" : "Recevez un code à 6 chiffres par texto"}
              </p>
              <style>{`
                input[type="tel"]::placeholder { color: hsl(220 18% 68%); opacity: 1; }
              `}</style>
            </div>
            <Button
              type="button"
              className="w-full h-12 text-sm font-semibold rounded-xl gap-2"
              disabled={isDisabled || cooldown > 0 || phone.replace(/\D/g, "").length < 10 || attempts >= MAX_ATTEMPTS}
              onClick={handleSendOtp}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Phone className="h-4 w-4" />
                  {cooldown > 0 ? `Réessayer dans ${cooldown} s` : mobile ? "Recevoir mon lien" : "Recevoir mon code"}
                </>
              )}
            </Button>
            {attempts >= MAX_ATTEMPTS && (
              <p className="text-xs text-center text-destructive">
                Maximum atteint. Réessayez dans quelques minutes.
              </p>
            )}
          </motion.div>
        ) : verified ? (
          <motion.div
            key="success-step"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center gap-3 py-6"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
            >
              <CheckCircle2 className="h-12 w-12 text-green-400" />
            </motion.div>
            <p className="text-sm font-medium text-foreground">Connexion réussie !</p>
          </motion.div>
        ) : (
          <motion.div
            key="code-step"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            className="space-y-4"
          >
            <div className="text-center">
              <div className="flex items-center justify-center gap-2">
                <ShieldCheck aria-hidden="true" className="h-5 w-5 text-sky-400" />
                <p className="text-lg font-bold text-foreground">Entrez le code à 6 chiffres</p>
              </div>
              <p role="status" className="text-sm mt-1 text-foreground">
                Texto demandé au +1 {formatPhoneDisplay(phone)}
              </p>
              <p className="text-sm mt-1 text-muted-foreground">Utilisez le dernier code reçu. Il reste valide 5 minutes.</p>
            </div>

            <div role="group" aria-label="Code à 6 chiffres" className="grid grid-cols-6 gap-1.5 w-full max-w-sm mx-auto" onPaste={handleCodePaste}>
              {code.map((digit, i) => (
                <Input
                  key={i}
                  ref={(el) => { codeRefs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  name={i === 0 ? "otp" : undefined}
                  maxLength={i === 0 ? 6 : 1}
                  value={digit}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "");
                    if (v.length > 1) {
                      // SMS autofill delivered the full code into cell 0
                      const full = v.slice(0, 6);
                      const next = ["", "", "", "", "", ""].map((_, idx) => full[idx] || "");
                      setCode(next);
                      if (next.every((d) => d) && next.join("").length === 6) {
                        codeRefs.current[5]?.focus();
                      }
                      return;
                    }
                    handleCodeChange(i, v);
                  }}
                  onKeyDown={(e) => handleCodeKeyDown(i, e)}
                  aria-label={`Chiffre ${i + 1} sur 6`}
                  placeholder="–"
                  onFocus={(event) => event.target.select()}
                  className="min-w-0 w-full h-14 px-0 text-center text-2xl font-bold tabular-nums rounded-xl placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2"
                  style={{
                    background: digit ? "#e0f2fe" : "#fff",
                    border: digit ? "2px solid #0284c7" : "2px solid #93c5fd",
                    color: "#08254b",
                    caretColor: "#0369a1",
                  }}
                  disabled={isDisabled}
                />
              ))}
            </div>

            {otpAuto.pending && !otpAuto.reducedMotion && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ animation: `otp-auto-progress ${otpAuto.delay}ms linear forwards` }}
                />
              </div>
            )}

            <Button
              type="button"
              className="w-full h-12 text-sm font-medium rounded-xl"
              disabled={isDisabled || code.some((d) => !d)}
              onClick={otpAuto.submitNow}
            >
              {verifying || otpAuto.pending ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Vérification…
                </span>
              ) : (
                "Vérifier le code"
              )}
            </Button>

            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => {
                  try { sessionStorage.setItem(OTP_STATE_KEY, JSON.stringify({ attempts, cooldownUntil: Date.now() + cooldown * 1000, codeSent: false })); } catch { /* storage unavailable */ }
                  setStep("phone");
                  setCode(Array(6).fill(""));
                }}
                className="text-xs flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors"
              >
                <ArrowLeft className="h-3 w-3" /> Changer de numéro
              </button>
              <button
                type="button"
                onClick={handleResend}
                disabled={cooldown > 0 || isDisabled || attempts >= MAX_ATTEMPTS}
                className="text-xs flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40 disabled:hover:text-muted-foreground"
              >
                <RefreshCw className="h-3 w-3" />
                {attempts >= MAX_ATTEMPTS ? "Limite atteinte" : cooldown > 0 ? `Renvoyer (${cooldown}s)` : "Renvoyer le code"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
