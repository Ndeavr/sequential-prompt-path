/**
 * Alerte interne d'abandon : montants en dollars (les devis sont en cents) et
 * UN seul dossier par entreprise, basé sur le dernier devis présenté.
 */
export interface AbandonQuoteLike {
  id: string;
  contractor_id: string | null;
  user_id?: string | null;
  recommended_monthly_price: number | null;
  guaranteed_appointments?: number | null;
  created_at: string;
}

/** 50000 → « 500 $ », 207247 → « 2 072,47 $ ». */
export function formatCentsFr(cents: number): string {
  const c = Math.round(Number(cents) || 0);
  const s = (c / 100).toLocaleString("fr-CA", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return `${s.replace(/\u202f|\u00a0/g, " ")} $`;
}

/** Libellé du prix : jamais des cents présentés comme des dollars, volume inclus explicite. */
export function alertPlanPrice(q: Pick<AbandonQuoteLike, "recommended_monthly_price" | "guaranteed_appointments">): string | undefined {
  const cents = Math.round(Number(q.recommended_monthly_price ?? 0));
  if (!(cents > 0)) return undefined;
  const g = Math.round(Number(q.guaranteed_appointments ?? 0));
  return g > 0
    ? `${formatCentsFr(cents)}/mois avant taxes · ${g} RDV inclus/mois`
    : `${formatCentsFr(cents)}/mois avant taxes · estimation, volume non confirmé (0 RDV inclus)`;
}

/** Dernier devis par entreprise (ou par compte); les plus anciens sont remplacés, sans alerte. */
export function latestQuotePerCompany<T extends AbandonQuoteLike>(quotes: T[]): { latest: T[]; superseded: T[] } {
  const groups = new Map<string, T[]>();
  for (const q of quotes) {
    const key = q.contractor_id ? `c:${q.contractor_id}` : q.user_id ? `u:${q.user_id}` : `q:${q.id}`;
    groups.set(key, [...(groups.get(key) ?? []), q]);
  }
  const latest: T[] = [];
  const superseded: T[] = [];
  for (const list of groups.values()) {
    const sorted = [...list].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    latest.push(sorted[0]);
    superseded.push(...sorted.slice(1));
  }
  return { latest, superseded };
}
