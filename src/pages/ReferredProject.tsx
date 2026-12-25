import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { referral, stages, type Project } from "@/lib/reciprocal";
import RenoBulles from "./RenoBulles";

export default function ReferredProject() {
  const { hash, search } = useLocation();
  const { user } = useAuth();
  return (
    <Decision
      key={user?.id + hash}
      reference={hash.slice(1)}
      en={new URLSearchParams(search).get("lang") === "en"}
    />
  );
}
export function Decision({
  reference,
  en,
}: {
  reference: string;
  en: boolean;
}) {
  const [project, set] = useState<Project>();
  const [busy, wait] = useState(true);
  const [error, fail] = useState(false);
  const [start, open] = useState(false);
  const [checked, check] = useState(false);
  async function decide(
    action: "inspect" | "consent" | "withdraw" | "decline",
    launch = false,
  ) {
    wait(true);
    fail(false);
    try {
      if (!/^LR-[A-F0-9]{8}$/.test(reference)) throw Error();
      if (action !== "inspect") await referral(action, reference);
      const p = await referral("inspect", reference);
      if (Array.isArray(p) || !Object.prototype.hasOwnProperty.call(stages, p.stage)) throw Error();
      set(p);
      check(false);
      open(launch && p.stage === "consented");
    } catch {
      fail(true);
      set(undefined);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void decide("inspect");
  }, [reference]);
  if (start && project?.stage === "consented")
    return (
      <RenoBulles
        entry={
          (en
            ? "I need help finding another contractor for "
            : "Je cherche un autre entrepreneur pour ") +
          project.service +
          (en ? " in " : " à ") +
          project.city
        }
        resume={"/conversation?lang=" + (en ? "en" : "fr")}
      />
    );
  return (
    <main className="min-h-screen bg-background px-5 py-12 text-foreground">
      <Helmet>
        <meta name="robots" content="noindex,nofollow" />
      </Helmet>
      <section className="mx-auto max-w-lg space-y-5 rounded-3xl border bg-card p-6 break-words">
        <p className="font-semibold text-primary">UNPRO · Clara</p>
        <h1 className="text-2xl font-bold">
          {en
            ? "Would you like me to find another contractor?"
            : "Voulez-vous que je cherche un autre entrepreneur?"}
        </h1>
        {error && (
          <>
            <p role="alert">
              {en
                ? "Unable to verify your request. Use the account with the verified email or phone on the request."
                : "Vérification impossible. Utilisez le compte dont le courriel ou le téléphone vérifié correspond à la demande."}
            </p>
            <Button onClick={() => decide("inspect")}>
              {en ? "Retry" : "Réessayer"}
            </Button>
          </>
        )}
        {busy && <p role="status">{en ? "Checking…" : "Vérification…"}</p>}
        {project && !busy && (
          <>
            <p role="status">{stages[project.stage][en ? 1 : 0]}</p>
            {project.stage === "booked" && (
              <>
                <p>
                  {en
                    ? "Withdrawing stops referral tracking. Your existing appointment stays scheduled."
                    : "Le retrait met fin au suivi du référencement. Votre rendez-vous reste prévu."}
                </p>
                <Button
                  className="w-full"
                  variant="outline"
                  onClick={() => decide("withdraw")}
                >
                  {en ? "Withdraw consent" : "Retirer mon accord"}
                </Button>
              </>
            )}
            {["pending", "consented"].includes(project.stage) && (
              <>
                <p>
                  <strong>
                    {project.service} · {project.city}
                  </strong>
                  <br />
                  {project.description}
                </p>
                <p>
                  {en
                    ? "Only the contractor you choose receives your contact details when you book. UNPRO tracks the appointment and contract. The referring business can see the status and may earn a referral credit. You can withdraw here before booking."
                    : "Seul le professionnel que vous choisissez reçoit vos coordonnées lors de la réservation. UNPRO suit le rendez-vous et le contrat. L’entreprise qui vous a recommandé peut voir le statut et recevoir un crédit. Vous pouvez retirer votre accord ici avant la réservation."}
                </p>
                {project.stage === "pending" ? (
                  <>
                    <label className="flex gap-3">
                      <input
                        type="checkbox"
                        className="size-6 shrink-0"
                        checked={checked}
                        onChange={(e) => check(e.target.checked)}
                      />
                      {en
                        ? "I authorize Clara to use my project for this search and follow-up."
                        : "J’autorise Clara à utiliser mon projet pour cette recherche et ce suivi."}
                    </label>
                    <Button
                      className="w-full"
                      disabled={!checked}
                      onClick={() => decide("consent", true)}
                    >
                      {en ? "Continue with Clara" : "Continuer avec Clara"}
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => decide("decline")}
                    >
                      {en ? "Decline" : "Refuser"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      className="w-full"
                      onClick={() => decide("inspect", true)}
                    >
                      {en ? "Resume with Clara" : "Reprendre avec Clara"}
                    </Button>
                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={() => decide("withdraw")}
                    >
                      {en ? "Withdraw consent" : "Retirer mon accord"}
                    </Button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
