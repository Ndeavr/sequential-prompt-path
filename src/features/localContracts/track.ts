import { hasConsent } from '@/lib/cookieConsent';
import type { LocalArea, LocalLang, LocalTrade, LocalUrgency } from '@/data/localContracts';

/** Consent-gated measurement: trade, area, language and the chosen availability only. Never the draft or a contact detail. */
export function trackLocalContracts(detail: { trade: LocalTrade; area: LocalArea; lang: LocalLang; urgency: LocalUrgency | null }) {
  try {
    if (!hasConsent('analytics')) return;
    const target = window as Window & { dataLayer?: unknown[] };
    (target.dataLayer ??= []).push({ event: 'local_contracts_clara_click', ...detail, urgency: detail.urgency ?? 'unspecified' });
  } catch { /* measurement never blocks the page */ }
}
