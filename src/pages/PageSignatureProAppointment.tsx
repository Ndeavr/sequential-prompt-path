/**
 * /rdv/entrepreneur?visite=ID — single link of the request SMS sent for a Signature visit.
 * Signed-in administrator or owner of the company only (checked by the server); sign-in returns here.
 * Opening the page never changes the visit.
 */
import { Helmet } from "react-helmet-async";
import { useSearchParams } from "react-router-dom";
import SignatureProConfirmation from "@/components/signature/SignatureProConfirmation";

export default function PageSignatureProAppointment() {
  const [params] = useSearchParams();
  const id = params.get("visite") ?? "";
  const lang = typeof navigator !== "undefined" && /^en/i.test(navigator.language ?? "") ? "en" : "fr";
  return (
    <main lang={lang} className="min-h-screen bg-background text-foreground flex items-start justify-center px-4 py-10">
      <Helmet><title>{lang === "en" ? "Visit to confirm" : "Visite à confirmer"} — UNPRO</title><meta name="robots" content="noindex, nofollow" /><meta name="referrer" content="no-referrer" /></Helmet>
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-sm font-semibold tracking-wide text-primary">UNPRO</p>
        <SignatureProConfirmation bookingId={id} simulate={params.get("simulation") === "1"} lang={lang} />
      </section>
    </main>
  );
}
