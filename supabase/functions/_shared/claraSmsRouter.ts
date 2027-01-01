/**
 * CLARA SMS V1 — wired into twilio-inbound behind CLARA_SMS_ENABLED (off) and CLARA_SMS_DRY_RUN (on).
 *
 * Pure conversational router for inbound SMS. No Deno API, no network, no database: every
 * side effect goes through an injected port, so the same code runs against fakes in tests
 * and against the canonical services once wiring is approved (see README.md).
 *
 * Order enforced by processTwilioInbound: method/content-type → signature → SID shape →
 * keyword classification (STOP/HELP/START/auto-reply) → feature flag → atomic SID dedupe →
 * suppression / internal-test / outreach-thread guards → conversation.
 */
export type Lang = "fr" | "en";
export type Audience = "homeowner" | "contractor";
export type InboundIntent = "stop" | "help" | "start_request" | "auto_reply" | "question" | "positive" | "general";
export type OutboundStatus = "sent" | "dry_run" | "needs_review" | "failed";

export interface SmsTurn { role: "user" | "assistant"; text: string; at: string }
export type Pending =
  | { kind: "book"; slots: { id: string; label: string }[]; at: string }
  | { kind: "cancel"; at: string };
export interface SmsConversation {
  key: string; phone: string; line: string;
  lang: Lang; langLocked: boolean; audience: Audience | null;
  linkedUserId: string | null; stage: "open" | "contractor_identify" | "contractor_offer_sent";
  pending: Pending | null; facts: Record<string, string>; turns: SmsTurn[];
}

export interface ClaraSmsDeps {
  flags: { enabled: boolean; dryRun: boolean };
  now: () => Date;
  store: {
    /** Atomic first-writer-wins on the provider MessageSid. false = replay or concurrent duplicate. */
    claimInbound(sid: string): Promise<boolean>;
    isSuppressed(phone: string): Promise<boolean>;
    /** Global suppression: SMS, calls and commercial email linked to this number. Idempotent. */
    suppressEverywhere(phone: string, reason: string): Promise<void>;
    queueStartReview(phone: string, sid: string): Promise<void>;
    queueHuman(phone: string, reason: string, sid: string): Promise<void>;
    loadConversation(key: string): Promise<SmsConversation | null>;
    saveConversation(c: SmsConversation): Promise<void>;
    /** Atomic claim of one outbound per inbound SID. false = already claimed: never send again. */
    claimOutbound(key: string): Promise<boolean>;
    settleOutbound(key: string, status: OutboundStatus, preview: string): Promise<void>;
  };
  crm: {
    isInternalTest(phone: string): Promise<boolean>;
    /** A commercial outreach thread exists for this number: replies belong to the human queue. */
    hasOutreachThread(phone: string): Promise<boolean>;
  };
  identity: {
    /** Only a phone verified on exactly one account. Ambiguous or unverified → null. */
    verifiedLink(phone: string): Promise<{ userId: string; role: Audience } | null>;
    /** Existing short-lived secure handoff. null when unavailable. */
    handoffLink(phone: string, lang: Lang, purpose: "booking" | "photo" | "account"): Promise<string | null>;
    /** Web/voice Clara context, read only for a verified link and the same audience. */
    linkedContext(userId: string, audience: Audience): Promise<string | null>;
  };
  ai: { reply(input: { lang: Lang; audience: Audience; history: SmsTurn[]; linkedContext: string | null }): Promise<string> };
  calendar: {
    /** Real free/busy result only; the router offers at most three. */
    slots(userId: string): Promise<{ id: string; label: string }[]>;
    confirm(userId: string, slotId: string): Promise<boolean>;
    cancel(userId: string): Promise<boolean>;
  };
  activation: { link(lang: Lang): string; liveVerified(userId: string): Promise<boolean> };
  /** Optional private media reader (provider auth inside the port). Absent = MMS unsupported. */
  media?: { inspect(index: number): Promise<{ contentType: string; bytes: number } | null>; keep(index: number, conversationKey: string): Promise<boolean> };
  transport: { send(to: string, body: string, idempotencyKey: string): Promise<"sent" | "failed" | "uncertain"> };
}

export interface RouteResult {
  action: string;
  reply: string | null;
  outbound: OutboundStatus | "skipped_duplicate" | "none";
}

