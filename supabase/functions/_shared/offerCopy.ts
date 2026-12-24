/**
 * UNPRO — Miroir serveur de `src/lib/copy/offer350.ts`.
 *
 * SOURCE UNIQUE de la formulation sortante (SMS + courriel).
 * Avant calcul, aucun rendez-vous n'est promis : l'offre de base est le profil
 * + 12 mois de Présence IA sur UNPRO. Seul un devis serveur confirmé avant le
 * paiement peut garantir des rendez-vous, dans la limite de `max_appointments`.
 *
 * INTERDIT dans tout message sortant : « 1 $ », « activation 1 $ »,
 * « 7 jours pour 1 $ ». L'offre d'entrée est la Présence IA 350 $ + taxes par année.
 */

import { AI_ERA_OUTREACH_COPY } from "./masterOutreachCopy.ts";
import { ACTIVATION_DAILY_COPY } from "./activationDaily.ts";

/** Présentation « par jour » de l'activation, identique au site. */
const DAILY = ACTIVATION_DAILY_COPY.fr;
export const OFFER_DAILY_LINE = `${DAILY.headline} : ${DAILY.daily}. ${DAILY.payment} ${DAILY.note}`;

const AI_ERA = AI_ERA_OUTREACH_COPY.fr;

export const OFFER = {
  price_label: "350 $",
  price_cents: 35000,
  /** Plafond de rétrocompatibilité des devis serveur historiques — jamais une
   *  promesse de base : l'offre d'entrée inclut 0 rendez-vous par défaut. */
  max_appointments: 5,
  headline: "Profil UNPRO + 12 mois de Présence IA sur UNPRO — 350 $ + taxes",
  payment_note: "350 $ CA avant taxes. Si les taxes du Québec s’appliquent : TPS 17,50 $ + TVQ 34,91 $ = 402,41 $ CA, payés une fois. Couvre 12 mois; aucun abonnement ni renouvellement automatique. Aucun rendez-vous inclus par défaut.",
  disclaimer:
    "Aucun rendez-vous ni résultat n'est promis. Des rendez-vous ne sont offerts que via un devis séparé confirmé avant paiement.",
  cta: "Activer mon profil — 350 $ + taxes",
} as const;

/**
 * Version de copie suivie par cohorte (metadata.copy_version).
 * v2 (2026-10-01) : aucune affirmation d'audit, aucun prix ni rendez-vous
 * promis — la proposition est calculée par le serveur après les objectifs.
 */
export const COPY_VERSION = "agreement_v2_2026-10-01";

const nm = (b: string, max = 40) => (b || "votre entreprise").trim().slice(0, max);

/** Premier contact SMS — proposition personnalisée, lien direct ajouté par l'appelant. */
export function firstTouchSms(_businessName: string): string {
  return `${AI_ERA.hook} Découvre UNPRO :`;
}

/** Alias historique : même message v2 (plus d'affirmation « nous avons analysé »). */
export function firstTouchScoreSms(businessName: string): string {
  return firstTouchSms(businessName);
}

/** Relance — même proposition, aucune nouvelle offre. */
export function secondTouchSms(_businessName: string): string {
  return `${AI_ERA.mechanism} ${AI_ERA.outcome} Voir UNPRO :`;
}

/** Récupération d'un clic sans suite. */
export function clickRecoverySms(_businessName: string): string {
  return `${AI_ERA.outcome} ${AI_ERA.welcome} Ta proposition UNPRO reste disponible :`;
}

export function emailSubject(_businessName: string): string {
  return AI_ERA.hook;
}

export function escapeOfferHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => {
    const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return entities[c] ?? c;
  });
}

/** Plain text mirrors the base offer; a separate server quote remains separate. */
export function emailText(businessName: string, link: string): string {
  return `Bonjour ${nm(businessName, 80)},\n\n${AI_ERA.hook}\n${AI_ERA.mechanism}\n${AI_ERA.outcome} ${AI_ERA.welcome}\n\n${OFFER_DAILY_LINE}\n\n${OFFER.headline}.\n${OFFER.payment_note}\n${OFFER.disclaimer}\n\n${OFFER.cta} : ${link}\n\nClara d'UNPRO`;
}

