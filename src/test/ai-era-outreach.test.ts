// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  AI_ERA_OUTREACH_COPY,
  MASTER_EMAIL_SEQUENCES,
  MASTER_SMS_SEQUENCES,
  type OutreachLanguage,
} from "../../supabase/functions/_shared/masterOutreachCopy";
import {
  emailHtml,
  emailText,
  firstTouchScoreSms,
  OFFER,
} from "../../supabase/functions/_shared/offerCopy";
import { smsWithLink } from "../../supabase/functions/_shared/outreachLink";
import { validateSmsBody } from "../../supabase/functions/_shared/smsGreeting";

const FORBIDDEN_PLACEMENT = /(?:partenariat officiel|partenaire officiel|official (?:partner|partnership)|(?:guaranteed|garanti[es]?).{0,50}(?:ChatGPT|OpenAI|placement|classement|ranking)|(?:ChatGPT|OpenAI).{0,50}(?:guaranteed|garanti[es]?))/i;
const SYNTHETIC_LINK = "https://unpro.ca/unpro/audit/synthetic-token";

describe("future AI-era outreach templates", () => {
  it.each(["fr", "en"] as OutreachLanguage[])("keeps the dual CTA and truthful positioning in %s", (language) => {
    const ctx = {
      first_name: "Test",
      business_name: "Entreprise synthétique",
      slug: "synthetic",
      language,
    } as const;

    for (const render of Object.values(MASTER_EMAIL_SEQUENCES)) {
      const message = render(ctx);
      expect(message.html).toContain('href="https://unpro.ca/pro/synthetic?');
      expect(message.html).toMatch(language === "fr" ? /répondez.{0,80}\bOUI\b/i : /reply.{0,80}\bOUI\b/i);
      expect(message.subject).not.toMatch(FORBIDDEN_PLACEMENT);
      expect(message.html).not.toMatch(FORBIDDEN_PLACEMENT);
    }

    for (const render of Object.values(MASTER_SMS_SEQUENCES)) {
      const message = render(ctx).body;
      expect(message).toContain("https://unpro.ca/pro/synthetic?");
      expect(message).toMatch(language === "fr" ? /répon\w*.{0,40}\bOUI\b/i : /reply.{0,40}\bOUI\b/i);
      expect(message).not.toMatch(FORBIDDEN_PLACEMENT);
    }
  });

  it("keeps the canonical offer, price disclosures, CTA and activation link intact", () => {
    for (const rendered of [
      emailText("Entreprise synthétique", SYNTHETIC_LINK),
      emailHtml("Entreprise synthétique", SYNTHETIC_LINK),
    ]) {
      expect(rendered).toContain(AI_ERA_OUTREACH_COPY.fr.hook);
      expect(rendered).toContain(OFFER.headline);
      expect(rendered).toContain(OFFER.payment_note);
      expect(rendered).toContain(OFFER.cta);
      expect(rendered).toContain(SYNTHETIC_LINK);
      expect(rendered).not.toMatch(FORBIDDEN_PLACEMENT);
    }
    expect(emailText("Entreprise synthétique", SYNTHETIC_LINK)).toContain(OFFER.disclaimer);
    expect(emailHtml("Entreprise synthétique", SYNTHETIC_LINK)).toContain("Aucun rendez-vous n'est inclus par défaut ni garanti.");
  });

  it("keeps first-touch SMS opt-out and commercial validation after the copy change", () => {
    const body = smsWithLink(firstTouchScoreSms("Entreprise synthétique"), SYNTHETIC_LINK);
    expect(body).toContain(AI_ERA_OUTREACH_COPY.fr.hook);
    expect(body).toContain(SYNTHETIC_LINK);
    expect(body).toContain("Répondez STOP pour ne plus recevoir de messages.");
    expect(body).not.toMatch(FORBIDDEN_PLACEMENT);
    expect(validateSmsBody(body, { commercial: true })).toEqual({ ok: true, issues: [] });
  });
});
