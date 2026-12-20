import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = { en: boolean; external: () => void; remember: () => void };

export default function PaintingAccountGate({ en, external, remember }: Props) {
  const [mode, setMode] = useState<"login" | "signup" | null>(null);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const t = (fr: string, english: string) => en ? english : fr;
  const signup = mode === "signup";

  async function authenticate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !mode) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("password") ?? "");
    const name = String(fields.get("full_name") ?? "").trim();
    if (signup && !name) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      remember();
      const credentials = { email: email.trim(), password };
      if (signup) {
        const { data, error } = await supabase.auth.signUp({
          ...credentials, options: { data: { full_name: name, role: "homeowner" } }
        });
        if (error) throw error;
        if (!data.session) {
          window.__lovableEvents?.track?.("project.painting_step", { flow: "form", step: "signup_email_pending", lang: en ? "en" : "fr" });
          setMode("login");
          setNotice(t("Vérifiez votre courriel, puis revenez ici pour vous connecter. Si vous avez déjà un compte, connectez-vous directement.",
            "Check your email, then return here to sign in. If you already have an account, sign in directly."));
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword(credentials);
        if (error) throw error;
      }
    } catch {
      window.__lovableEvents?.track?.("project.painting_error", { flow: "form", step: signup ? "signup" : "login", code: "auth_failed", lang: en ? "en" : "fr" });
      setNotice(t("Vérifiez votre courriel et votre mot de passe, ou utilisez une autre méthode de connexion. Votre projet est conservé.",
        "Check your email and password or use another sign-in method. Your project details are saved."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <section className="space-y-4 rounded-xl border p-5">
    <h2 className="font-semibold">{t("Je vois que vous n’êtes pas connecté. Voulez-vous vous connecter ou créer votre profil maintenant ?",
      "You’re not signed in. Would you like to sign in or create your profile now?")}</h2>
    <p>{t("Un profil est nécessaire pour envoyer votre demande. Vos réponses sont conservées.",
      "You need a profile to send your request. Your answers are saved.")}</p>
    <div className="grid gap-2">
      {(["login","signup"] as const).map(choice => <Button key={choice} type="button" disabled={busy}
        aria-pressed={mode === choice} variant={mode === choice ? "default" : "outline"}
        onClick={() => { setMode(choice); setNotice(""); window.__lovableEvents?.track?.("project.painting_step", { flow: "form", step: choice === "login" ? "auth_login" : "auth_signup", lang: en ? "en" : "fr" }); }}>
        {choice === "login" ? t("Me connecter","Sign in") : t("Créer mon profil","Create my profile")}
      </Button>)}
    </div>
    {mode && <form key={mode} onSubmit={authenticate} className="space-y-3">
      {signup && <label className="block">{t("Nom complet","Full name")}
        <Input name="full_name" autoComplete="name" required pattern=".*\S.*" maxLength={120}/></label>}
      <label className="block">{t("Courriel","Email")}
        <Input name="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label className="block">{signup ? t("Choisissez un mot de passe (8 caractères minimum)","Choose a password (8 characters minimum)") : t("Mot de passe","Password")}
        <Input name="password" type="password" autoComplete={signup ? "new-password":"current-password"} required minLength={signup ? 8 : 1}/></label>
      {notice && <p role="status">{notice}</p>}
      <Button className="w-full" disabled={busy} type="submit">{busy ? "…" : signup ? t("Créer et continuer","Create and continue") : t("Continuer","Continue")}</Button>
    </form>}
    <Button type="button" disabled={busy} className="w-full" variant="outline" onClick={external}>
      {t("Google, Apple ou téléphone", "Google, Apple or phone")}
    </Button>
  </section>;
}
