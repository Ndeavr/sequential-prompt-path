import { lazy, Suspense, useState } from "react";
import { Code2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEmbedMode } from "./EmbedModeContext";
import { CONNECT_COPY, type WidgetId, type WidgetLang } from "./widgetRegistry";

const AddToSiteDialog = lazy(() => import("./AddToSiteDialog"));

interface Props { widget: WidgetId; lang: WidgetLang; variant?: string; className?: string }

/** Secondary action placed next to a public calculator. Never shown inside an embed. */
export default function AddToSiteButton({ widget, lang, variant, className = "" }: Props) {
  const embed = useEmbedMode();
  const [open, setOpen] = useState(false);
  if (embed) return null;
  return (
    <div className={`flex justify-center ${className}`} data-testid="add-to-site">
      <Button type="button" variant="outline" className="min-h-11 gap-2 whitespace-normal text-center" onClick={() => setOpen(true)}>
        <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        {CONNECT_COPY[lang].button}
      </Button>
      {open && (
        <Suspense fallback={null}>
          <AddToSiteDialog widget={widget} lang={lang} variant={variant} open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </div>
  );
}
