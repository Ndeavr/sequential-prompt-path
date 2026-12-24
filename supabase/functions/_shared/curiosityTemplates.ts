// PROTECTED — UNPRO curiosity-funnel SMS sequence (3 steps, 24h cadence).
// Stop conditions: lead clicks → activates → pays, replies, STOP, or sequence completes.

export type CuriosityStep = {
  step: number;
  delay_hours: number;
  body: (vars: { first_name?: string | null; business_name?: string | null; url: string }) => string;
};

const fallbackFirst = (n?: string | null) => (n && n.trim().length > 0 ? n.trim() : "Bonjour");

export const CURIOSITY_STEPS: CuriosityStep[] = [
  {
    step: 1,
    delay_hours: 0,
    body: ({ first_name, url }) =>
      `${fallbackFirst(first_name)}, tes prochains clients utilisent déjà ChatGPT. Et ton entreprise? Découvre UNPRO: ${url} — Clara, UNPRO`,
  },
  {
    step: 2,
    delay_hours: 24,
    body: ({ url }) =>
      `UNPRO aide ton entreprise à se faire découvrir à l’ère de l’IA. Clara qualifie les besoins et réserve des rendez-vous exclusifs: ${url} — Clara, UNPRO`,
  },
  {
    step: 3,
    delay_hours: 24,
    body: ({ url }) =>
      `Les bons clients, au bon moment, directement dans ton agenda. Bienvenue dans l’ère de l’IA. Ton aperçu UNPRO: ${url} — Clara, UNPRO`,
  },
];

export const CURIOSITY_TOTAL_STEPS = CURIOSITY_STEPS.length;

const BASE_URL = "https://app.unpro.ca/ia";

export function buildCuriosityUrl(slug: string, token: string): string {
  return `${BASE_URL}/${slug}?t=${token}`;
}
