# Correctifs conversion — 8 décembre 2026

## Corrigé

- Réclamation : la requête anonyme demandait `user_id`, non autorisée. Elle réutilise le RPC public existant et conserve seulement les champs d’aperçu; propriété relue séparément pour le compte connecté. Erreur d’accès distincte d’une vraie absence. Jetons remis au parcours canonique sans préfixe ni contournement.
- Design : adresse manuelle structurée avec provenance `manual`, confirmation déclarée et géocodage `pending`; aucune coordonnée créée. Propriété enregistrée relue pour son propriétaire, adresse canonique conservée et réutilisée même sans normalisation historique. Session et brouillon reprennent dans le même onglet, photos privées conservées. Matcher existant garde ses exigences de géocodage.
- Courriel : le hook conserve signatures, utilise le run signé comme idempotence, refuse 401/403 sans retry local, ne marque envoyé qu’avec identifiant fournisseur et ne marque jamais livré à partir d’un envoi. Diagnostic sans prefix/suffix/longueur de secret. Santé distingue lecture refusée pour clé send-only d’une vraie authentification refusée.

## Preuve Resend

95 appels observés sur 24 h sont des **GET /domains**, pas 95 tentatives d’envoi. La sonde officielle sur la connexion liée répond `401 restricted_api_key — This API key is restricted to only send emails`. Ce résultat n’établit pas une clé révoquée. L’autre connexion autorisée répond 200 et indique `mail.unpro.ca` vérifié. Aucun changement de connexion, secret, expéditeur ou campagne effectué; aucune rotation/reconnexion nécessaire sur cette seule preuve. Le registre `email_send_log` ne retourne aucun événement dans les dernières 24 h; cela ne prouve pas qu’aucun autre circuit n’a envoyé.

Acceptation d’un vrai courriel et livraison restent non vérifiées : aucun envoi de test client autorisé ni effectué. Aucun ancien lien auth rejoué. L’alerte de plateforme n’a pas été supprimée; sa classification `credential_invalid` contredit le corps fournisseur send-only observé.

## Testé

- 111 tests ciblés réussis (14 fichiers) : adresses manuelles FR/EN, retour/reload/remount, propriété possédée, invalidité, coordonnées manquantes, photos, idempotence, tokens valides/invalides/expirés et refus d’accès.
- PostgreSQL isolé : propriété sans normalisation réutilisée, pas de doublon, replay idempotent, autre propriétaire refusé, coordonnées manuelles nulles et permissions préservées.
- Deno : six fonctions vérifiées; hook vérifié avec sa configuration et dépendances npm auto-installées. Première vérification groupée bloquée par résolution locale d’une dépendance, seconde réussie.
- ESLint : zéro erreur, un avertissement dependency useEffect existant sur l’entrée de réclamation.
- Aperçu navigateur : deux fiches réelles sans token affichées, vraie absence 404, erreur d’accès simulée distincte, aucun overflow 390px ni erreur JS.
- Compilation automatique : build OK. Aucun build/typecheck frontend manuel; vérification autonome du typage frontend non attestée séparément.

## Déployé

- Migration gérée `0066_reuse_owned_property_for_design_intake` : signature et droits préservés, aucun changement de données client. Prévol definition-fingerprint vérifié deux fois, copie privée et checksum concordants, rollback fonction-only conservé hors Git.
- Fonctions : `alex-qualify-turn`, `create-project-unified`, `auth-email-hook`, `email-sender-health`, `acq-health-check`, `resend-key-diagnose`.
- Hébergé : création sans auth refusée 401; hook non signé refusé 401; garde ownership relue en définition de fonction après migration.
- Frontend : aperçu seulement, aucune publication globale. Correctifs 100/jour A/B et layout bleu préservés.

## Non exercé

Création/readback de dossier design avec un vrai compte, propriétaire connecté sur la réclamation, vrai email auth accepté/livré et réel géocodage : aucune session utilisateur autorisée disponible et aucun test client envoyé. Ne pas déclarer ces résultats obtenus. Aucun nouvel achat, paiement, compte client ou campagne.