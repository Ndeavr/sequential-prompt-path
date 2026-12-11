# UNPRO — Boîte à outils propriétaire (9 décembre 2026)

## Portée et intégration
Développement direct dans GitHub/ChatGPT, sans nouvel envoi ni crédit Lovable. Base : lovable-sync, commit 68a7ada02bcb562db253c8020fe5f3d61ab0b58d. La page /outils-ia conserve le moteur de réponses; le nouveau composant HomeownerToolkit s'affiche seulement sur cette route. Clara donne accès à la boîte à outils dans un nouvel onglet pour préserver la conversation. Aucun changement de données, Stripe, voix, matching, paiement, dépendances ni droits d'accès.

## Nouveaux outils locaux
- Achat : critères, trois portails officiels, saisie manuelle et comparaison/export des favoris. Pas de flux d'annonces, scraping ni promesse de données en temps réel.
- Courtier : critères et comparaison manuelle; vérification auprès du registre OACIQ; aucune attribution automatique ni rémunération de référencement.
- Hypothèque et coût de possession : taux nominal canadien composé semestriellement, versements mensuels, données saisies.
- Droits de mutation : barème progressif fourni et confirmé par l'usager; aucun barème ancien par défaut.
- Révision foncière : scénario à taux constant, liste de pièces, échéance confirmée par l'usager, export texte non soumis. Aucun avis juridique ni économie garantie.
- Rénovation : 12 catégories de projets, quantité, taux unitaires saisis, frais fixes et imprévus.
- Inspection : saisie des constats exacts et des priorités documentées, export du plan. Pas de lecture PDF ni diagnostic automatisé nouveau.

## Réutilisation
Les 12 liens de existingTools sont enregistrés dans le routeur actuel : vérification RBQ, soumissions déjà reçues, studio design, visualisation, peinture, estimation IA, subventions, diagnostic photo, passeport, score, entretien et Clara. Ce contrôle de présence des routes ne certifie ni les services serveur ni leurs parcours bout en bout.

## Validation
Copie locale du fichier src/lib/homeownerToolkit.ts contrôlée par SHA Git a31eecff3d0f7a874a54f6b93f71c3368ac9720d. Compilation TypeScript ES2020 strict et exécution Node de 8 groupes d'assertions : 8/8 passés. Vitest inclus pour CI. Vérification UI, build global, E2E et mobile encore requise. Aucun test avec des clients réels. Les champs locaux sont volatils; exporter avant de quitter ou changer d'outil.

## Sources
- https://www.quebec.ca/habitation-territoire/information-fonciere/evaluation-fonciere/demander-revision
- https://www.oaciq.com/fr/titulaires-de-permis/lignes-directrices/ligne-directrice-delivrance-et-maintien-de-permis/registre-des-titulaires-de-permis/
- https://www.centris.ca/fr/a-vendre
- https://duproprio.com/fr/maison-a-vendre
- https://www.realtor.ca/

## Restant (ne pas annoncer comme opérationnel)
Traduction EN des nouvelles interfaces, tests navigateur/CI, validation des outils existants, extraction des rapports d'inspection via infrastructure autorisée, éventuelle persistance consentie dans le passeport, données d'annonces sous licence, vérification et cadre réglementaire du courtage. Inventaire assurances, contrats/garanties, permis et autres outils à intégrer uniquement après recherche des composants existants. Le brouillon Lovable interrompu par manque de crédits contient une implémentation parallèle partielle : ne pas fusionner les deux sans comparaison. Réno-Bulles Sites indépendant non modifié. Préférer cette branche comme base de revue, sans publication ni fusion automatique.
