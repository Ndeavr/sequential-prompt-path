# Fiches publiques — aperçu du 8 décembre 2026

## Résultat

Modèle clair et bleu UNPRO, isolé des autres pages : typographie affirmée, logo complet non recadré, vrais médias approuvés, services publiés seulement, sections aérées, preuves existantes, territoire canonique, action principale et Clara. Le rendu public et les aperçus réutilisent leurs données et sauvegardes actuelles.

Le bleu reprend exactement le token existant `222 100% 57%`. Cabinet Grotesk et Satoshi ne sont pas livrées localement : les alternatives déjà chargées Figtree et Inter sont utilisées, sans téléchargement ni achat. Aucune reproduction pixel-perfect revendiquée.

La réservation passe par le calendrier existant `/dashboard/book/:id`, avec retour après connexion et adresse obligatoire. Les indicateurs publics de réservation doivent tous deux être actifs; sinon le modèle offre un contact réel. Le calendrier historique `/book/:slug` reste inchangé : son accès anonyme à une fiche en attente peut rester en chargement; aucune règle d’accès n’a été contournée.

## Aperçus

- https://id-preview--ba1eabf3-fd1c-40fe-9856-3812a70f9869.lovable.app/entrepreneur/isolation-solution-royal
- https://id-preview--ba1eabf3-fd1c-40fe-9856-3812a70f9869.lovable.app/entrepreneur/la-boite-a-outils

## Vérifications

- 25 tests ciblés réussis : statut réel, territoire, liens, absence de réservation inventée, marque, partage avec l’éditeur, adresse obligatoire et créneaux inconnus.
- Compilation automatique : `build OK`; aucun build/typecheck manuel exécuté conformément à l’environnement. Typecheck autonome non attesté séparément.
- ESLint ciblé : zéro erreur; trois avertissements Fast Refresh pour les exports existants.
- Deux fiches réelles : FR/EN, 360/390/430/1280 pixels, aucun débordement ni erreur JavaScript observée.
- Logos et photos principales chargés; médias secondaires chargés lors du défilement.
- Bouton ISR → connexion avec destination calendrier conservée; retour et navigation vers Services vérifiés.
- Clara s’ouvre avec l’identité et le contexte entrepreneur, sans envoyer de message de test.
- Le téléphone incliné et l’éditeur restent en place; aucun mécanisme de sauvegarde modifié.

## Limites

Pas de session propriétaire autorisée disponible : aperçu privé après connexion, sauvegarde/readback et calendrier authentifié non exercés. Aucun compte, entreprise, prospect, statut, prix, réservation, paiement ou communication créé/modifié. Aucune publication ni fonction déployée. Les changements acquisition 100/jour et A/B restent intacts.

## Fichiers

- `src/features/contractorProfile/public/ContractorPublicExperience.tsx`
- `src/features/contractorProfile/public/ProfileSummary.tsx`
- `src/features/contractorProfile/public/publicProfile.css`
- `src/features/contractorProfile/public/profileAction.ts`
- `src/features/contractorProfile/public/profileAction.test.ts`
- `src/features/contractorProfile/public/AGENTS.md`
- `src/features/contractorProfile/recommendationPage/ContractorRecommendationPage.tsx`
- `src/components/pro-dashboard/ProfilePhonePreview.tsx`
- `src/pages/ContractorProfile.tsx`
- `src/test/contractor-public-profile.test.ts`
- `roadmap.md`
- Le présent bilan.