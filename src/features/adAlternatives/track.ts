import { hasConsent } from '@/lib/cookieConsent';
import type { CalcChannel, CalcLang } from './costCalculator';

export type AdAlternativeEvent = 'ad_cost_calculated' | 'ad_cost_clara_click' | 'ad_guide_clara_click';

/** Consent-gated measurement: the event name, the channel and the language only. Never an amount. */
export function trackAdAlternative(event: AdAlternativeEvent, channel: CalcChannel, lang: CalcLang) {
  try {
    if (!hasConsent('analytics')) return;
    const target = window as Window & { dataLayer?: unknown[] };
    (target.dataLayer ??= []).push({ event, channel, lang });
  } catch { /* measurement never blocks the page */ }
}
