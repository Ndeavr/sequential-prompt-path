/** UNPRO Connect measurement: consent-gated, aggregate, never an amount, an address or a referrer. */
import { hasConsent } from "@/lib/cookieConsent";

export type ConnectEvent = "project.widget_catalog_view" | "project.widget_copy_code" | "project.widget_load" | "project.widget_referral_click";
const ONCE: ReadonlySet<ConnectEvent> = new Set(["project.widget_catalog_view", "project.widget_load"]);
const PREVIEW_HOST = /(^localhost$|^127\.|\.lovable\.app$|\.lovableproject\.com$|\.lovable\.dev$)/i;

export interface ConnectEnvironment { dev: boolean; automated: boolean; host: string; consent: boolean }
/** Test, preview and automated traffic is never counted; without consent nothing is sent. */
export const connectEventAllowed = (env: ConnectEnvironment) =>
  !env.dev && !env.automated && !PREVIEW_HOST.test(env.host) && env.consent;

export function trackConnect(event: ConnectEvent, props: Record<string, string | boolean>) {
  try {
    if (!connectEventAllowed({ dev: import.meta.env.DEV, automated: navigator.webdriver === true, host: window.location.hostname, consent: hasConsent("analytics") })) return;
    if (ONCE.has(event)) {
      const key = `unpro:connect:${event}:${String(props.widget ?? "")}:${String(props.lang ?? "")}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    }
    window.__lovableEvents?.track?.(event, props);
  } catch { /* measurement never blocks the page */ }
}
