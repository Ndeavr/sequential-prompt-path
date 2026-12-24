# UNPRO project context

_Last updated: 2026-10-14. This file contains public-safe, durable context only._

## Purpose

UNPRO is a Quebec property-intelligence and contractor-matching platform. It connects property information, building needs, solutions, qualified contractors, and locations to help people make better maintenance and renovation decisions.

The experience should recommend one best-fit contractor, or a tightly justified top three, rather than distribute a request as a shared lead.

## Product principles

- Begin with the property and the homeowner's real problem.
- Ask useful questions one at a time and explain why a recommendation fits.
- Give contractors qualified, compatible appointment opportunities.
- Keep eligibility, matching, entitlements, and payment truth in the backend.
- Keep private property and document data private by default.
- Use public-safe views for contractor, service, location, and educational pages.
- Never let commercial pressure override licence or compliance requirements.
- Keep quality/compatibility scoring separate from contractor risk assessment.
- Prefer evidence and current system state over assumptions inherited from an old conversation.

## Main product areas

- Conversational homeowner qualification and recommendation
- Contractor profiles, verification, compatibility, and appointments
- Property history and Home Passport
- Condo/building governance and Law 16 workflows
- Quote and document analysis
- Contractor AI-visibility audit
- Programmatic service, city, problem, and solution content
- Scheduling that accounts for availability and travel

## Technology

- React 18, Vite, and TypeScript
- Tailwind CSS and shadcn/ui
- Supabase Postgres, Auth, Storage, and Edge Functions
- Stripe
- Vitest and Playwright
- Programmatic SEO and a modular property knowledge graph

## Architecture invariants

1. `auth.users` is the identity source.
2. `profiles` is the application profile layer.
3. Contractors and other business entities remain separate from profiles.
4. Roles live in `user_roles`.
5. Property and document data are private by default.
6. Storage is private by default and uses signed access when needed.
7. Backend logic is authoritative for eligibility and matching.
8. Database migrations are the canonical schema source.
9. Existing canonical flows should be extended rather than duplicated.

## Canonical code source

The active site source is `Ndeavr/sequential-prompt-path`, branch `lovable-sync`, linked to the existing production Lovable project. `main` is a synchronized mirror for GitHub discovery, not an independent development line. Verify the active project commit before each task, fetch it, and run `npm run verify:source`.

The October 14 reconciliation keeps the live code tree and both branch histories, and carries forward the requested Clara onboarding prompt. Legacy April landing changes remain recoverable in Git history; they must not be reintroduced over the current routes or schema without a fresh review. Historical synchronization snapshots are not active sources.

## Working sources

Before changing a core model, consult:

- [Architecture index](architecture.md)
- [Master build pack](UNPRO_Master_Build_Pack.md)
- [Repository roadmap](../roadmap.md)
- [Launch checklist](../LAUNCH_CHECKLIST.md)
- [CTO agent contract](agents/cto_agent.md)

Historical chat context can explain intent, but it is not proof that a feature is deployed or that a remote operation succeeded. Verify the branch, tests, deployment status, provider receipts, and database metadata.

## Private context

Do not commit private customer information, credentials, migration targets, backup inventories, access-control findings, acquisition performance, or confidential operating details here.

When those details are necessary, use an imported Codex conversation or a local untracked file under `.codex-private/`.

## Affiliate visit counters

Affiliate traffic uses `get_affiliate_visit_stats(uuid)`, derived from historic and future `contractor_funnel_events` landing/audit entry events, one session per affiliate. Identifiable internal/test sessions are separate; ambiguous code ownership and multi-affiliate sessions fail closed. The RPC returns only aggregates for the caller’s affiliate (or all for admins). Never infer signups, payments or commissions from traffic, and never display a query failure as zero. Legacy `affiliates.total_clicks` is not this traffic source.

## Opérations commerciales via MCP (état durable, déc. 2026)

