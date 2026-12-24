import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HeartHandshake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { useAuth } from "@/hooks/useAuth";
import { PIF_COPY } from "./copy";
import { contestPifComment, fetchPifStatus, givePifConsent, submitPifComment, PifError } from "./payItForwardApi";

/** After a completed appointment: consent, then one confidential comment about the other party. */
export default function PayItForwardForm({ appointmentId }: { appointmentId: string }) {
  const { lang } = useLanguage();
  const { user } = useAuth();
  const t = PIF_COPY[lang === "en" ? "en" : "fr"];
  const [open, setOpen] = useState(false);
  const [agree, setAgree] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [contesting, setContesting] = useState(false);
  const [reason, setReason] = useState("");

  const { data: status, isLoading, isError, refetch } = useQuery({
    queryKey: ["pay-it-forward-status", appointmentId, user?.id],
    queryFn: () => fetchPifStatus(appointmentId),
    enabled: open && !!user?.id,
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false,
  });

  const run = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true); setMessage(null);
    try {
      await action();
      if (success) setMessage(success);
      await refetch();
      return true;
    } catch (e) {
      setMessage(t.errors[e instanceof PifError ? e.code : "unknown"]);
      return false;
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) { setBody(""); setReason(""); setMessage(null); setContesting(false); } }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="min-h-11" data-testid="pay-it-forward-open">
          <HeartHandshake className="mr-1 h-4 w-4" aria-hidden /> {t.open}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.intro}</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t.loading}</p>
        ) : isError || !status ? (
          <p className="text-sm text-muted-foreground">{t.errors.not_participant}</p>
        ) : !status.completed ? (
          <p className="text-sm text-muted-foreground">{t.notCompleted}</p>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">{t.blind}</p>
            {status.commented ? (
              <p className="text-sm text-foreground" data-testid="pay-it-forward-done">{t.done}</p>
            ) : !status.consented ? (
              <div className="space-y-3">
                <label className="flex items-start gap-3 text-sm text-foreground">
                  <Checkbox checked={agree} onCheckedChange={(v) => setAgree(v === true)} className="mt-0.5 h-5 w-5" />
                  <span>{t.consent}</span>
                </label>
                <Button className="min-h-11 w-full" disabled={!agree || busy} onClick={() => run(() => givePifConsent(appointmentId))}>
                  {t.consentCta}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={600}
                  placeholder={t.placeholder} aria-label={t.title} autoComplete="off" />
                <p className="text-right text-xs text-muted-foreground">{body.trim().length}/600</p>
                <Button className="min-h-11 w-full" disabled={busy || body.trim().length < 20}
                  onClick={async () => { if (await run(() => submitPifComment(appointmentId, body))) setBody(""); }}>
                  {t.submit}
                </Button>
              </div>
            )}
            <div className="border-t border-border pt-3">
              {contesting ? (
                <div className="space-y-2">
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500}
                    placeholder={t.contestReason} aria-label={t.contestReason} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="min-h-11" disabled={busy}
                      onClick={async () => { if (await run(() => contestPifComment(appointmentId, reason), t.contestDone)) { setContesting(false); setReason(""); } }}>
                      {t.contestSend}
                    </Button>
                    <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setContesting(false)}>{t.cancel}</Button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setContesting(true)}
                  className="min-h-11 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                  {t.contest}
                </button>
              )}
            </div>
          </div>
        )}
        {message && <p role="status" className="text-sm text-foreground">{message}</p>}
      </DialogContent>
    </Dialog>
  );
}
