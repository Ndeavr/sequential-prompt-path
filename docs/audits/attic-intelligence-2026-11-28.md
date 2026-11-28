# UNPRO attic intelligence — implementation and validation

## Status

Implemented in the existing project and available in preview. Only `match-lead` and `alex-chat` were deployed. The UNPRO frontend was **not published**. No schema change, live data mutation, lead creation, contractor contact, booking, SMS, email, payment, credential creation or paid Google enablement was performed.

## Routes

| Guide | French | English |
|---|---|---|
| Rénoclimat guide and calculator | `/subventions/renoclimat` | `/en/renoclimat` |
| Attic R-value | `/valeur-r-isolation-entretoit` | `/en/attic-insulation-r-value` |
| Insulation comparison | `/types-isolants-entretoit` | `/en/attic-insulation-materials` |

Preview origin: `https://id-preview--ba1eabf3-fd1c-40fe-9856-3812a70f9869.lovable.app`. Append the routes above.

Canonical production origin: `https://unpro.ca`; this identifies the intended canonical URLs, **not proof that the new frontend is published**. `/renoclimat` and the superseded attic-grant route reuse the existing guide through redirects, rather than introducing duplicate guides.

Each guide has original neutral FR/EN copy, visible FAQs with matching FAQ schema, unique title/description, canonical/hreflang links, internal links and existing neutral UNPRO imagery. The static sitemap was regenerated with `--pages-only`, without backend or corpus reads. The existing prerender pipeline renders all six initial-HTML snapshots. Publication dates are not invented; the review date is November 28, 2026.

## Calculator and project handoff

- Nonlinear area slider: 600–1500 by 50, then 1600–2000 by 100; manual values remain precise and may exceed the slider. Existing R45 and area2858 are preserved.
- Existing R slider 0–40; final R slider 51–60, default60. The default 1000/R20/R60/house remains an illustration until explicitly confirmed.
- Optional cost stays blank/null, never zero by default. Inputs are finite and nonnegative.
- All ten specified Table3-1 material coefficients are included neutrally. Current material and new preferred material are separate. The latter defaults to “À déterminer avec l’entrepreneur”.
- Existing-R popup supports inches/cm and explicit apply. Unknown/mixed/suspected vermiculite do not get invented coefficients; reflective foil is not an independent equivalent R. Cellulose thickness is settled. Added thickness is an indicative coefficient range, not an installation prescription; assembly suitability must be professionally confirmed.
- CurrentR + addedR = finalR. Required eligible target is max(60,currentR+20), and only an explicit action applies it.
- New-path grant gates: area≥300, finalR≥60, addedR≥20. Estimate is min(area×1.75, dwelling cap2000/5000, eligible pretax cost when supplied). R51→R60 adds9 and is not eligible. Surface caps and extra thickness are explained without guarantees or universal-code claims.
- Official compliance-attestation PDF, participant guide, current Quebec rules and notification-only form are linked. No fixed grant-payment deadline or cumulative LogisVert promise is made.
- The user-triggered contractor CTA opens a private scoped draft. Existing owner-filtered addresses require Yes/Edit; otherwise the canonical address component collects a correctable address. The illustration and address must both be confirmed before matching.
- The preview calls the existing `match-lead` through an authenticated `attic_preview` branch and exits before any match/lead persistence. It reuses canonical eligibility, territory, project-size and insulation gates. Positive attic-service and chosen-material evidence is required; unknown preferred material permits broader **attic**, not generic-trade, matching.
- List and accessible reduced-motion Réno-Bulles render the **same** returned shortlist, without generated profiles, random scores or invented verification/availability.
- The existing Clara request consumes `context.homeownerProject`, including calculator facts and the confirmed address; it does not merely store an unused payload. Attic contextual query telemetry uses a coarse marker instead of raw address/contact text.
- Selecting a real contractor reuses the existing booking route. A contractor-bound scoped draft supplies the confirmed address and project notes; no appointment is booked until the existing explicit user-authorized step. Changed calculator values invalidate old matching confirmation.

## Validation actually run

