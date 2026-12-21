/**
 * /rdv/confirmation — read-only page opened from the single link of the client's confirmation SMS.
 * The calendar choices (Google, .ics) sit right under the visit details. Nothing is changed by opening it: the state is read with a POST the server validates.
 */
import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { CalendarCheck2, CalendarPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { buildSignatureIcs, readSignatureLinkToken, signatureGoogleCalendarUrl, type SignatureVisit } from "@/lib/signatureLink";

type Visit = SignatureVisit & { timezone: string };
const COPY = {
  fr: {
    title: "Votre rendez-vous", loading: "Vérification du rendez-vous…", confirmed: "Rendez-vous confirmé",
    date: "Date", time: "Heure", zone: "heure du Québec", company: "Entreprise", service: "Service",
    serviceName: "Soumission gratuite — peinture intérieure", add: "Ajouter à mon agenda",
    google: "Google Agenda", ics: "Apple ou Outlook (.ics)", retry: "Réessayer",
    note: "Pour modifier ou annuler, communiquez avec l'entreprise.",
    errors: { invalid: "Ce lien n'est pas valide.", expired: "Ce lien a expiré.", cancelled: "Ce rendez-vous a été annulé. Ce lien n'est plus valide.",
      changed: "Ce rendez-vous a été modifié. Ce lien n'est plus valide.", failed: "Impossible de vérifier le rendez-vous pour le moment." },
  },
  en: {
    title: "Your appointment", loading: "Checking the appointment…", confirmed: "Appointment confirmed",
    date: "Date", time: "Time", zone: "Québec time", company: "Company", service: "Service",
    serviceName: "Free estimate — interior painting", add: "Add to my calendar",
    google: "Google Calendar", ics: "Apple or Outlook (.ics)", retry: "Try again",
    note: "To change or cancel, please contact the company.",
    errors: { invalid: "This link is not valid.", expired: "This link has expired.", cancelled: "This appointment was cancelled. This link is no longer valid.",
      changed: "This appointment was changed. This link is no longer valid.", failed: "Unable to check the appointment right now." },
  },
} as const;
type Reason = keyof typeof COPY["fr"]["errors"];

export default function PageSignatureAppointmentLink() {
  const kind = "confirmation" as const;
  const [choices, setChoices] = useState(false);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [attempt, setAttempt] = useState(0);
  const browserEnglish = typeof navigator !== "undefined" && /^en/i.test(navigator.language ?? "");
  const lang = visit?.language ?? (browserEnglish ? "en" : "fr");
  const t = COPY[lang];

  useEffect(() => {
    let active = true;
    setVisit(null); setReason(null); setChoices(false);
    const token = readSignatureLinkToken(kind);
    if (!token) { setReason("invalid"); return; }
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("painting-appointment-request", { body: { action: "signature_link", kind, token } });
        if (!active) return;
        if (error || !data) return setReason("failed");
        if (data.valid !== true) return setReason(["expired", "cancelled", "changed"].includes(data.reason) ? data.reason : "invalid");
        setVisit({ start: data.start, end: data.end, uid: data.uid ?? "", issued_at: data.issued_at ?? data.start, company: data.company,
          language: data.language === "en" ? "en" : "fr", timezone: data.timezone });
      } catch { if (active) setReason("failed"); }
    })();
    return () => { active = false; };
  }, [kind, attempt]);

  const when = useMemo(() => {
    if (!visit) return null;
    const locale = lang === "en" ? "en-CA" : "fr-CA", timeZone = "America/Toronto";
    const hour = (iso: string) => new Date(iso).toLocaleTimeString(locale, { timeZone, hour: "numeric", minute: "2-digit" });
    return { date: new Date(visit.start).toLocaleDateString(locale, { timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      time: hour(visit.start) + " – " + hour(visit.end) };
  }, [visit, lang]);
  const icsHref = visit && visit.uid ? "data:text/calendar;charset=utf-8," + encodeURIComponent(buildSignatureIcs(visit)) : "";

  return (
    <main lang={lang} className="min-h-screen bg-background text-foreground flex items-start justify-center px-4 py-10">
      <Helmet><title>{t.title} — UNPRO</title><meta name="robots" content="noindex, nofollow" /><meta name="referrer" content="no-referrer" /></Helmet>
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-sm font-semibold tracking-wide text-primary">UNPRO</p>
        {!visit && !reason && <p role="status" className="mt-4 text-base">{t.loading}</p>}
        {reason && (
          <div className="mt-4 space-y-4">
            <p role="alert" className="text-base">{t.errors[reason]}</p>
            {reason === "failed" && <Button className="min-h-11" onClick={() => setAttempt(n => n + 1)}>{t.retry}</Button>}
          </div>
        )}
        {visit && when && (
          <>
            <h1 className="mt-3 flex items-center gap-2 text-2xl font-bold" data-testid="signature-visit-status">
              <CalendarCheck2 className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />{t.confirmed}
            </h1>
            <dl className="mt-5 space-y-3 text-base">
              <div><dt className="text-sm text-muted-foreground">{t.date}</dt><dd className="font-medium first-letter:uppercase" data-testid="signature-visit-date">{when.date}</dd></div>
              <div><dt className="text-sm text-muted-foreground">{t.time}</dt><dd className="font-medium" data-testid="signature-visit-time">{when.time} ({t.zone})</dd></div>
              <div><dt className="text-sm text-muted-foreground">{t.company}</dt><dd className="font-medium">{visit.company}</dd></div>
              <div><dt className="text-sm text-muted-foreground">{t.service}</dt><dd className="font-medium">{t.serviceName}</dd></div>
            </dl>
            {icsHref && (
              <div className="mt-6 space-y-3">
                <Button type="button" className="min-h-12 w-full bg-blue-600 text-base font-semibold text-white hover:bg-blue-700" aria-expanded={choices}
                  aria-controls="signature-calendar-choices" onClick={() => setChoices(open => !open)}>
                  <CalendarPlus className="mr-2 h-5 w-5" aria-hidden="true" />{t.add}
                </Button>
                {choices && <div id="signature-calendar-choices" className="space-y-3">
                <Button asChild variant="outline" className="min-h-12 w-full"><a href={signatureGoogleCalendarUrl(visit)} target="_blank" rel="noopener noreferrer">{t.google}</a></Button>
                <Button asChild variant="outline" className="min-h-12 w-full"><a href={icsHref} download="rendez-vous-unpro.ics">{t.ics}</a></Button>
                </div>}
              </div>
            )}
            <p className="mt-6 text-sm text-muted-foreground">{t.note}</p>
          </>
        )}
      </section>
    </main>
  );
}
