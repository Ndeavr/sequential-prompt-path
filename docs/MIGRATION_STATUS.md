# Supabase migration safety handoff

_This repository is public. Detailed migration state must remain in a local untracked file at `.codex-private/MIGRATION_STATUS.md`._

## Public status

No remote-write status can be inferred from this file.

Before continuing a restore, migration, or production-data task, retrieve the latest authorized context from the active/resumed Codex conversation or the local private handoff file, then independently revalidate it.

The default state is:

`NO_REMOTE_WRITE`

until every required guard passes in the same authenticated session that will perform the operation.

## Required guards

- Confirm the exact destination project and environment.
- Confirm the source/legacy project cannot be modified by the operation.
- Confirm the expected target state and explain any existing objects.
- Verify backup integrity without exposing its contents.
- Verify the actual database role and required permissions.
- Keep outbound email, SMS, calls, queues, webhooks, and cron jobs disabled.
- Scan and neutralize credentials, API keys, tokens, and signed URLs in a sanitized working copy.
- Preserve the original backup unchanged and outside Git.
- Stop on the first target mismatch, permission failure, or unexpected SQL error.
- Never weaken a guard merely to make the restore run.
- Record only sanitized errors and counts.

## Unambiguous status markers

Use these markers in the private handoff and sanitized logs:

- `PREFLIGHT_PASSED_READONLY`
- `RESTORE_STARTED`
- `FINAL_SUCCESS`
- `FINAL_STOP_<REASON>`
- `NO_REMOTE_WRITE`

A successful connection, an audit, a prepared script, or a monitoring heartbeat is not evidence that restoration started.

## Private handoff template

Keep the following fields in `.codex-private/MIGRATION_STATUS.md`:

- timestamp and operator/session;
- authorized scope;
- non-secret source and destination identifiers;
- backup filename, size, and checksum;
- tool versions;
- verified target state;
- approved sanitization categories and affected counts;
- automation/cron quarantine state;
- last command stage and sanitized result;
- whether any remote write occurred;
- next safe action;
- approvals still required.

Never include passwords, connection strings, secret values, raw personal records, Auth hashes, or signed URLs.

## Production backend reference (verified 2026-09-29)

- Confirmed production backend ref: `clmaqdnphbndvmmqvpff` (Lovable Cloud).
- Evidence: live bundle on unpro.ca (`/assets/index-Cudg281m.js`) targets `clmaqdnphbndvmmqvpff.supabase.co`; `.env` and `supabase/config.toml` match; edge function `twilio-auth-audit` answered from this project; runtime DB reachable.
- Refs `uspqjllklgqtfoyodkjx` and `mfffwgzmyswsanmxeahn` come from older CLI/restoration contexts. They are NOT validated production targets. Never write, restore, or send from them.
- Twilio (2026-09-29 22:14 UTC, GET-only audit, no SMS): account active (Full), sender +1 450 328-6776 owned with SMS capability, Messaging and Verify services OK. The 20003 failures of 2026-09-24 are no longer reproduced.
- Outreach master switch `system_flags.OUTREACH_ENABLED` remains `false`. Reason: cron job 142 (`acquisition-queue-worker`, every 15 min) would resume daily sending (cap 25/channel/day, recurring), and no existing mechanism limits resumption to a single batch. Resume only on explicit founder request inside the SMS window, then switch back off after the batch.

## Contact-cap correction (2026-12-06)

The founder abolished the internal daily/monthly contact ceiling. Canonical email/SMS reservations retain atomic locks, duplicate refusals and existing access grants; no provider allowance is inferred from an absent internal cap. Historical safety switches, consent requirements and sender ownership remain unchanged. Rollback uses the privately retained, checksum-verified original function definitions, applied only through the managed migration workflow.

## Current new-company policy (2026-12-08)

The founder superseded the Dec-6 policy with 100 unique new companies per Toronto day across email and SMS combined, followups separate. Managed migrations 0064/0065 add a common company-level reservation guard with pre-ledger contact/refusal checks and preserves the legacy settings, existing access rules, histories, consent and disabled SMS switch. The prior function definitions were reproduced in isolated PostgreSQL and matched both live preflight fingerprints before the write. Provider limits remain unverified; SMS operational release remains blocked. PR293's competing 0064/25-ceiling change must not be merged without reconciliation. Private rollback evidence remains outside Git.
