# Broker intake, AGENT01 and private reference broker

This directory stages a managed database migration. Its presence in Git is not evidence that the schema has been applied.

## Apply

1. Verify the existing Lovable project and its current backend through the connected management tools. Verify the metadata-only backup checksum recorded in `preflight.sql` without copying private metadata into the repository.
2. Through Lovable's managed migration workflow, create the next migration from **the complete `preflight.sql`, immediately followed by the complete `migration.sql`**. Execute both in one transaction, preserving every guard. Do not run DDL through a raw database-query tool or manually invent the migration journal entry.
3. Stop on an unexpected role, occupied broker table, existing feature object, schema drift, lock timeout or SQL failure. Re-inspect the observed state; never remove a failed guard to proceed.
4. Regenerate the managed database schema/types and verify the new functions, grants, policies and indexes with read-only metadata. Keep the exact applied migration in the managed history.
5. Verify the existing `reno-bulles-gateway` serves the fixed-key `broker-intake-prompt` route. Global frontend publication is a separate release action.

The migration does not send messages, create Stripe objects, activate a real broker, verify a real licence or share a homeowner's property. Those actions are not migration checks.

## Behavior

- Reuses `broker_profiles`, `profiles`, `promo_codes`, `promo_code_redemptions` and `system_audit_logs`.
- Saves raw broker answers under owner-only access. Cross-account matching reads a bounded projection of verified brokers.
- Declared licence formatting is separate from administrator verification. A decision must reference the exact observed profile version, licence, official OACIQ source and a review note.
- A changed licence, professional name or agency invalidates verification.
- AGENT01 grants exactly 12 calendar months after verified activation, without a card, automatic paid renewal or paid-revenue record. Immutable redemption receipts and unique indexes prevent a second grant by the same account or normalized licence, including deletion/recreation of the broker profile.
- The reference broker is an explicit, revocable private account preference. It grants no property, document or contact access and sends no notification.

## Verification

`src/test/broker-agent01-db.test.ts` runs the staged SQL against a synthetic PostgreSQL/PGlite baseline with real anonymous, authenticated and service roles. It covers ownership/RLS, forbidden field changes, verification, stale review, promotion replay, receipt durability, private reference consent and unchanged commercial ledgers. These are single-session tests; the concurrency design additionally relies on row locks and unique indexes.

The existing intake, shared voice hook, gateway, admin verification and reference-broker components have focused unit/component tests. `scripts/audit/broker_intake_smoke.mjs` exercises the existing route with completely intercepted remote services at mobile and desktop widths. It requires an installed Playwright Chromium binary or `CHROMIUM_EXECUTABLE_PATH`.

## Rollback

`rollback-before-use.sql` is a transaction for an **unused** feature only. It refuses to remove saved answers, verification, activation receipts, reference consent history, audit evidence or an externally referenced/modified AGENT01 offer. It restores only the legacy policy and grants changed by this migration. The `private` schema is removed only when empty; unrelated objects are preserved and `CASCADE` is never used.

Once the feature has been used, retain the evidence and prepare a forward correction instead. Do not execute this rollback automatically.
