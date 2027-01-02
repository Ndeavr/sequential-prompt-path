import { ArrowUpRight } from "lucide-react";
import { useEmbedMode } from "./EmbedModeContext";
import { CONNECT_COPY, widgetSourcePath, withReferral } from "./widgetRegistry";

/** Inside an embed, replaces an account or request step with one link that opens the calculator on UNPRO. */
export default function EmbedContinueLink({ label }: { label?: string }) {
  const embed = useEmbedMode();
  if (!embed) return null;
  return (
    <a data-embed-link="continue" href={withReferral(widgetSourcePath(embed.widget, embed.lang), embed.widget, "continue")}
      target="_blank" rel="nofollow noopener"
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-primary-foreground">
      {label ?? CONNECT_COPY[embed.lang].continueOnUnpro} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
    </a>
  );
}
