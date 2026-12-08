import { OFFER, escapeOfferHtml } from "./offerCopy.ts";
import { POSTAL_ADDRESS } from "./outreachAgent.ts";

export const PREVIEW_EXPERIMENT = "acquisition-preview-v1";
export type PreviewVariant = "A" | "B";
const hooks: Record<PreviewVariant, string> = {
  A: "Aimeriez-vous voir de quoi votre fiche professionnelle aurait l’air sur UNPRO?",
  B: "Comment présenteriez-vous vos services à Clara, notre assistante IA?",
};

/** Only the paid campaign uses this experiment; free-year templates stay separate. */
export function previewEmail(variant: PreviewVariant, unsubscribeUrl: string) {
  const subject = hooks[variant];
  const text = `${subject}\n\nRecevez un aperçu gratuit de votre fiche professionnelle sur UNPRO.\n${OFFER.headline}.\n${OFFER.payment_note}\n\nRépondez simplement avec le nom de votre entreprise\n\nClara d’UNPRO — unpro.ca\n450-328-6776\n${POSTAL_ADDRESS}\nDésabonnement : ${unsubscribeUrl}`;
  return { experiment: PREVIEW_EXPERIMENT, variant, channel: "email", subject, text,
    html: `<div lang="fr">${escapeOfferHtml(text).replace(/\n/g, "<br>")}</div>` };
}

/** A non-operational SMS never becomes a shorter, materially different experiment. */
export function previewSms(variant: PreviewVariant) {
  return `${hooks[variant]} Aperçu gratuit; activation 350 $ + taxes. Répondez simplement avec le nom de votre entreprise. UNPRO unpro.ca 450-328-6776. ${POSTAL_ADDRESS}. STOP`;
}