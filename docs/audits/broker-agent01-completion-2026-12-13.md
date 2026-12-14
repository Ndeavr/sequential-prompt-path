# Broker intake completion — 2026-12-13

## Problem

The Clara broker interface referenced fields and activation logic that were not present in the active database. The entry route also required the homeowner role, preventing guest intake. Voice was text-only and the homeowner's reference-broker preference was missing.

## Repair

- Keep the existing intake and ask one relevant question at a time in French or English. Restore owned saved answers and the current tab's draft; isolate accounts and preserve answers through recoverable failures.
- Make the Clara intake reachable by guests, with authentication required for saving. Broker dashboard routes still require authentication; database ownership remains authoritative.
- Reuse the existing Maude transport with signed tickets for fixed question keys. Raw personal answers are not accepted as text to synthesize through the new route. Ignore late recognition/transcription responses after the question or account changes.
- Save first, then activate AGENT01 through the server. Show saved, pending verification, active, already used and failed states distinctly.
- Add the administrator's OACIQ verification queue at `/admin/brokers`, with official evidence, an explicit review confirmation and an exact profile-version check.
- Add the private reference-broker card to the existing homeowner account screens, with an unchecked consent control and a withdrawal action.

## Release boundary

The schema change is staged in `supabase/staged/broker-agent01`. It must be applied through the managed workflow with its atomic preflight and recorded in managed migration history. The rollback is limited to unused features and refuses to erase evidence.

Source integration, local tests, managed schema application, edge deployment and frontend publication are separate milestones. This document alone certifies none of the remote milestones. No global frontend publication is included in this repair.

## Validation scope

83 focused tests passed: 25 PostgreSQL/PGlite tests for the migration and guarded rollback, plus 58 component/service/gateway tests for intake/recovery, the fixed-key Maude route, late voice replies, administrator verification and explicit reference-broker consent. All records and providers are synthetic. No test verifies a real licence, creates a real activation, contacts a customer or charges a card.

Whole-app TypeScript checking against `tsconfig.app.json`, production bundling and the existing critical lint gate passed. The repository's root `tsc --noEmit` command does not check that application project by itself.

Mobile real-DOM smoke is provided in `scripts/audit/broker_intake_smoke.mjs`. The local environment's Chromium launcher had no browser binary, and its browser download was rejected by the network. This browser check remains pending in an environment with an installed browser; component tests do not replace it.
