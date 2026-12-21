/**
 * Entrepreneur side of a Signature visit: see the visit, confirm it explicitly, then add it to a calendar.
 * Opening it only reads (POST checked by the server: administrator or owner of the company). The visit changes
 * only after "Oui, confirmer". Reusable for any company the server authorises; it never picks a recipient.
 */
import { useCallback, useEffect, useState } from "react";
import { CalendarCheck2, CalendarClock, CalendarX2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { formatSignatureVisit, type SignatureVisit } from "@/lib/signatureLink";
import SignatureCalendarButton from "./SignatureCalendarButton";

const FN = "painting-appointment-request";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type State = "pending" | "confirmed" | "cancelled" | "passed" | "other";
export type SignatureProVisit = SignatureVisit & { status: State; canConfirm: boolean; isTest: boolean };

async function errorCode(error: unknown): Promise<string> {
  try { return String((await (error as { context?: Response }).context?.clone().json())?.error ?? ""); } catch { return ""; }
}
/** Read-only state of a visit. Resolves to an error code instead of throwing. */
export async function readSignatureProVisit(id: string, lang: "fr" | "en"): Promise<{ visit: SignatureProVisit } | { error: string }> {
  if (!UUID.test(id)) return { error: "not_found" };
  try {
    const { data, error } = await supabase.functions.invoke(FN, { body: { action: "signature_pro_view", id } });
    if (error) return { error: (await errorCode(error)) || "failed" };
    if (!data?.status) return { error: "failed" };
    return { visit: { status: data.status, canConfirm: data.can_confirm === true, isTest: data.is_test === true, start: data.start ?? "", end: data.end ?? "",
      uid: data.uid ?? "", issued_at: data.issued_at ?? data.start ?? "", company: data.company ?? "", language: lang, test: data.is_test === true } };
  } catch { return { error: "failed" }; }
}

const COPY = {
  fr: {
    loading: "Vérification de la visite…", retry: "Réessayer", date: "Date", time: "Heure", zone: "heure du Québec", company: "Entreprise", service: "Service",
    serviceName: "Soumission gratuite — peinture intérieure", test: "Test — simulation, rien ne sera modifié",
    titles: { pending: "Visite à confirmer", confirmed: "Rendez-vous confirmé", cancelled: "Rendez-vous annulé", passed: "Ce créneau est passé", other: "Visite non disponible" },
    confirm: "Confirmer le rendez-vous", ask: "Confirmer ce rendez-vous ? La disponibilité sera revérifiée et le client sera avisé par texto.",
    askSim: "Simuler la confirmation ? Rien ne sera modifié et personne ne sera contacté.", yes: "Oui, confirmer", no: "Annuler", busy: "Vérification…",
    simulated: "Simulation réussie : la visite serait confirmée. Rien n'a été modifié et personne n'a été contacté.",
    told: "Le client a été avisé par texto.", notTold: "Le texto au client n'a pas pu être envoyé. Avisez le client autrement.",
    errors: { not_authorized: "Cette visite n'est pas associée à votre compte.", not_found: "Ce lien n'est pas valide.", authentication_required: "Reconnectez-vous pour voir cette visite.",
      failed: "Impossible de vérifier la visite pour le moment.", not_pending: "Cette visite n'est plus en attente.", slot_passed: "Le créneau est passé. Rien n'a été modifié.",
      slot_unavailable: "Le créneau n'est plus disponible. Rien n'a été modifié.", availability_unverified: "Disponibilité impossible à vérifier. Rien n'a été modifié.",
      generic: "Confirmation impossible. Rien n'a été modifié." },
  },
  en: {
    loading: "Checking the visit…", retry: "Try again", date: "Date", time: "Time", zone: "Québec time", company: "Company", service: "Service",
    serviceName: "Free estimate — interior painting", test: "Test — simulation, nothing will be changed",
    titles: { pending: "Visit to confirm", confirmed: "Appointment confirmed", cancelled: "Appointment cancelled", passed: "This time slot has passed", other: "Visit unavailable" },
    confirm: "Confirm the appointment", ask: "Confirm this appointment? Availability will be rechecked and the client will be notified by text.",
    askSim: "Simulate the confirmation? Nothing will be changed and nobody will be contacted.", yes: "Yes, confirm", no: "Cancel", busy: "Checking…",
    simulated: "Simulation successful: the visit would be confirmed. Nothing was changed and nobody was contacted.",
    told: "The client was notified by text.", notTold: "The text to the client could not be sent. Please notify the client another way.",
    errors: { not_authorized: "This visit is not linked to your account.", not_found: "This link is not valid.", authentication_required: "Sign in again to see this visit.",
      failed: "Unable to check the visit right now.", not_pending: "This visit is no longer pending.", slot_passed: "The time slot has passed. Nothing was changed.",
      slot_unavailable: "The time slot is no longer available. Nothing was changed.", availability_unverified: "Availability could not be checked. Nothing was changed.",
      generic: "Confirmation failed. Nothing was changed." },
  },
} as const;
type ErrorKey = keyof typeof COPY["fr"]["errors"];
const errorKey = (code: string): ErrorKey => (code in COPY.fr.errors ? code : "generic") as ErrorKey;

/** Calendar button alone, for a visit already confirmed (or a test visit when `simulated`). Renders nothing otherwise. */
export function SignatureAgenda({ bookingId, simulated = false, lang = "fr" }: { bookingId: string; simulated?: boolean; lang?: "fr" | "en" }) {
  const [visit, setVisit] = useState<SignatureProVisit | null>(null);
  useEffect(() => {
    let active = true;
    void readSignatureProVisit(bookingId, lang).then(r => { if (active && "visit" in r) setVisit(r.visit); });
    return () => { active = false; };
  }, [bookingId, lang]);
  if (!visit || !(visit.status === "confirmed" || (simulated && visit.status === "pending"))) return null;
  return <SignatureCalendarButton visit={{ ...visit, test: visit.isTest || simulated }} lang={lang} />;
}

export default function SignatureProConfirmation({ bookingId, simulate = false, lang = "fr" }: { bookingId: string; simulate?: boolean; lang?: "fr" | "en" }) {
  const t = COPY[lang];
  const [visit, setVisit] = useState<SignatureProVisit | null>(null);
  const [loadError, setLoadError] = useState<ErrorKey | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [simulated, setSimulated] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await readSignatureProVisit(bookingId, lang);
    if ("visit" in r) { setVisit(r.visit); setLoadError(null); } else { setVisit(null); setLoadError(errorKey(r.error === "generic" ? "failed" : r.error)); }
  }, [bookingId, lang]);
  useEffect(() => { setVisit(null); setLoadError(null); setSimulated(false); setNotice(null); setAsking(false); void load(); }, [load]);

  const dry = simulate || !!visit?.isTest;
  const confirm = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke(FN, { body: { action: "signature_confirm", id: bookingId, confirm: true, ...(dry ? { simulate: true } : {}) } });
      if (error) {
        const code = await errorCode(error);
        setNotice({ ok: false, text: t.errors[errorKey(code)] });
        if (code === "not_pending") await load();
      } else if (data?.simulated) { setSimulated(true); setNotice({ ok: true, text: t.simulated }); }
      else if (data?.status === "confirmed") {
        const told = data.client_sms?.status === "provider_accepted";
        setNotice({ ok: told, text: told ? t.told : t.notTold });
        await load();
      } else setNotice({ ok: false, text: t.errors.generic });
    } catch { setNotice({ ok: false, text: t.errors.generic }); }
    finally { setBusy(false); setAsking(false); }
  };

  if (loadError) return (
    <div className="mt-4 space-y-4">
      <p role="alert" className="text-base">{t.errors[loadError]}</p>
      {loadError === "failed" && <Button className="min-h-11" onClick={() => { setLoadError(null); void load(); }}>{t.retry}</Button>}
    </div>
  );
  if (!visit) return <p role="status" className="mt-4 text-base">{t.loading}</p>;
  const dated = Number.isFinite(Date.parse(visit.start)) && Number.isFinite(Date.parse(visit.end));
  const when = dated ? formatSignatureVisit(visit.start, visit.end, lang) : null;
  const Icon = visit.status === "confirmed" ? CalendarCheck2 : visit.status === "pending" ? CalendarClock : CalendarX2;
  const showCalendar = visit.status === "confirmed" || (simulated && visit.status === "pending");
  return (
    <>
      <h1 className="mt-3 flex items-center gap-2 text-2xl font-bold" data-testid="signature-pro-status">
        <Icon className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />{t.titles[visit.status] ?? t.titles.other}
      </h1>
      {dry && visit.status === "pending" && <p className="mt-2 text-sm font-medium" data-testid="signature-pro-test">{t.test}</p>}
      {when && visit.status !== "other" && (
        <dl className="mt-5 space-y-3 text-base">
          <div><dt className="text-sm text-muted-foreground">{t.date}</dt><dd className="font-medium first-letter:uppercase" data-testid="signature-pro-date">{when.date}</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t.time}</dt><dd className="font-medium" data-testid="signature-pro-time">{when.time} ({t.zone})</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t.company}</dt><dd className="font-medium">{visit.company}</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t.service}</dt><dd className="font-medium">{t.serviceName}</dd></div>
        </dl>
      )}
      {notice && <p role={notice.ok ? "status" : "alert"} className="mt-4 text-sm font-medium">{notice.text}</p>}
      {showCalendar && <SignatureCalendarButton visit={{ ...visit, test: visit.isTest || simulated }} lang={lang} />}
      {visit.status === "pending" && visit.canConfirm && !simulated && (
        <div className="mt-6 space-y-3">
          {!asking ? (
            <Button type="button" className="min-h-12 w-full bg-blue-600 text-base font-semibold text-white hover:bg-blue-700" onClick={() => { setNotice(null); setAsking(true); }}>{t.confirm}</Button>
          ) : (
            <div role="group" aria-label={t.confirm} className="space-y-3">
              <p className="text-base">{dry ? t.askSim : t.ask}</p>
              <Button type="button" className="min-h-12 w-full bg-blue-600 text-base font-semibold text-white hover:bg-blue-700" disabled={busy} onClick={confirm}>{busy ? t.busy : t.yes}</Button>
              <Button type="button" variant="outline" className="min-h-12 w-full" disabled={busy} onClick={() => setAsking(false)}>{t.no}</Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
