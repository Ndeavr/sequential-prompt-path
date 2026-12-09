# Clara Immobilier — courtier immobilier + code AGENT01

## Constat vérifié
- Arbre Git propre : aucun correctif non commité à sauvegarder.
- `broker_profiles` existe (agence, ville, territoires, spécialités, langues, expérience, permis, bio) et alimente `/courtiers/*` (onboarding, profil, tableau de bord).
- Activation gratuite existante : `free-service-activate` + `src/lib/activation/freeServiceActivation.ts` + `WinterFreeCodeClaim`.

## Étapes (ordre de build)
1. Intake Clara « Courtier immobilier » : machine à états pure dans `src/lib/clara/` (règle du dossier), branchée sur `useAlexConversationLite`, une question à la fois, texte + voix Maude via la config voix existante. Les 12 sujets demandés; questions sautées si déjà connues (profil, réponses précédentes) et adaptées (ex. commercial → pas de question acheteurs/vendeurs résidentiels).
2. Entrée « Je suis courtier immobilier » dans le choix de catégorie du parcours d'inscription professionnel existant, menant à cet intake.
3. Sauvegarde dans `broker_profiles` existant; champs absents (type de courtage, clientèle, transactions annuelles, réseau d'entrepreneurs, suivi post-transaction, objectifs, site, disponibilités) ajoutés par migration additive nullable sur la même table — aucune nouvelle table.
4. Aperçu de fiche : réutiliser le modèle public bleu partagé (lecture seule), avec statut OACIQ « Déclaré » tant que non vérifié.
5. Code AGENT01 : ajouté au mécanisme d'activation gratuite existant côté serveur — 12 mois depuis l'activation, réservé aux courtiers dont le permis est vérifié par un admin, aucune carte, aucun renouvellement payant, une seule activation par compte/permis (idempotent), exclu des statistiques de ventes payantes. Avant vérification : code mis en attente, pas d'activation.
6. Message d'avantage Clara exact : « Votre relation avec vos clients ne devrait pas se terminer chez le notaire. UNPRO vous permet de continuer à les accompagner dans la gestion, l'entretien et la rénovation de leur propriété. »
7. Courtier de référence du propriétaire : uniquement le lien déclaré par le propriétaire (consentement explicite, révocable); aucun accès aux données privées de la propriété. Phase 1 = structure + consentement seulement si budget; sinon reporté et signalé.

## Tests
- Logique intake (saut des réponses connues, adaptation), refus AGENT01 sans permis vérifié, double activation refusée, exclusion des ventes payantes.
- Parcours aperçu en navigateur sans créer de vrai compte client.

## Contraintes
- Stripe, RLS, acquisition, promotions et parcours existants inchangés. Aucun envoi, aucune publication. Commit final.

## Risque budget (5 crédits)
Ordre de priorité si épuisement : 1-3, 5, 4, 6, puis 7.
