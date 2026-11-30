# Native Réno-Bulles qualification

- Native source remains `public/reno-bulles`; crystal identity, fullscreen, sharing, audio ownership and address gate are preserved.
- Clara asks one question with 2–4 short choices; declared painting location/scope survive subsequent turns. Qualification questions stay visible and their exact text is signed in the Maude ticket.
- `clara-preview` delegates to the existing authenticated `match-lead` with `reno_preview`: property ownership, canonical category, territory, licence, capacity and material gates run before a final question. Preview branches never mutate leads or matches.
- Financing is three-valued: attested true, attested false, unknown. Only active matching rules with `rule_key=financing`, `source=declared`, contractor confirmation and a boolean `payload.has_financing` qualify. Conflicts remain unknown. Prospect snapshots, enrichment booleans, default-false public profile flags and descriptions are not proof.
- Ask the approved financing question only when eligible candidates contain both attested true and false. Oui prefers attested true without changing scores; Pas nécessaire/Non and Peu importe retain canonical order. Empty pools have no winner. Only one winner is exposed.
- The preference is kept in the existing dialogue and, only after a real final winner, in the existing lead qualification/project context. No lead is created per question; final saved matching applies the same ordering.

## Verification

- 63/63 tests pass across five focused Vitest files: reno-bulles-turn, reno-bulles-gateway, reno-financing, attic-match-preview, match-lead-gates.
- Real deployed guest qualification: painting → interior → one room returns respectively 3, 3, 4 choices, with no repeated fact. Three existing-model calls; no TTS, lead, booking or send.
- Mobile native DOM 390px: financing choices, click and transcription dispatcher, persisted preference, empty result; three synthetic previews, zero writes, zero page errors. No real microphone or TTS test.
- Read-only live aggregate: 7 contractors in the strict licence pool; 0 attested financing rules. Thus no real financing question currently qualifies. This count does not imply city/category compatibility.
- Deployed preview OPTIONS 200, empty POST 400 with the normal public transport headers; missing authentication is denied. Automatic compilation is OK; JavaScript syntax and whitespace checks pass.
- No existing founder account is available for an authenticated, owned-property hosted positive test. No account/property was created to bypass that limitation.
- Existing scan reports 28 critical findings outside this change. No security setting, price, payment or outreach setting was changed.
- Frontend publication is authorized and requested; a scheduled publication is not itself proof of the served revision. Production assets must be compared against the committed static files.