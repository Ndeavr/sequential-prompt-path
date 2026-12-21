/**
 * Blue "Ajouter à mon agenda" button shared by the client and entrepreneur confirmation pages.
 * It only opens two choices built in the browser (Google Calendar link, .ics file): no event is created on any server.
 */
import { useId, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildSignatureIcs, signatureGoogleCalendarUrl, type SignatureVisit } from "@/lib/signatureLink";

const LABELS = {
  fr: { add: "Ajouter à mon agenda", google: "Google Agenda", ics: "Apple ou Outlook (.ics)" },
  en: { add: "Add to my calendar", google: "Google Calendar", ics: "Apple or Outlook (.ics)" },
} as const;

export default function SignatureCalendarButton({ visit, lang = visit.language }: { visit: SignatureVisit; lang?: "fr" | "en" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const t = LABELS[lang];
  if (!visit.uid || !Number.isFinite(Date.parse(visit.start)) || !(Date.parse(visit.end) > Date.parse(visit.start))) return null;
  const ics = "data:text/calendar;charset=utf-8," + encodeURIComponent(buildSignatureIcs(visit));
  return (
    <div className="mt-6 space-y-3">
      <Button type="button" className="min-h-12 w-full bg-blue-600 text-base font-semibold text-white hover:bg-blue-700" aria-expanded={open}
        aria-controls={id} onClick={() => setOpen(v => !v)}>
        <CalendarPlus className="mr-2 h-5 w-5" aria-hidden="true" />{t.add}
      </Button>
      {open && <div id={id} className="space-y-3">
        <Button asChild variant="outline" className="min-h-12 w-full"><a href={signatureGoogleCalendarUrl(visit)} target="_blank" rel="noopener noreferrer">{t.google}</a></Button>
        <Button asChild variant="outline" className="min-h-12 w-full"><a href={ics} download="rendez-vous-unpro.ics">{t.ics}</a></Button>
      </div>}
    </div>
  );
}
