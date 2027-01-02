import { useId, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { trackConnect } from "./track";
import {
  CONNECT_COPY, PLATFORM_IDS, PLATFORMS, WIDGETS, buildEmbedCode, buildInstructionsMailto, embedPath, isValidEmail, widgetLang,
  type PlatformId, type WidgetId, type WidgetLang,
} from "./widgetRegistry";

interface Props { widget: WidgetId; lang: WidgetLang; variant?: string; open: boolean; onOpenChange: (open: boolean) => void }

async function copyText(text: string, field: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through to the selection method */ }
  try {
    if (!field) return false;
    field.focus(); field.select();
    return document.execCommand("copy");
  } catch { return false; }
}

export default function AddToSiteDialog({ widget, lang, variant, open, onOpenChange }: Props) {
  const c = CONNECT_COPY[lang];
  const def = WIDGETS[widget];
  const served = widgetLang(widget, lang);
  const [platform, setPlatform] = useState<PlatformId>("wordpress");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState(false);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const ids = useId();
  const p = PLATFORMS[platform];
  const code = buildEmbedCode(widget, lang, platform, { variant });

  const copy = async () => {
    const ok = await copyText(code, codeRef.current);
    setCopyState(ok ? "copied" : "failed");
    if (ok) trackConnect("project.widget_copy_code", { widget, platform, lang });
  };
  const choose = (next: PlatformId) => { setPlatform(next); setCopyState("idle"); };
  const trimmed = email.trim();
  const mailHref = buildInstructionsMailto(widget, lang, platform, trimmed, { variant });
  const onMail = (event: React.MouseEvent) => {
    if (trimmed && !isValidEmail(trimmed)) { event.preventDefault(); setEmailError(true); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto overflow-x-hidden p-5 sm:p-6" data-testid="add-to-site-dialog">
        <DialogHeader>
          <DialogTitle className="pr-6 text-left text-xl">{c.dialogTitle}</DialogTitle>
          <DialogDescription className="text-left">
            <strong className="text-foreground">{def.copy[served].name}.</strong> {c.dialogIntro}
            {served !== lang && <> {c.frOnly}</>}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-5">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold">{c.platform}</legend>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_IDS.map(id => (
                <button key={id} type="button" aria-pressed={platform === id} onClick={() => choose(id)}
                  className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${platform === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/60"}`}>
                  {PLATFORMS[id].label}
                </button>
              ))}
            </div>
          </fieldset>

          <section aria-live="polite" className="min-w-0 space-y-3" data-testid="platform-instructions">
            <h3 className="text-sm font-semibold">{c.where} — {p.label} : <span className="font-normal">{p.copy[lang].where}</span></h3>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
              {p.copy[lang].steps.map(step => <li key={step}>{step}</li>)}
            </ol>
            <p className="rounded-xl border border-border bg-muted/50 p-3 text-sm leading-relaxed">
              <strong>{c.limitsTitle} :</strong> {p.copy[lang].limits}{!p.autoResize && <> {c.height(def.height)}</>}
            </p>
          </section>

          <div className="min-w-0 space-y-2">
            <label htmlFor={`${ids}-code`} className="block text-sm font-semibold">{c.code}</label>
            <textarea id={`${ids}-code`} ref={codeRef} readOnly value={code} rows={5} spellCheck={false}
              onFocus={event => event.currentTarget.select()}
              className="block w-full min-w-0 resize-y rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              data-testid="embed-code" />
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={copy} className="min-h-11 gap-2" data-testid="copy-embed-code">
                {copyState === "copied" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copyState === "copied" ? c.copied : c.copy}
              </Button>
              <a href={embedPath(widget, lang, variant)} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary underline underline-offset-4">
                {c.preview} <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
            <p role="status" className="text-sm">{copyState === "failed" ? c.copyFailed : copyState === "copied" ? c.copied : ""}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{c.attributionNote}</p>
          </div>

          <section className="min-w-0 space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">{c.emailTitle}</h3>
            <label htmlFor={`${ids}-email`} className="block text-sm">{c.emailLabel}</label>
            <Input id={`${ids}-email`} type="email" inputMode="email" autoComplete="email" value={email} maxLength={254}
              aria-invalid={emailError} aria-describedby={`${ids}-email-help`}
              onChange={event => { setEmail(event.target.value); setEmailError(false); }} className="h-11" />
            {emailError && <p role="alert" className="text-sm text-destructive">{c.emailInvalid}</p>}
            <p id={`${ids}-email-help`} className="text-xs leading-relaxed text-muted-foreground">{c.emailHelp}</p>
            <a href={mailHref} onClick={onMail} data-testid="email-instructions"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold hover:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <Mail className="h-4 w-4" aria-hidden="true" /> {c.emailButton}
            </a>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
