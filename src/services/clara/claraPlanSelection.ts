/**
 * Clara ne vend aucun forfait mensuel dans la conversation (décision du 29 déc. 2026) :
 * elle propose l'activation 350 $ + taxes et renvoie à l'offre personnalisée.
 * Un message qui nomme un forfait est reconnu ici pour être refusé explicitement,
 * jamais remplacé en silence par l'activation 350 $.
 */
export const PLAN_CHOICE_PREFIX = "je choisis le plan ";

export function isPlanChoiceMessage(text: string): boolean {
  return text.trim().toLowerCase().normalize("NFC").startsWith(PLAN_CHOICE_PREFIX);
}