- Décision actuelle (8 déc. 2026) : objectif et plafond atomique de **100 nouvelles entreprises uniques/jour**, courriel + SMS combinés, America/Toronto; relances distinctes. Cette décision remplace l'absence de plafond décidée le 6 décembre. Limites fournisseurs, conformité LCAP, refus et révisions humaines restent prioritaires.
- Une modification d'outil MCP n'est servie qu'après une **publication complète** de l'application; une révision déployée hors publication ou un manifeste extrait ne suffit pas. Le propriétaire a vérifié en exécution réelle `read_only` et la pagination.
- File bloquée ou épuisée : chercher et importer de nouveaux prospects qualifiables (site officiel vérifié, courriel au domaine officiel) au lieu de réexaminer la même file.
- Prospects importés (`add_prospects` → `verified_contractor_prospects`) : `qualify_commercial_email_batch` avec `prospect_ids` relie l'ancrage canonique `contractor_prospects` (créé seulement s'il n'existe pas, sans écraser courriel/suppression/consentement), capture la page officielle réelle, puis crée ou réutilise la fiche `contractor_leads` réclamable.
- Chaque prospect retourné porte une prochaine action explicite (`claim_email`, révision humaine sur /admin/commercial-eligibility, ou motif bloquant). Aucune signature humaine n'est jamais produite par une machine.

### Sélection de campagne et parcours gratuit (6 déc. 2026)
- La campagne courriel est choisie **par métier du prospect** (`_shared/campaignSelection.ts`) en qualification ciblée, par lot, revérification et `claim_email`. `campaign_key` optionnel doit s'appliquer au métier, sinon `campaign_not_applicable`.
- `petits-services-gratuit-2026` (offer_code `free_small_service`, 12 mois gratuits) = nettoyage de conduits seulement (Montréal, Laval, Terrebonne, Blainville, Mirabel, places serveur `local_service_offer_status`). Le `claim_email` renvoie le lien `/unpro/activate/:token` → `activation-claim` → `claim_local_service_free_year` et le texte exact `localServiceFreeYearEmail*`. Ville manquante = `free_offer_city_missing`.
- `entry350-hiver-2026` reste pour les autres métiers compatibles (ventilation hors conduits). Peinture : aucune campagne approuvée.
- Correspondance des ID : `verified_contractor_prospects.id` → `contractor_prospects.source_record_id` (ancrage, garde `trade`/`category_slug`) → `contractor_leads.source_prospect_id` = ancrage, `metadata_json.verified_prospect_id` = prospect vérifié.
- Chaque lot importé : `qualify` read_only → capture → `claim_email(lead_id, campaign)` si `auto_validated`, sinon révision sur /admin/commercial-eligibility; `campaign_not_applicable` = aucune action commerciale.
- Navigation de capture : les liens `mailto:`, `tel:` et fragments ne sont jamais téléchargés; un `mailto:` de contact exact peut corroborer le contexte, sans remplacer le courriel visible, la vérification des politiques HTTPS ni une décision LCAP. Les champs métier/catégorie manquants sont complétés séparément depuis l'import explicitement lié, jamais écrasés.

### Réservations et aperçu A/B (8 déc. 2026)
- Réglage canonique : `outreach_settings.new_company_daily_limit`, consommé par la garde commune des réservations existantes. Les anciens `email_daily_limit` et `sms_daily_limit` restent historiques, pas deux budgets.
- `outreach_budget_snapshot` retourne le comptage unique réel et les relances séparées; `provider_limits_verified=false` demeure tant qu'aucune limite réelle n'est attestée. Une connexion Gmail/Twilio valide n'atteste pas une capacité quotidienne.
- La campagne payante conserve sa portée et ses contrôles. `claim_email` fournit le message de l'expérience `acquisition-preview-v1`, variante stable 50/50 par entreprise/canal/métier, aperçu gratuit puis activation canonique payante. Promotions et modèles gratuits restent séparés.
- Les réponses et inscriptions réellement enregistrées reçoivent l'attribution disponible; les activations A/B payées viennent uniquement du registre `entry_activation_350_paid`, source webhook et LIVE. Historique sans attribution = inconnu, jamais succès inventé.
- SMS non ouvert : le numéro sortant utilise encore une réponse démo et non le traitement STOP du CRM; les deux accroches exactes avec le pied légal dépassent le segment GSM-7 existant. Aucun changement de webhook, de forfait ou de garde d'envoi.
- PR284/292/293 inspectées sans fusion : PR292 chevauche le pont d'import existant; PR293 réintroduit 25 et porte le même numéro de migration que le correctif actuel, donc exige une réconciliation avant toute fusion. PR284 ne contient actuellement qu'un changement de verrou de dépendances.
