import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HeartHandshake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { useAuth } from "@/hooks/useAuth";
import { PIF_COPY } from "./copy";
import { fetchPifComments, reportPifComment, PifError, type PifAbout } from "./payItForwardApi";

interface Props { about: PifAbout; refId?: string | null; className?: string }

/**
 * The last three admissible comments about the other party, text only.
 * Shown only where the server confirms a real match or a pending request; otherwise renders nothing.
 */
export default function PayItForwardComments({ about, refId, className = "" }: Props) {
  const { lang } = useLanguage();
  const { user } = useAuth();
  const t = PIF_COPY[lang === "en" ? "en" : "fr"];
  const [reporting, setReporting] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    // Never kept after the panel closes: no persistent or shared cache of confidential text.
    queryKey: ["pay-it-forward", about, refId, user?.id],
    queryFn: () => fetchPifComments(about, refId!),
    enabled: !!refId && !!user?.id,
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false,
  });

  if (!refId || !user?.id || isError) return null;

  const send = async (text: string) => {
    setBusy(true);
    try {
      await reportPifComment(about, refId, text, reason);
      setNotice(t.reportDone);
      setReporting(null); setReason("");
      await refetch();
    } catch (e) {
      setNotice(t.errors[e instanceof PifError ? e.code : "unknown"]);
    } finally { setBusy(false); }
  };

  return (
    <section data-testid="pay-it-forward-comments" aria-label={t.title}
      className={`min-w-0 rounded-xl border border-border bg-card p-4 text-card-foreground ${className}`}>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <HeartHandshake className="h-4 w-4 shrink-0 text-primary" aria-hidden /> {t.title}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">{about === "contractor" ? t.aboutContractor : t.aboutHomeowner}</p>
      {isLoading ? (
        <p className="mt-3 text-sm text-muted-foreground">{t.loading}</p>
      ) : !data?.length ? (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="pay-it-forward-empty">{t.empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {data.map((text, i) => (
            <li key={i} className="min-w-0 rounded-lg bg-muted/60 p-3">
              <p className="whitespace-pre-line break-words text-sm text-foreground">{text}</p>
              {reporting === i ? (
                <div className="mt-2 space-y-2">
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2}
                    placeholder={t.reportReason} aria-label={t.reportReason} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="min-h-11" disabled={busy} onClick={() => send(text)}>{t.reportSend}</Button>
                    <Button size="sm" variant="ghost" className="min-h-11" onClick={() => { setReporting(null); setReason(""); }}>{t.cancel}</Button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => { setReporting(i); setNotice(null); }}
                  className="mt-1 min-h-11 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                  {t.report}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {notice && <p role="status" className="mt-3 text-xs text-muted-foreground">{notice}</p>}
    </section>
  );
}
