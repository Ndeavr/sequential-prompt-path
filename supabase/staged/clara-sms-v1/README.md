# CLARA SMS V1 — staged, not deployed

`claraSmsRouter.ts` is a pure module (no network, no database, no Deno API). It sits outside
`supabase/functions` on purpose: anything under that folder deploys automatically and would
change live inbound traffic. Nothing here runs in production.

Tests: `src/test/clara-sms-v1.test.ts` (in-memory fakes for storage, transport, calendar,
Stripe proof and AI; only the signature algorithm and keyword classifier are the real modules).

## Order of operations

method / content type → Twilio signature → SID shape → keywords (STOP, HELP, START,
auto-reply) → feature flag → atomic SID claim → internal-test, suppression and
outreach-thread guards → conversation → one idempotent outbound per inbound SID.

## Flags (both absent today)

## Entry words (staged only)

Standalone RÉNO/RENO → homeowner, PRO → contractor, RDV → booking identity gate,
CLARA → free conversation; English equivalents: RENOVATE/HOMEOWNER,
CONTRACTOR, APPOINTMENT/BOOKING, CHAT. Case and accents are ignored.
Free text still works. Verified roles, STOP/START/HELP, OTP and outreach guards take priority.
No keyword grants consent, verifies an identity or creates a booking.

Future unpublished CTA template: `Textez RÉNO au [numéro public vérifié]`;
link template: `sms:[numéro E.164 vérifié]?body=R%C3%89NO`.
Do not display it until the existing signed inbound handler is connected to Clara and
the channel is verified functional with separately approved testing.

## Flag values

- `CLARA_SMS_ENABLED` — on only when exactly `true`.
- `CLARA_SMS_DRY_RUN` — stays on unless exactly `false`. In dry-run the reply is recorded
  as evidence and the transport is never called.

## Wiring still to do (each step needs owner approval; none is done)

1. Copy the module to `supabase/functions/_shared/` and call `routeClaraSms` from
   `twilio-inbound` after its existing `sms_messages` insert (that insert is the SID claim),
   only for intents `question`, `positive`, `general`. STOP/HELP/START/auto-reply handling
   stays exactly as it is.
2. Adapters over existing services only — no new CRM, bot, calendar or checkout:
   - suppression: `sms_opt_outs` + `outreach_suppressions` (already written by the webhook);
   - internal tests: `funnel_internal_actors`;
   - outreach thread: prior commercial rows for the number in `sms_messages` / `outreach_replies`;
   - AI: the canonical Clara turn (`alex-qualify-turn`), history through `buildClaraHistory`;
   - activation link: `/entrepreneurs/activation-350`; live proof from the signed Stripe webhook records;
   - reply transport: TwiML `<Message>` in the webhook response (no second API call, so a
     timeout can lose a reply but can never send it twice).
3. Storage is authored in `storage.sql` (conversation + one outbound claim per inbound SID)
   and is NOT applied; the START review reuses `admin_notifications`. Still to design:
   which existing record proves a phone is verified on exactly one account; the short-lived
   handoff link; the calendar port; the private MMS reader.
4. A dry-run pilot on one approved number before any real reply.