export function emailHtml(businessName: string, link: string): string {
  const name = escapeOfferHtml(nm(businessName, 80));
  const safeLink = escapeOfferHtml(link);
  return `
<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#f5f5f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f0;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:16px;padding:24px;max-width:560px;overflow-wrap:anywhere;">
          <tr><td>
            <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px 0;color:#111;">${AI_ERA.hook}</h1>
            <p style="font-size:16px;line-height:1.55;margin:0 0 16px 0;">Bonjour ${name},</p>
            <p style="font-size:16px;line-height:1.55;margin:0 0 16px 0;">${AI_ERA.mechanism} ${AI_ERA.outcome} ${AI_ERA.welcome}</p>
            <p style="font-size:16px;line-height:1.4;margin:0 0 16px 0;"><strong>${DAILY.headline}</strong><br /><strong style="font-size:28px;line-height:1.2;">${DAILY.daily}</strong><br /><strong>${DAILY.payment}</strong><br /><span style="font-size:13px;color:#444;">${DAILY.note}</span></p>
            <p style="font-size:16px;line-height:1.55;margin:0 0 16px 0;">${OFFER.headline}. ${OFFER.payment_note}</p>
            <p style="font-size:14px;line-height:1.55;margin:0 0 24px 0;color:#444;">Aucun rendez-vous n'est inclus par défaut ni garanti. Des rendez-vous ne sont offerts que par une entente distincte, au prix confirmé avant tout paiement.</p>
            <p style="margin:0 0 24px 0;">
              <a href="${safeLink}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:600;font-size:16px;">${OFFER.cta}</a>
            </p>
            <p style="font-size:13px;line-height:1.5;color:#666;margin:0 0 12px 0;">Ou copiez ce lien :<br /><a href="${safeLink}" style="color:#666;">${safeLink}</a></p>
          </td></tr>
        </table>
        <p style="font-size:12px;color:#777;margin:16px 0 0 0;">Clara d'UNPRO — plateforme d'intelligence résidentielle québécoise · unpro.ca</p>
      </td></tr>
    </table>
  </body>
</html>`;
}

// ─── Founder offer (local services & professionals) — 12 mois gratuits ───
// Outreach templates ONLY; nothing here sends. All CASL / opt-out /
// frequency gates stay in the canonical send workers.
export const FOUNDER_OFFER = {
  headline: "12 mois gratuitement — membre fondateur UNPRO",
  renewal_note:
    "Après 12 mois gratuits : 350 $/an, uniquement avec votre consentement. Aucun frais par mise en relation pendant le membership.",
  conditions:
    "Offre de lancement réservée aux premiers membres admissibles de chaque ville. Certaines conditions s'appliquent.",
} as const;

/** SMS first-touch for Founder-eligible prospects (services/professionnels). */
export function founderFirstTouchSms(businessName: string): string {
  const name = (businessName || "votre entreprise").trim().slice(0, 40);
  return (
    `${name} : UNPRO ouvre son offre de lancement dans votre ville. ` +
    `Les premiers membres fondateurs admissibles obtiennent 12 mois gratuitement (valeur 350 $/an). Vérifiez votre admissibilité :`
  );
}

export function founderEmailSubject(businessName: string): string {
  return `${businessName} — membre fondateur UNPRO : 12 mois offerts dans votre ville`;
}

