/**
 * UNPRO — OAuth consent for external AI assistants (/.lovable/oauth/consent).
 * The managed auth server sends users here; approval lets the assistant act as
 * the signed-in UNPRO user. Admin tools still enforce the admin role server-side.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { saveReturnPath } from "@/lib/authReturn";
import { Button } from "@/components/ui/button";

type Details = { client?: { name?: string; uri?: string } | null; redirect_uri?: string; scope?: string; redirect_url?: string; redirect_to?: string; user?: { email?: string } };
type OAuthApi = {
  getAuthorizationDetails(id: string): Promise<{ data: Details | null; error: { message: string } | null }>;
  approveAuthorization(id: string): Promise<{ data: Details | null; error: { message: string } | null }>;
  denyAuthorization(id: string): Promise<{ data: Details | null; error: { message: string } | null }>;
};
const oauth = () => (supabase.auth as unknown as { oauth: OAuthApi }).oauth;

const SCOPE_LABELS: Record<string, string> = { openid: "Confirmer votre identité", email: "Partager votre adresse courriel", profile: "Partager votre profil de base" };

export default function OAuthConsent() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const authorizationId = params.get("authorization_id") ?? "";
  const [details, setDetails] = useState<Details | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const here = window.location.pathname + window.location.search;
    (async () => {
      if (!authorizationId) return setError("Cette demande de connexion est invalide ou incomplète.");
      const { data: sess } = await supabase.auth.getSession();
      if (!active) return;
      if (!sess.session) {
        saveReturnPath(here, "manual");
        navigate(`/login?returnTo=${encodeURIComponent(here)}`, { replace: true });
        return;
      }
      setEmail(sess.session.user.email ?? null);
      try {
        const { data, error } = await oauth().getAuthorizationDetails(authorizationId);
        if (!active) return;
        if (error) return setError("Cette demande a expiré ou n'est plus valide. Relancez la connexion depuis votre assistant.");
        const immediate = data?.redirect_url ?? data?.redirect_to;
        if (immediate && !data?.client) { window.location.href = immediate; return; }
        setDetails(data);
      } catch {
        if (active) setError("Impossible de charger la demande. Réessayez dans un instant.");
      }
    })();
    return () => { active = false; };
  }, [authorizationId, navigate]);

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    try {
      const { data, error } = approve ? await oauth().approveAuthorization(authorizationId) : await oauth().denyAuthorization(authorizationId);
      const target = data?.redirect_url ?? data?.redirect_to;
      if (error || !target) { setBusy(false); return setError(approve ? "L'autorisation a échoué. Réessayez." : "L'annulation a échoué. Réessayez."); }
      window.location.href = target;
    } catch {
      setBusy(false);
      setError("Une erreur est survenue. Réessayez.");
    }
  }

  const client = details?.client?.name ?? "Cet assistant";
  const scopes = (details?.scope ?? "").split(/\s+/).filter(Boolean);
  return (
    <main className="alex-immersive min-h-screen flex items-center justify-center px-4 py-10" style={{ background: "#050816" }}>
      <section className="w-full max-w-md rounded-[28px] border border-white/10 bg-white/[0.04] p-6 text-white backdrop-blur-xl">
        {error ? (
          <p role="alert" className="text-base">{error}</p>
        ) : !details ? (
          <p className="text-base">Analyse de la demande…</p>
        ) : (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">Connecter {client} à UNPRO</h1>
            {email && <p className="mt-2 text-sm text-white/80">Compte connecté : {email}</p>}
            <p className="mt-4 text-base">{client} pourra utiliser les outils activés d'UNPRO en votre nom.</p>
            {details.redirect_uri && <p className="mt-2 break-all text-sm text-white/80">Retour vers : {details.redirect_uri}</p>}
            {scopes.length > 0 && (
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
                {scopes.map((s) => <li key={s}>{SCOPE_LABELS[s] ?? `Permission supplémentaire demandée : ${s}`}</li>)}
              </ul>
            )}
            <p className="mt-4 text-sm text-white/80">Cela ne contourne aucune permission d'UNPRO : les outils réservés aux administrateurs restent refusés aux autres comptes.</p>
            <div className="mt-6 flex flex-col gap-3">
              <Button disabled={busy} onClick={() => decide(true)} className="min-h-11">Autoriser</Button>
              <Button disabled={busy} variant="outline" onClick={() => decide(false)} className="min-h-11 text-foreground">Annuler la connexion</Button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
