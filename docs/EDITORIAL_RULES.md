# UNPRO editorial rules (public copy)

Applies to the site, articles, press releases, ads, SEO metadata, Clara public copy, audio/video scripts and content-generation prompts.

## Order of every marketing message
1. Concrete customer benefit first.
2. Simple mechanism second (how UNPRO / Clara gets there).
3. Clear action third (one CTA).

## Tone
- Bold ambition, warm Quebec French (fr-CA); English is written separately, never machine-mirrored.
- Aspirational but specific: numbers, timeframes, named beneficiaries.

## Truth (non-negotiable)
- A target is a target: write "objectif", "notre ambition", "et si…". Never present it as achieved or measured.
- Never fabricate verification, testimonials, savings, results or functionality.
- One honest, short label (e.g. "Objectif 2027–2036") is enough. Put assumptions **once** in a readable methodology/FAQ section.

## Objective wording
- The label alone is enough: "Notre objectif : 100 millions $ d'économies d'ici 2036."
- Never append a defensive negation after "notre objectif / notre ambition": no "pas un résultat déjà acquis", "not already achieved", "pas encore atteint", "Non, pas encore".
- FAQ questions are framed positively ("Où en est l'objectif?"), not as "Est-ce déjà fait? Non."

## Remove from promotional copy
Internal audit formulations do not belong in heroes, articles, campaign blocks, SEO, ads or scripts:
"pas une prévision validée", "aucun programme de mesure opérationnel", "économies réelles inconnues",
"peuvent être nulles / jusqu'à zéro", repeated "non garanti", "ne confirme pas une capacité déployée",
"pas un compteur de résultats", and their English equivalents.

## Keep
- Material transaction terms at the decision point, before payment (price, taxes, one-time charge, what is and is not included, appointment entitlements).
- Legal, consent (CASL/LCAP), privacy and safety pages unchanged.
- Real warranties, licence/compliance requirements and trade-safety facts. Do not delete "garantie" blindly.
- Internal reports, audits and admin tools stay fully precise.

## Brand voice
- UNPRO is pronounced "un pro" (masculine). Never "une pro", never spelled letter by letter.
- Clara is the only public AI assistant.

## Approved formulation
"Notre démarche : mesurer les économies réalisées grâce à l'intelligence artificielle d'UNPRO et ajuster nos projections à partir des résultats observés."

## Audience priorities
- Entrepreneurs: lead with suitable contracts, business growth, sales performance and profitability. Explain Clara’s matching mechanism immediately. Time and cost savings support that outcome.
- Homeowners: lead with finding the right professional, a clearer project and value for the property.
- The 100-million-dollar objective expresses the collective vision; it does not replace the contractor product explanation.
- Within the first screen and next section, explain who the product serves, what Clara does, what registration provides and the next action. Preserve actual appointment entitlements at the purchase decision.

## Contractor language and the 100M campaign
- Talk like the customer: « soumissions pour rien », « déplacements inutiles », « mandats que tu veux », « tes spécialités, ton territoire, tes préférences ». Explain what better profitability means for time, energy and expenses.
- Describe poor project fit without calling people worthless. Avoid abstract phrases such as « rechercher une compatibilité » when « chercher le bon match » explains it.
- Keep the 100-million-dollar shared-savings objective visible in both campaign variants. Entrepreneurs: suitable profitable work. Homeowners: the right pro without chasing three quotes.
- The homeowner message removes a chore; it does not prohibit comparing quotes or promise that every project has a match.

## UI typography — FR-CA and EN-CA (all routes)
- Never leave closing punctuation alone or at the beginning of a wrapped line: `:`, `;`, `!`, `?`, `%`, `$`, `)`, `]`, `*`, `…`, etc. Keep opening delimiters with the text they introduce.
- Where French typography requires a space, use an actual non-breaking space (`U+00A0` or `U+202F`); in English retain attached punctuation. Keep an amount and its currency symbol together. Do not use blanket nowrap, insert extra spaces, or change input values, URLs, code, or stored business data.
- Test headings, cards, modals, FAQs, dynamic Clara text and pricing at viewport widths 320, 360, 390 and 412 px in both languages, including content split across inline React elements.
- Reuse the global display-layer formatting in `src/lib/siteMoney.ts`; do not introduce a competing observer. Correct static editorial copy at source, including prerendered SEO pages, and use unit and mobile regression checks.