export function founderEmailHtml(businessName: string, link: string): string {
  const safe = businessName.replace(/[<>&"]/g, "");
  return `<!doctype html>
<html lang="fr"><body style="margin:0;padding:0;background:#f7f7f8;font-family:-apple-system,Segoe UI,Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;padding:32px;">
      <tr><td>
        <p style="font-size:13px;color:#666;margin:0 0 8px 0;">UNPRO · Offre de lancement</p>
        <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px 0;color:#111;">${safe} : devenez membre fondateur de votre ville</h1>
        <p style="font-size:15px;line-height:1.6;margin:0 0 16px 0;color:#333;">Soyez parmi les 10 premiers membres UNPRO de votre ville et profitez de <strong>12 mois gratuitement</strong>. UNPRO vous recommande aux propriétaires au bon moment — sans frais par mise en relation pendant votre membership.</p>
        <p style="font-size:15px;line-height:1.6;margin:0 0 24px 0;color:#333;">${FOUNDER_OFFER.renewal_note}</p>
        <p style="margin:0 0 24px 0;">
          <a href="${link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:600;font-size:16px;">Réserver ma place gratuitement</a>
        </p>
        <p style="font-size:12px;line-height:1.5;color:#999;margin:0;">${FOUNDER_OFFER.conditions}</p>
      </td></tr>
    </table>
    <p style="font-size:12px;color:#999;margin:16px 0 0 0;">UNPRO — plateforme d'intelligence résidentielle québécoise · unpro.ca</p>
  </td></tr></table>
</body></html>`;
}


// ─── Offre « 1 an gratuit » — entreprises de services résidentiels locaux ───
// Aucune rareté n'est écrite sans capacité réelle : `remaining` provient
// toujours de `public.local_service_offer_status` (calcul serveur).

export interface FreeYearContext {
  businessName: string;
  city: string;
  categoryName: string;
  link: string;
  remaining: number;
  cap: number;
  firstName?: string | null;
}

/**
 * SMS premier contact — offre 12 mois gratuits.
 * Personnalisation uniquement à partir de faits vérifiés (entreprise, service,
 * ville). Aucune rareté chiffrée sans capacité calculée en base.
 */
export function localServiceFreeYearSms(ctx: FreeYearContext): string {
  const who = (ctx.firstName || ctx.businessName || "votre entreprise").trim().slice(0, 40);
  const service = (ctx.categoryName || "").trim().toLowerCase();
  const found = service && ctx.city
    ? `J'ai trouvé votre service de ${service} à ${ctx.city}.`
    : ctx.city
    ? `J'ai trouvé ${who} à ${ctx.city}.`
    : `J'ai trouvé ${who}.`;
  const scarcity = ctx.remaining > 0
    ? `Nous offrons 12 mois gratuits aux ${ctx.cap} premières entreprises de services admissibles de la ville (${ctx.remaining} place${ctx.remaining > 1 ? "s" : ""} restante${ctx.remaining > 1 ? "s" : ""})`
    : "Nous offrons 12 mois gratuits aux premières entreprises de services admissibles de la ville";
  return (
    `Bonjour ${who} 👋 ${found} UNPRO aide les propriétaires à trouver et réserver des services locaux au bon moment. ` +
    `${scarcity} — aucune carte de crédit. Activer :`
  );
}


export function localServiceFreeYearEmailSubject(ctx: FreeYearContext): string {
  return `${ctx.businessName} — ${ctx.categoryName} à ${ctx.city} : votre fiche UNPRO est prête`;
}

export function localServiceFreeYearEmailHtml(ctx: FreeYearContext): string {
  const safe = (v: string) => v.replace(/[<>&"]/g, "");
  const scarcity = ctx.remaining > 0
    ? `L'inscription est gratuite pendant 1 an pour les ${ctx.cap} premières entreprises de la catégorie dans la ville. Il reste ${ctx.remaining} place${ctx.remaining > 1 ? "s" : ""}.`
    : "Vous pouvez réclamer gratuitement votre fiche et être inscrit à la prochaine ouverture de places.";
  return `<!doctype html>
<html lang="fr"><body style="margin:0;padding:0;background:#f7f7f8;font-family:-apple-system,Segoe UI,Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;padding:32px;">
      <tr><td>
        <p style="font-size:13px;color:#666;margin:0 0 8px 0;">UNPRO · ${safe(ctx.categoryName)} — ${safe(ctx.city)}</p>
        <h1 style="font-size:22px;line-height:1.3;margin:0 0 16px 0;color:#111;">Bonjour ${safe(ctx.firstName || ctx.businessName)},</h1>
        <p style="font-size:15px;line-height:1.6;margin:0 0 16px 0;color:#333;">UNPRO ouvre actuellement ${safe(ctx.categoryName.toLowerCase())} à ${safe(ctx.city)}. ${scarcity}</p>
        <p style="font-size:15px;line-height:1.6;margin:0 0 24px 0;color:#333;">Nous avons préparé la fiche de <strong>${safe(ctx.businessName)}</strong> à partir de sources publiques. Vous pouvez la vérifier, la corriger et la réclamer gratuitement.</p>
        <p style="margin:0 0 24px 0;">
          <a href="${ctx.link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:600;font-size:16px;">Réclamer gratuitement ma fiche</a>
        </p>
        <p style="font-size:12px;line-height:1.5;color:#999;margin:0;">Aucun paiement, aucun renouvellement automatique. Répondez STOP pour ne plus recevoir nos messages.</p>
      </td></tr>
    </table>
    <p style="font-size:12px;color:#999;margin:16px 0 0 0;">UNPRO — plateforme d'intelligence résidentielle québécoise · unpro.ca</p>
  </td></tr></table>
</body></html>`;
}
