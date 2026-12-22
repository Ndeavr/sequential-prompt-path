import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { clearRoleIntent } from "@/services/auth/roleIntent";
import MenuRoleSwitcherUniversal from "@/components/navigation/MenuRoleSwitcherUniversal";

export default function ChooseSpace() {
  const { signOut } = useAuth();
  const { lang } = useLanguage();
  const en = lang === "en";
  const [busy, setBusy] = useState(false);
  return <main className="min-h-screen bg-background px-4 py-10">
    <section className="mx-auto max-w-md rounded-3xl border bg-card p-5 shadow-lg">
      <a href="/" className="text-lg font-bold text-primary">UNPRO</a>
      <h1 className="mt-5 text-2xl font-bold">{en ? "Choose your space" : "Choisissez votre espace"}</h1>
      <div className="my-5"><MenuRoleSwitcherUniversal /></div>
      <button disabled={busy} className="w-full rounded-xl border border-primary px-3 py-3 text-sm font-semibold" onClick={async () => {
        setBusy(true);
        try {
          await signOut();
          clearRoleIntent();
          window.location.replace("/login?existing=1");
        } finally { setBusy(false); }
      }}>{en ? "Switch accounts by email" : "Changer de compte par courriel"}</button>
    </section>
  </main>;
}
