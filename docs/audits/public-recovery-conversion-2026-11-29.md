# Public recovery conversion — 2026-11-29

## Scope

One bilingual conversion view replaces the existing missing-page, placeholder and public availability fallbacks. Réno-Bulles, maintenance and unavailable aliases reuse it. Private routes and authentication refusals keep their own error handling. Pricing, promotions, Stripe, outreach switches and senders are unchanged.

The existing form register and processor are extended with `capture_launch_notification`: first name/email only, explicit one-notification consent, server validation, allowed origins, hashed-IP rate check, server-derived primary-key dedupe and persisted reference readback. The new record status is not eligible for generic form retries; direct generic processing returns 409. No messages are sent and no new provider, table, migration or cron is introduced.

Signup reuses `/signup`, with a tab-local 30-minute prefill. The declared first name accompanies the matching email only, through the existing authentication flow. Personal details never appear in the signup URL or recovery source; unknown/dynamic paths become `/404` or `/en/404`.

## Changed files

- `src/components/fallback-pages/PublicRecoveryConversion.tsx`
- `src/components/fallback-pages/FallbackLandingTemplateUNPRO.tsx`
- `src/lib/forms/launchNotification.ts`
- `src/pages/NotFound.tsx`
- `src/pages/FallbackRoutePage.tsx`
- `src/pages/PageSafeFallbackRedirect.tsx`
- `src/pages/PlaceholderPage.tsx`
- `src/pages/affiliate/PageAffiliateEntry.tsx`
- `src/components/errors/AppErrorBoundary.tsx`
- `src/pages/LoginPageUnpro.tsx`
- `src/components/auth/LoginMagicLinkForm.tsx`
- `supabase/functions/process-form-submission/launchNotification.ts`
- `supabase/functions/process-form-submission/index.ts`
- `src/test/public-recovery-conversion.test.ts`
- `src/test/launch-notification-handler.test.ts`
- `src/components/auth/__tests__/LoginMagicLinkForm.failclosed.test.tsx`
- `roadmap.md`
- This audit.

## Verification and limitations

- Five targeted files executed: 45/45 tests passed, including consent/privacy/auth/dedupe/receipt, generic processor refusal and existing signup/affiliate regressions. Existing React Router future-flag warnings remain.
- Automatic preview compilation: build OK. No manual production build or typecheck invoked.
- Mobile browser, 384 × 714: FR/EN Réno-Bulles, maintenance, unavailable and missing dynamic routes render the shared view; no horizontal overflow; `noindex, follow`; no redirect disguises missing content. Free signup is privately prefilled. No request leaves without checked consent.
- Real hosted capture attempt receives 400 (`submission_id required`): the deployed processor still lacks the new action. The UI retains entered details and displays a refusal, not success. No hosted capture is claimed.
- Public non-auth render failure tested outside providers: shared recovery view appears. Structured and textual 401/403 errors are excluded by focused tests.
- Lovable hosting returns HTTP 200 for browser SPA navigation to unknown routes. React cannot change the original response to 404/503; no unsupported hosting configuration or false HTTP-status claim is introduced. Existing server/API status codes and authentication errors are untouched.
- No frontend publication or manual function deployment performed. Release needs authorization for the single existing `process-form-submission` function, then hosted persisted capture/readback and frontend publication. One-notification dispatch remains a future, consent-scoped operation; this patch does not authorize sending.