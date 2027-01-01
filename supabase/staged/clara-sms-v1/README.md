# CLARA SMS V1 — wired, disabled by default

Router: `supabase/functions/_shared/claraSmsRouter.ts` (pure). Adapters:
`supabase/functions/_shared/claraSmsAdapters.ts`. Called last in the signed `twilio-inbound`
webhook, only for the public line +1 450-328-6776 and only for intents question/positive/general.
STOP/START/HELP, auto-replies, OTP, outreach replies, signature and SID idempotency are unchanged.

Storage (applied 2027-01-01, `drizzle/migrations/0081_clara_sms_storage.sql`, copy in `storage.sql`):
`clara_sms_conversations`, `clara_sms_outbound_claims`, private bucket `clara-sms-media` (5 MB, images).
Rollback: unset `CLARA_SMS_ENABLED`; then, if wanted, drop the two tables and the bucket.

## Flags (secrets of the backend; both absent = off)

- `CLARA_SMS_ENABLED` — on only when exactly `true`.
- `CLARA_SMS_DRY_RUN` — stays on unless exactly `false`. In dry-run the reply is stored in
  `clara_sms_outbound_claims.preview` (status `dry_run`) and nothing is sent.

## What answers, what hands off

- Homeowner text (RÉNO, CLARA, free text): canonical `alex-qualify-turn`, one question at a time.
- Contractor (PRO): business name, then the official `/entrepreneurs/activation-350` link.
- RDV / cancel / reschedule: identity is never verified by SMS yet → sign-in on unpro.ca + human queue.
- Known prospect, outreach thread, suppressed or internal test number: no Clara reply (human queue).
- MMS: first image only, fetched from api.twilio.com with provider auth, redirect allow-list,
  5 MB cap, real file signature, private bucket. Clara acknowledges reception, never claims analysis.
  No antivirus scan exists. Anything else → "no usable photo received".
- Reply transport: TwiML in the webhook response; one reply per inbound SID.

## Entry words

RÉNO/RENO/RENOVATE/HOMEOWNER → homeowner; PRO/CONTRACTOR → contractor; RDV/APPOINTMENT/BOOKING →
identity gate; CLARA/CHAT → free conversation. Case and accents ignored.

Unpublished CTA: `Textez RÉNO au 450-328-6776` — `sms:+14503286776?body=R%C3%89NO`.
Do not display before a real inbound/outbound test is recorded.

Tests: `src/test/clara-sms-v1.test.ts`, `src/test/clara-sms-adapters.test.ts` (fakes only).
