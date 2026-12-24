// PROTECTED — Master outreach copy (AI Visibility narrative).
// Every email/SMS in this file follows the mandatory dual-CTA rule:
//   1. tracked CTA (a unpro.ca URL that the dispatcher will wrap through /r/{id})
//   2. reply CTA ("Répondez … OUI" / "Reply … YES / OUI")
// Do NOT remove either path. The validator will block the send otherwise.
// These functions only render future drafts; they never update existing messages.

import { sparseSafeGreeting, type IdentityStatus } from "./sparseLead.ts";

const PUBLIC_BASE = "https://unpro.ca";

export const AI_ERA_OUTREACH_COPY = {
  fr: {
    hook: "Tes prochains clients utilisent déjà ChatGPT. Et ton entreprise?",
    mechanism: "UNPRO aide ton entreprise à se faire découvrir à l’ère de l’IA. Clara qualifie les besoins et réserve des rendez-vous exclusifs.",
    outcome: "Les bons clients, au bon moment, directement dans ton agenda.",
    welcome: "Bienvenue dans l’ère de l’IA.",
  },
  en: {
    hook: "Your next customers already use ChatGPT. What about your business?",
    mechanism: "UNPRO helps your business get discovered in the age of AI. Clara qualifies customer needs and books exclusive appointments.",
    outcome: "The right customers, at the right time, directly in your calendar.",
    welcome: "Welcome to the age of AI.",
  },
} as const;

export type OutreachLanguage = keyof typeof AI_ERA_OUTREACH_COPY;

export type OutreachContext = {
  first_name?: string | null;
  business_name?: string | null;
  slug?: string | null;
  prospect_id?: string | null;
  utm_campaign?: string | null;
  language?: OutreachLanguage | null;
  /**
   * Sparse leads (person name + phone only) must be addressed by first name and
   * must never be told we know their business.
   */
  identity_status?: IdentityStatus | null;
};

function landing(ctx: OutreachContext, campaign: string): string {
  const id = ctx.slug || ctx.prospect_id || "";
  const utm = `utm_source=outreach&utm_medium=${campaign.includes("sms") ? "sms" : "email"}&utm_campaign=${campaign}`;
  return `${PUBLIC_BASE}/pro/${id}?${utm}`;
}

function language(ctx: OutreachContext): OutreachLanguage {
  return ctx.language === "en" ? "en" : "fr";
}

function copy(ctx: OutreachContext) {
  return AI_ERA_OUTREACH_COPY[language(ctx)];
}

function greeting(ctx: OutreachContext): string {
  if (language(ctx) === "en") {
    const name = (ctx.first_name || "").trim();
    return name ? `Hello ${name},` : "Hello,";
  }
  return sparseSafeGreeting(ctx.first_name);
}

// ─────────────────────────────────────────────────────────────────────────────
// EMAILS
// ─────────────────────────────────────────────────────────────────────────────

export type EmailCopy = { subject: string; html: string };

function emailShell(body: string, ctaUrl: string, lang: OutreachLanguage = "fr"): string {
  const en = lang === "en";
  return `
<div style="font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;color:#0F172A;line-height:1.65;font-size:15px;max-width:560px;margin:0 auto;padding:32px 24px;">
  ${body}
  <div style="text-align:center;margin:28px 0;">
    <a href="${ctaUrl}" style="background:#0F172A;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 28px;border-radius:10px;display:inline-block;">
      ${en ? "View my AI overview →" : "Voir mon aperçu IA →"}
    </a>
  </div>
  <p style="font-size:14px;color:#374151;margin:20px 0 0;">
    ${en
      ? "Or simply reply <strong>YES / OUI</strong> to this message — we will send you your overview for free."
      : "Ou répondez <strong>OUI</strong> à ce message — nous vous enverrons votre aperçu gratuitement."}
  </p>
  <p style="font-size:12px;color:#9CA3AF;margin:32px 0 0;">${en ? "The UNPRO team" : "L'équipe UNPRO"}</p>
</div>`.trim();
}

