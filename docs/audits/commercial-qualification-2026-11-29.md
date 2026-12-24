# Qualification commerciale — correctif ciblé

## Source
- La page `/admin/commercial-eligibility` appelle la fonction d'enrichissement existante par lots de cinq.
- Le worker périodique existant et l'action admin partagent le même traitement; aucun cron ajouté ou modifié.
- Les tentatives et observations restent dans les registres privés existants. Reprise séquentielle avec délai de 24 h, incluant les nouveaux identifiants de preuve.
- Les références outbound exigent une concordance unique nom/domaine/courriel avec le prospect canonique avant capture réelle. Aucune identité ni classification historique n'est modifiée.
- Refus publié : résultat exclu et observation conservée; aucune signature humaine automatique.
- Courriel et SMS sont présentés séparément. Paiements et tous les expéditeurs sont inchangés.

## Validation
- Tests ciblés CASL, lots, refus, identité et canaux exécutés; résultat final dans la réponse de livraison.
- Compilation automatique : build OK après correction d'une incompatibilité replaceAll.
- Accès mobile sans session : redirection réelle vers la connexion; fonction hébergée : refus 401 sans session.
- Lecture réelle : 45 preuves courriel en attente, 29 ancrées à un prospect et 16 outbound uniquement; 24 APCHQ sans preuve courriel reliée; zéro décision machine au moment du contrôle.
- Dernier passage périodique avant correctif : worker appelé avec HTTP 200, ce qui ne prouve aucune qualification.

## Limites explicites
- Aucune qualification admin réelle exécutée : session administrateur absente.
- Le prochain passage périodique post-déploiement n'a pas encore été observé; aucune décision à venir n'est présentée comme acquise.
- La reprise séquentielle est testée; verrouillage concurrent multi-instance et reprise après interruption entre capture et journalisation non certifiés.
- Pas de promotion CRM sans identité/preuve validées; APCHQ n'est jamais une base de consentement. Aucune correction historique automatique.
- Les alertes sont séparées par canal, mais le fonctionnement de l'agent Gmail externe et son plafond partagé n'ont pas été vérifiés ou modifiés.
- Aucun envoi, achat, nouveau fournisseur, paiement, réactivation SMS ou publication frontend.