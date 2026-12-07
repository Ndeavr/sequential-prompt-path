# Croissance — Objectif 2027

## Livraison préparée
- Pages `/croissance` et `/en/croissance`, thème graphite/cuivre limité à ces pages, logo officiel, formulaire texte, Clara et partage de l'URL publique sans chiffres financiers.
- Calculs depuis les valeurs déclarées seulement : différence objectif/CA, contrats arrondis supérieur, rendez-vous calculés par conversion déclarée, cadence sur 12 mois arrondie supérieur.
- Exemple vérifié par trois appels IA hébergés : 700 000 → 1 400 000 CAD, contrat 15 000 CAD, conversion 30 % → 47 contrats, 157 rendez-vous, 14/mois.
- Investissement rendez-vous « À confirmer » : aucun prix extrapolé sans métier/territoire/capacité. Présence IA à partir de 350 CAD + taxes, zéro rendez-vous par défaut; tarifs, promotions et Stripe inchangés.
- Objectifs conservés en stockage de session, repris par le devis canonique; confirmation avant remplacement de valeurs déjà enregistrées. Authentification et activation après paiement restent celles de l'existant.
- Maude utilise le ticket signé et la synthèse existants, sans nouvelle identité vocale. Autoplay essayé sans micro; un geste déverrouille l'audio et la reconnaissance native. Texte immédiat natif; enregistrement/transcription serveur de secours à la fin de l'énoncé. Nettoyage lors de navigation, interruption et onglet masqué.

## Fichiers
- `src/pages/entrepreneur/PageCroissance.tsx`, `src/styles/growth.css`, `src/data/growthSeo.ts`, `src/lib/growthObjective.ts`, `src/hooks/useGrowthVoice.ts`.
- Raccords dans `src/app/router.tsx`, `src/pages/contractor-funnel/PageContractorPricingIntake.tsx`, `scripts/prerender-grant-pages.ts`.
- `supabase/functions/_shared/growthObjective.ts`, `growthTurn.ts`, raccord minimal dans `reno-bulles-gateway/index.ts`.
- SDK serveur et déclarations générées, dépendance/lock; tests `growth-objective`, `growth-turn`, `growth-voice`, adaptation du harnais `reno-bulles-gateway` pour ses imports multiples.

## Vérifications exécutées
- Source active vérifiée via `npm run verify:source`, base `7054563aa02f` ; aucun fetch/changement de branche.
- Vitest : **60/60**, sept fichiers (`growth-objective`, `growth-turn`, `growth-voice`, `reno-bulles-gateway`, `goal-simulation`, `pricing-checkout-parity`, `entry350-fast-checkout-behavior`). Avertissements React Router existants seulement.
- Compilation automatique : dernière entrée `build OK` ; aucun build/typecheck manuel lancé.
- Générateur SEO réel exécuté vers un dossier temporaire depuis le gabarit HTML : deux titres/description/OG/canonicals propres. L'artefact final du build publié n'est pas accessible/certifié ici.
- DOM 390×844 FR/EN, 1280×900 EN : navigation vers onboarding, chiffres conservés, absence de débordement et d'erreur JavaScript. Tests vocaux synthétiques : pas de micro à l'ouverture, un clic, réponse vocale via même dispatcher, écoute après réponse. Les captures restent dans le dossier temporaire du navigateur.
- Trois tours IA réels dans le navigateur avec transport vers le gateway hébergé ; audio intercepté, aucun audio payant. Corps invalide hébergé → **400**. Origines et limites existantes préservées.
- Seule fonction `reno-bulles-gateway` déployée ; dernière empreinte source `1afe1434a282e175414859cf41959dc381367716058fe0e3911292cbd363ae0f`. Aucun envoi, écriture CRM, achat ou débit Stripe.

## Limites explicites
- Session du propriétaire indisponible; création de comptes test refusée par préférence enregistrée. Le checkout réel authentifié n'a donc pas été ouvert. Les tests checkout ont utilisé des fournisseurs synthétiques; ils ne prouvent pas un paiement hébergé.
- Audio Maude physique, microphone réel, Safari/iPhone et interruption acoustique non certifiés; la transcription immédiate dépend de la reconnaissance native du navigateur.
- Frontend non publié, conformément à la préparation demandée. Les métadonnées atteindront le site public au prochain publish; aucun statut de publication revendiqué.