- **139/139 focused tests passed across 11 files**: numeric boundaries, all coefficients, grant logic, private scopes/logout, known-address Yes/Edit, no-address confirmation, Clara consumption, canonical eligibility, territory, material support and matcher no-write harnesses.
- An additional final rerun of the 3 critical handoff/session/matcher files passed23 tests before the telemetry regression was added.
- Browser: synthetic authenticated French mobile and English desktop flows, address confirm/edit, returned shortlist/list↔bubbles, actual Clara-request payload consumption and manual2858/R45/explicitR65 handling. All real backend mutations and external contact were intercepted/blocked. The browser used synthetic contractors only for tests; those are not application defaults or production records.
- Six FR/EN routes have unique self-canonicals; no document overflow at390px or desktop. Current-R popup was visibly inspected at390px. The English flow had zero runtime errors.
- All six generated initial-HTML snapshots were checked for unique metadata/canonical, hreflang, visible/schema FAQs and neutral imagery. Static sitemap contains all six canonical URLs and excludes the superseded duplicate attic path.
- Automatic preview check: **build OK**. `git diff --check` passed. Full manual build/typecheck were not run.
- A preceding run of existing `src/test/four-issues-address.test.tsx` had **3 Google-Places expectation failures** because the existing founder configuration disables paid autocomplete. Paid autocomplete was not enabled to conceal those failures; the canonical manual fallback is used.
- Hosted `match-lead` refuses unauthenticated preview requests with401. Hosted empty POST to `alex-chat` returns400/message_required before any model call. A GET probe of that POST endpoint returned500 for an empty JSON body; it is not a successful conversation test. No hosted positive homeowner turn/match was claimed.

## Remaining limitations

1. No signed-in preview homeowner session was available for a real hosted positive match/Clara test. Synthetic authenticated browser/harness results are not represented as a real homeowner outcome.
2. The read-only hosted capability check found no confirmed attic-service/material rules in the eligible pool. The new preview must therefore remain honestly empty until contractors' real capabilities are recorded in the canonical rules. No capabilities, availability or verification were invented or inserted.
3. Google autocomplete is disabled by existing configuration. Manual addresses are declared, not falsely Google-verified. The existing matcher handles address-level territory requirements and fails closed where its location evidence is insufficient; paid services were not enabled.
4. Frontend publication remains separate. This task did not publish the whole branch or release unrelated GOLD/security/pricing work.

## Deployment receipts

Only the affected functions were deployed. Final submitted source SHA-256:

- `match-lead`: `8e2bb8d1982800af8d474a6d2ccae2308f74ae9d5f7a6e107f8a6e0e33defbf9`
- `alex-chat`: `c15da0bbf7b07ba6e3f71294e50d8e81369aa98977945d8a598d109a443bd344`

These are deployment receipts, not proof of a positive authenticated business outcome.

## Feature files

**Calculator/data/privacy:** `src/lib/atticIntelligence.ts`, `src/lib/atticSessionDraft.ts`, `src/data/atticGuides.ts`, `src/lib/atticSeo.ts`, `src/services/atticProjectHandoff.ts`, `src/components/calculators/AtticCalculator.tsx`, `src/components/calculators/AtticMatchingDialog.tsx`, `src/pages/calculators/PageAtticIntelligence.tsx`.

**Canonical integration:** `src/components/home-light/ClaraConversationBox.tsx`, `src/pages/PublicBookingPage.tsx`, `src/components/address/AddressVerifiedInput.tsx`, `src/components/address/ManualAddressFields.tsx`, `supabase/functions/match-lead/index.ts`, `supabase/functions/alex-chat/index.ts`, `supabase/functions/_shared/atticMatchPreview.ts`.

**Discovery/SEO:** `src/app/router.tsx`, `src/components/layout/SiteFooterPremium.tsx`, `scripts/prerender-grant-pages.ts`, `scripts/generate-sitemaps.ts`, `public/sitemap-pages.xml`.

**Tests:** `src/__tests__/atticIntelligence.test.ts`, `src/__tests__/atticHandoff.test.tsx`, `src/__tests__/atticSessionDraft.test.ts`, `src/test/attic-match-preview.test.ts`.

**Record:** this report and the existing roadmap entry. Root generated `AGENTS.md` did not persist the attempted architecture note; the architecture is recorded here instead.