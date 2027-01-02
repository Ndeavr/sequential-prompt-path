import { createContext, useContext } from "react";
import type { WidgetId, WidgetLang } from "./widgetRegistry";

export interface EmbedMode { widget: WidgetId; lang: WidgetLang }
/** Set only by the embed page. Null everywhere else on the site. */
export const EmbedModeContext = createContext<EmbedMode | null>(null);
export const useEmbedMode = () => useContext(EmbedModeContext);