export const MMS_MAX_BYTES = 5 * 1024 * 1024;
export const MMS_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
export const SMS_REPLY_MAX = 300;
const PENDING_TTL_MS = 15 * 60 * 1000;
/** Unverified senders get at most this many questions before the account step. */
export const MAX_QUESTIONS = 5;

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’`]/g, "'");


/** Standalone campaign keywords. Exact matching avoids hijacking normal conversation or reserved carrier commands. */
const CAMPAIGN_SERVICES: ReadonlyArray<{ id: string; fr: string; en: string; labelFr: string; labelEn: string }> = [
  { id: "insulation", fr: "ISO", en: "INSULATION", labelFr: "isolation d’entretoit", labelEn: "attic insulation" },
  { id: "painting", fr: "PEINTURE", en: "PAINTING", labelFr: "peinture", labelEn: "painting" },
  { id: "plumbing", fr: "PLOMBERIE", en: "PLUMBING", labelFr: "plomberie", labelEn: "plumbing" },
  { id: "electrical", fr: "ÉLECTRICITÉ", en: "ELECTRICAL", labelFr: "travaux électriques", labelEn: "electrical work" },
  { id: "roofing", fr: "TOITURE", en: "ROOFING", labelFr: "toiture", labelEn: "roofing" },
  { id: "gutters", fr: "GOUTTIÈRES", en: "GUTTERS", labelFr: "gouttières", labelEn: "gutters" },
  { id: "windows", fr: "FENÊTRES", en: "WINDOWS", labelFr: "portes et fenêtres", labelEn: "doors and windows" },
  { id: "heatpump", fr: "THERMOPOMPE", en: "HEAT PUMP", labelFr: "thermopompe", labelEn: "heat pump" },
  { id: "bathroom", fr: "SALLE DE BAIN", en: "BATHROOM", labelFr: "salle de bain", labelEn: "bathroom renovation" },
  { id: "kitchen", fr: "CUISINE", en: "KITCHEN", labelFr: "cuisine", labelEn: "kitchen renovation" },
  { id: "landscaping", fr: "PAYSAGEMENT", en: "LANDSCAPING", labelFr: "paysagement", labelEn: "landscaping" },
  { id: "foundation", fr: "FONDATION", en: "FOUNDATION", labelFr: "fondation", labelEn: "foundation work" },
];
export function campaignService(text: string) {
  const word = fold(text).trim().replace(/[.!?]+$/, "").trim().replace(/\s+/g, " ");
  const service = CAMPAIGN_SERVICES.find((item) => fold(item.fr) === word || fold(item.en) === word);
  return service ? { ...service, lang: (fold(service.en) === word ? "en" : "fr") as Lang } : null;
}

/** Standalone entry words only; free text still uses the existing intent rules. */
export function smsEntry(text: string): "homeowner" | "contractor" | "booking" | "clara" | null {
  const word = fold(text).trim().replace(/[.!?]+$/, "").trim();
  if (["reno", "renovation", "renovate", "homeowner"].includes(word)) return "homeowner";
  if (["pro", "entrepreneur", "contractor"].includes(word)) return "contractor";
  if (["rdv", "rendez-vous", "appointment", "booking", "book"].includes(word)) return "booking";
  if (["clara", "chat", "conversation"].includes(word)) return "clara";
  return null;
}

export function normalizeE164(raw: string): string {
  const d = String(raw ?? "").replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return "";
}
export const maskPhone = (e164: string) => (e164 ? `•••${e164.slice(-4)}` : "");

const EN_HINT = /\b(the|my|need|please|hello|hi|how|what|when|where|roof|leak|appointment|contractor|business|help|thanks|english|i am|i'm|can you|do you)\b/;
const FR_HINT = /\b(le|la|les|mon|ma|mes|bonjour|salut|besoin|merci|toit|fuite|rendez-vous|entrepreneur|entreprise|je|vous|est-ce|francais|svp)\b/;
export function detectLang(text: string): Lang | null {
  const t = fold(text);
  const en = (t.match(new RegExp(EN_HINT, "g")) ?? []).length;
  const fr = (t.match(new RegExp(FR_HINT, "g")) ?? []).length;
  if (en > fr) return "en";
  if (fr > en) return "fr";
  return null;
}
const WANTS_EN = /\b(english please|in english|speak english|en anglais)\b/;
const WANTS_FR = /\b(en francais|french please|in french)\b/;
const CONTRACTOR = /\b(je suis (un |une )?entrepreneur\w*|i am a contractor|i'm a contractor|mon entreprise|ma compagnie|my (business|company)|activer mon profil|activate my profile|plus de contrats|more (contracts|jobs))\b/;
const BOOKING = /\b(rendez-vous|rdv|appointment|book(ing)?|reserver|prendre un rendez|disponibilit\w*|availabilit\w*)\b/;
const CANCEL = /\b(annul\w*|cancel\w*)\b/;
const RESCHEDULE = /\b(report\w*|deplac\w*|reschedul\w*|changer (la date|l'heure))\b/;
const YES = /^\s*(oui|yes|ok|okay|d'accord|daccord|parfait|confirm\w*|je confirme)\s*[!.]*\s*$/;
const OTP_LIKE = /^\s*\d{4,8}\s*$/;
const CARD_LIKE = /(?:\d[ -]?){13,19}/;

const T = {
  fr: {
    fallback: "Je continue ici avec vous. Pouvez-vous préciser votre besoin en une phrase ?",
    otp: "Pour votre sécurité, entrez ce code uniquement dans la page UNPRO où il vous a été demandé. Je ne peux pas le valider par texto.",
    card: "Pour votre sécurité, n’envoyez jamais de renseignements de paiement par texto. Le paiement se fait uniquement sur la page sécurisée UNPRO.",
    noPhoto: "Je n’ai pas reçu de photo utilisable. Pouvez-vous me décrire ce que vous voyez ?",
    photoLink: (u: string) => `Je n’ai pas pu recevoir la photo ici. Vous pouvez la déposer en toute sécurité : ${u}`,
    photoOk: "Photo bien reçue. Où se situe le problème dans la propriété ?",
    needAccount: (u: string | null) => u
      ? `Pour gérer un rendez-vous, confirmez d’abord votre identité ici : ${u}`
      : "Pour gérer un rendez-vous, connectez-vous d’abord à votre compte sur unpro.ca.",
    noSlot: "Je n’ai pas de disponibilité confirmée à vous proposer pour le moment. Je garde votre demande et une personne de l’équipe vous reviendra.",
    propose: (l: string[]) => l.length === 1 ? `Disponibilité vérifiée : ${l[0]}. Répondez OUI pour confirmer ce rendez-vous.` : `Disponibilités vérifiées : ${l.map((x, i) => `${i + 1}) ${x}`).join(" ")}. Répondez par le numéro pour confirmer.`,
    accountFirst: (u: string | null) => u ? `Pour aller plus loin avec votre demande, créez ou ouvrez votre compte ici : ${u}` : "Pour aller plus loin avec votre demande, créez ou ouvrez votre compte sur unpro.ca.",
    booked: (l: string) => `C’est confirmé : ${l}. Vous recevrez les détails dans votre compte UNPRO.`,
    gone: "Cette disponibilité vient d’être prise. Voulez-vous que je vérifie la suivante ?",
    askCancel: "Voulez-vous annuler votre rendez-vous ? Répondez OUI pour confirmer l’annulation.",
    cancelled: "Votre rendez-vous est annulé.",
    cancelFail: "Je n’ai pas trouvé de rendez-vous à annuler dans votre compte.",
    cIdentify: "Avec plaisir. Quel est le nom de votre entreprise ou l’adresse de son site web ?",
    cOffer: (u: string) => `Merci. L’activation est un paiement unique de 350 $ CA + taxes applicables : votre profil et 12 mois de présence IA UNPRO, avec des occasions de jumelage et de rendez-vous exclusifs (aucun volume garanti). Lien officiel sécurisé : ${u}`,
    cActive: "Votre profil est actif. Que souhaitez-vous améliorer en premier ?",
  },
  en: {
    fallback: "I’m still here with you. Could you describe what you need in one sentence?",
    otp: "For your security, enter this code only on the UNPRO page that asked for it. I can’t validate it by text.",
    card: "For your security, never send payment details by text. Payment only happens on the secure UNPRO page.",
    noPhoto: "I didn’t receive a usable photo. Could you describe what you see?",
    photoLink: (u: string) => `I couldn’t receive the photo here. You can upload it securely: ${u}`,
    photoOk: "Photo received. Where is the problem located in the property?",
    needAccount: (u: string | null) => u
      ? `To manage an appointment, please confirm your identity here first: ${u}`
      : "To manage an appointment, please sign in to your account on unpro.ca first.",
    noSlot: "I don’t have a confirmed availability to offer right now. I’m keeping your request and someone from the team will get back to you.",
    propose: (l: string[]) => l.length === 1 ? `Verified availability: ${l[0]}. Reply YES to confirm this appointment.` : `Verified availabilities: ${l.map((x, i) => `${i + 1}) ${x}`).join(" ")}. Reply with the number to confirm.`,
    accountFirst: (u: string | null) => u ? `To go further with your request, create or open your account here: ${u}` : "To go further with your request, create or open your account on unpro.ca.",
    booked: (l: string) => `Confirmed: ${l}. You’ll find the details in your UNPRO account.`,
    gone: "That availability was just taken. Would you like me to check the next one?",
    askCancel: "Do you want to cancel your appointment? Reply YES to confirm the cancellation.",
    cancelled: "Your appointment is cancelled.",
    cancelFail: "I couldn’t find an appointment to cancel in your account.",
    cIdentify: "Gladly. What is your business name or its website address?",
    cOffer: (u: string) => `Thank you. Activation is a one-time payment of CAD 350 + applicable taxes: your profile and 12 months of UNPRO AI presence, with exclusive matching and appointment opportunities (no guaranteed volume). Official secure link: ${u}`,
    cActive: "Your profile is active. What would you like to improve first?",
  },
} as const;

/** AI text is never trusted with prices, time slots or guarantees: those come from ports only. */
export function sanitizeAiReply(raw: string, lang: Lang): string {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!text) return T[lang].fallback;
  const f = fold(text);
  const money = /\$|\bdollars?\b|\bcad\b/.test(f);
  const slot = /\b\d{1,2}\s?(h|:)\s?\d{0,2}\b|\b\d{1,2}\s?(am|pm)\b|\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|monday|tuesday|wednesday|thursday|friday|saturday|sunday|demain|tomorrow)\b/.test(f);
  const promise = /\bgaranti\w*|\bguarantee\w*|https?:\/\//.test(f);
  if (money || slot || promise) return T[lang].fallback;
  if (text.length <= SMS_REPLY_MAX) return text;
  const cut = text.slice(0, SMS_REPLY_MAX);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return end > 80 ? cut.slice(0, end + 1) : T[lang].fallback;
}

async function deliver(deps: ClaraSmsDeps, to: string, body: string, sid: string): Promise<RouteResult["outbound"]> {
  const key = `clara-sms:${sid}`;
  if (!(await deps.store.claimOutbound(key))) return "skipped_duplicate";
  if (deps.flags.dryRun) { await deps.store.settleOutbound(key, "dry_run", body); return "dry_run"; }
  let r: "sent" | "failed" | "uncertain";
  try { r = await deps.transport.send(to, body, key); } catch { r = "uncertain"; }
  // An uncertain provider result is never retried: a human decides.
  const status: OutboundStatus = r === "sent" ? "sent" : r === "failed" ? "failed" : "needs_review";
  await deps.store.settleOutbound(key, status, body);
  return status;
}

export interface InboundMessage { sid: string; from: string; to: string; body: string; numMedia: number; intent: InboundIntent }

/** Conversation step. Caller guarantees: signature valid, keyword handled, SID claimed, flag on. */
export async function routeClaraSms(m: InboundMessage, deps: ClaraSmsDeps): Promise<RouteResult> {
  const phone = normalizeE164(m.from);
  const none = (action: string): RouteResult => ({ action, reply: null, outbound: "none" });
  if (!phone) return none("invalid_sender");
  if (await deps.crm.isInternalTest(phone)) return none("internal_test_excluded");
  if (await deps.store.isSuppressed(phone)) { await deps.store.queueHuman(phone, "suppressed_sender", m.sid); return none("suppressed_no_reply"); }

  const key = `${m.to}|${phone}`;
  const link = await deps.identity.verifiedLink(phone);
  let c = await deps.store.loadConversation(key);
  // A changed or lost identity never inherits the previous holder's context.
  if (c && c.linkedUserId !== (link?.userId ?? null) && c.linkedUserId !== null) c = null;
  if (!c) {
    if (await deps.crm.hasOutreachThread(phone)) { await deps.store.queueHuman(phone, "outreach_reply", m.sid); return none("outreach_reply_human_queue"); }
    c = { key, phone, line: m.to, lang: "fr", langLocked: false, audience: link?.role ?? null, linkedUserId: link?.userId ?? null, stage: "open", pending: null, facts: {}, turns: [] };
  }
  c.linkedUserId = link?.userId ?? null;

  const f = fold(m.body);
  const campaign = link?.role === "contractor" ? null : campaignService(m.body);
  const entry = campaign ? "homeowner" : smsEntry(m.body);
  // Entry words never override a verified role or inherit another role's private context.
  if (entry === "homeowner" || entry === "clara" || entry === "contractor") {
    c.stage = "open";
    c.pending = null;
    if (!link && entry !== "clara") c.audience = entry;
  }
  if (WANTS_EN.test(f)) { c.lang = "en"; c.langLocked = true; }
  else if (WANTS_FR.test(f)) { c.lang = "fr"; c.langLocked = true; }
  else if (!c.langLocked) { const d = campaign?.lang ?? detectLang(m.body); if (d) c.lang = d; }
  const t = T[c.lang];
  const nowIso = deps.now().toISOString();
  const sensitive = CARD_LIKE.test(m.body) || OTP_LIKE.test(m.body);
  c.turns.push({ role: "user", text: sensitive ? "[redacted]" : m.body.slice(0, 1000), at: nowIso });

  let action = "clara_reply";
  let reply: string;
  const pending = c.pending && deps.now().getTime() - Date.parse(c.pending.at) <= PENDING_TTL_MS ? c.pending : null;
  c.pending = null;
  const pick = /^\s*([1-3])\s*[.!]*\s*$/.exec(m.body);
  const chosen = pending?.kind === "book"
    ? (pick ? pending.slots[Number(pick[1]) - 1] : YES.test(f) && pending.slots.length === 1 ? pending.slots[0] : undefined)
    : undefined;

  if (OTP_LIKE.test(m.body)) { action = "otp_refused"; reply = t.otp; }
  else if (CARD_LIKE.test(m.body)) { action = "payment_data_refused"; reply = t.card; }
  else if (m.numMedia > 0) {
    const info = deps.media ? await deps.media.inspect(0).catch(() => null) : null;
    const ok = !!info && MMS_TYPES.includes(info.contentType) && info.bytes > 0 && info.bytes <= MMS_MAX_BYTES;
    if (ok && deps.media && (await deps.media.keep(0, key).catch(() => false))) { action = "mms_received"; reply = t.photoOk; }
    else {
      const u = await deps.identity.handoffLink(phone, c.lang, "photo");
      action = u ? "mms_upload_link" : "mms_not_received";
      reply = u ? t.photoLink(u) : t.noPhoto;
    }
  }
  else if (pending && (pending.kind === "cancel" ? YES.test(f) : !!chosen)) {
    if (!link) { action = "booking_needs_identity"; reply = t.needAccount(await deps.identity.handoffLink(phone, c.lang, "booking")); }
    else if (pending.kind === "cancel") {
      const done = await deps.calendar.cancel(link.userId);
      action = done ? "booking_cancelled" : "booking_cancel_not_found"; reply = done ? t.cancelled : t.cancelFail;
    } else {
      const done = await deps.calendar.confirm(link.userId, chosen!.id);
      action = done ? "booking_confirmed" : "booking_slot_gone"; reply = done ? t.booked(chosen!.label) : t.gone;
    }
  }
  else if (entry === "booking" || CANCEL.test(f) || RESCHEDULE.test(f) || BOOKING.test(f)) {
    if (!link) { action = "booking_needs_identity"; reply = t.needAccount(await deps.identity.handoffLink(phone, c.lang, "booking")); }
    else if (CANCEL.test(f) && !RESCHEDULE.test(f)) { c.pending = { kind: "cancel", at: nowIso }; action = "booking_cancel_confirm_requested"; reply = t.askCancel; }
    else {
      const slots = (await deps.calendar.slots(link.userId)).slice(0, 3);
      if (!slots.length) { await deps.store.queueHuman(phone, "no_availability", m.sid); action = "booking_no_match"; reply = t.noSlot; }
      else { c.pending = { kind: "book", slots, at: nowIso }; action = "booking_confirm_requested"; reply = t.propose(slots.map((x) => x.label)); }
    }
  }
  else if (c.stage === "contractor_identify") {
    c.facts.declared_business = m.body.trim().slice(0, 120);
    const active = link?.role === "contractor" && (await deps.activation.liveVerified(link.userId));
    c.stage = "contractor_offer_sent";
    action = active ? "contractor_already_active" : "contractor_activation_link";
    reply = active ? t.cActive : t.cOffer(deps.activation.link(c.lang));
  }
  else if (!(link && link.role === "homeowner") && (entry === "contractor" || (c.audience !== "contractor" && CONTRACTOR.test(f)))) {
    c.audience = "contractor"; c.stage = "contractor_identify"; action = "contractor_identify"; reply = t.cIdentify;
  }
  else if (!link && c.turns.filter((x) => x.role === "assistant" && x.text.trim().endsWith("?")).length >= MAX_QUESTIONS) {
    // Account creation or sign-in is mandatory before a request goes further.
    await deps.store.queueHuman(phone, "question_limit", m.sid);
    action = "account_required"; reply = t.accountFirst(await deps.identity.handoffLink(phone, c.lang, "account"));
  }
  else if (campaign) {
    c.facts.requested_service = campaign.id;
    action = "campaign_service_qualified";
    reply = c.lang === "fr"
      ? `Bonjour ! Ici Clara. Pour votre projet (${campaign.labelFr}), dans quelle municipalité se situe la propriété ?`
      : `Hi! Clara here. For your ${campaign.labelEn} project, which city is the property in?`;
  }
  else {
    const audience: Audience = c.audience ?? "homeowner";
    c.audience = audience;
    const ctx = link && link.role === audience ? await deps.identity.linkedContext(link.userId, audience).catch(() => null) : null;
    try { reply = sanitizeAiReply(await deps.ai.reply({ lang: c.lang, audience, history: c.turns.slice(-12), linkedContext: ctx }), c.lang); }
    catch { action = "clara_fallback"; reply = t.fallback; }
  }

  c.turns.push({ role: "assistant", text: reply, at: nowIso });
  c.turns = c.turns.slice(-40);
  await deps.store.saveConversation(c);
  return { action, reply, outbound: await deliver(deps, phone, reply, m.sid) };
}

export interface WebhookRequest { method: string; contentType: string; signature: string; params: Record<string, string> }
export interface WebhookConfig {
  publicUrl: string; authToken: string;
  verify(url: string, params: Record<string, string>, header: string, token: string): Promise<boolean>;
  classify(body: string, optOutType?: string): InboundIntent;
}
export interface WebhookResult extends RouteResult { http: number }

/** Full inbound order, mirroring the existing signed webhook, with the conversation last. */
export async function processTwilioInbound(req: WebhookRequest, cfg: WebhookConfig, deps: ClaraSmsDeps): Promise<WebhookResult> {
  const out = (http: number, action: string): WebhookResult => ({ http, action, reply: null, outbound: "none" });
  if (req.method !== "POST") return out(405, "method_not_allowed");
  if (!req.contentType.toLowerCase().startsWith("application/x-www-form-urlencoded")) return out(415, "unsupported_media_type");
  if (!(await cfg.verify(cfg.publicUrl, req.params, req.signature, cfg.authToken))) return out(403, "invalid_signature");
  const sid = req.params.MessageSid ?? req.params.SmsSid ?? "";
  if (!/^(SM|MM)[0-9a-f]{32}$/i.test(sid)) return out(200, "ignored_bad_sid");
  const phone = normalizeE164(req.params.From ?? "");
  const optOut = (req.params.OptOutType ?? "").toUpperCase();
  const intent = cfg.classify(req.params.Body ?? "", optOut);

  // Keywords first, before dedupe, so a provider retry re-applies an opt-out (idempotent).
  // No reply here: the carrier or the existing handler already answers STOP/HELP/START once.
  if (intent === "stop") { if (phone) await deps.store.suppressEverywhere(phone, optOut === "STOP" ? "sms_stop_keyword" : "sms_stop_or_refusal_reply"); return out(200, "opt_out_recorded"); }
  if (intent === "start_request") { if (phone && (await deps.store.claimInbound(sid))) await deps.store.queueStartReview(phone, sid); return out(200, "start_pending_review"); }
  if (intent === "help") return out(200, "help_existing_handler");
  if (intent === "auto_reply") return out(200, "auto_reply_stored_only");

  if (!deps.flags.enabled) return out(200, "clara_sms_disabled");
  if (!(await deps.store.claimInbound(sid))) return out(200, "duplicate_ignored");
  const r = await routeClaraSms({ sid, from: phone, to: req.params.To ?? "", body: req.params.Body ?? "", numMedia: Number(req.params.NumMedia ?? 0) || 0, intent }, deps);
  return { http: 200, ...r };
}

/** Flags are off unless explicitly "true"; dry-run stays on unless explicitly "false". */
export function readClaraSmsFlags(env: (name: string) => string | undefined) {
  return { enabled: env("CLARA_SMS_ENABLED") === "true", dryRun: env("CLARA_SMS_DRY_RUN") !== "false" };
}