export function masterEmail1(ctx: OutreachContext): EmailCopy {
  const lang = language(ctx);
  const c = copy(ctx);
  const cta = landing(ctx, "ai_visibility_email_1");
  const body = lang === "en"
    ? `
<p>${greeting(ctx)}</p>
<p><strong>${c.hook}</strong></p>
<p>${c.mechanism}</p>
<p>${c.outcome} ${c.welcome}</p>
<p>${ctx.business_name ? `<strong>${ctx.business_name}</strong> has been selected` : "You have been selected"} for a free overview.</p>`.trim()
    : `
<p>${greeting(ctx)}</p>
<p><strong>${c.hook}</strong></p>
<p>${c.mechanism}</p>
<p>${c.outcome} ${c.welcome}</p>
<p>${ctx.business_name ? `<strong>${ctx.business_name}</strong> a été sélectionnée` : "Vous avez été sélectionné"} pour un aperçu gratuit.</p>`.trim();
  return { subject: c.hook, html: emailShell(body, cta, lang) };
}

export function masterEmailFollowup3d(ctx: OutreachContext): EmailCopy {
  const lang = language(ctx);
  const c = copy(ctx);
  const cta = landing(ctx, "ai_visibility_email_followup_3d");
  const body = lang === "en"
    ? `
<p>${greeting(ctx)}</p>
<p>${c.hook}</p>
<p>${c.mechanism}</p>
<p>${c.outcome}</p>`.trim()
    : `
<p>${greeting(ctx)}</p>
<p>${c.hook}</p>
<p>${c.mechanism}</p>
<p>${c.outcome}</p>`.trim();
  return { subject: c.hook, html: emailShell(body, cta, lang) };
}

export function masterEmailFollowup7d(ctx: OutreachContext): EmailCopy {
  const lang = language(ctx);
  const c = copy(ctx);
  const cta = landing(ctx, "ai_visibility_email_followup_7d");
  const body = lang === "en"
    ? `
<p>${greeting(ctx)}</p>
<p>${c.outcome} ${c.welcome}</p>
<p>${c.mechanism}</p>
<p>Your free UNPRO overview is the next step for ${ctx.business_name ? `<strong>${ctx.business_name}</strong>` : "your business"}.</p>`.trim()
    : `
<p>${greeting(ctx)}</p>
<p>${c.outcome} ${c.welcome}</p>
<p>${c.mechanism}</p>
<p>Ton aperçu UNPRO gratuit est la prochaine étape pour ${ctx.business_name ? `<strong>${ctx.business_name}</strong>` : "ton entreprise"}.</p>`.trim();
  return {
    subject: lang === "en" ? c.outcome : "Les bons clients, au bon moment.",
    html: emailShell(body, cta, lang),
  };
}

export const MASTER_EMAIL_SEQUENCES: Record<string, (ctx: OutreachContext) => EmailCopy> = {
  master_email_1: masterEmail1,
  master_email_followup_3d: masterEmailFollowup3d,
  master_email_followup_7d: masterEmailFollowup7d,
};

// ─────────────────────────────────────────────────────────────────────────────
// SMS
// ─────────────────────────────────────────────────────────────────────────────

export type SmsCopy = { body: string };

export function masterSms1(ctx: OutreachContext): SmsCopy {
  const lang = language(ctx);
  const c = copy(ctx);
  const cta = landing(ctx, "ai_visibility_sms_1");
  return {
    body: lang === "en"
      ? `${c.hook}\n${c.mechanism}\nReply YES / OUI or view your overview: ${cta}`
      : `${c.hook}\n${c.mechanism}\nRépondez OUI ou consultez : ${cta}`,
  };
}

export function masterSms2(ctx: OutreachContext): SmsCopy {
  const lang = language(ctx);
  const c = copy(ctx);
  const cta = landing(ctx, "ai_visibility_sms_2");
  return {
    body: lang === "en"
      ? `${c.outcome} ${c.welcome}\nView your UNPRO overview: ${cta}\nReply YES / OUI to receive it.`
      : `${c.outcome} ${c.welcome}\nVoir ton aperçu UNPRO : ${cta}\nRéponds OUI pour le recevoir.`,
  };
}

export function masterSms3(ctx: OutreachContext): SmsCopy {
  const lang = language(ctx);
  const c = copy(ctx);
  const cta = landing(ctx, "ai_visibility_sms_3");
  return {
    body: lang === "en"
      ? `Final follow-up.\n${c.hook}\nView your UNPRO overview: ${cta}\nOr reply YES / OUI.`
      : `Dernier suivi.\n${c.hook}\nVoir ton aperçu UNPRO : ${cta}\nOu réponds OUI.`,
  };
}

export const MASTER_SMS_SEQUENCES: Record<string, (ctx: OutreachContext) => SmsCopy> = {
  master_sms_1: masterSms1,
  master_sms_2: masterSms2,
  master_sms_3: masterSms3,
};
