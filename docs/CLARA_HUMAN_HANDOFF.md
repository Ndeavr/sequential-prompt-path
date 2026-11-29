# Clara — présentation et retrait de l’appel

Décision utilisateur : 29 novembre 2026. Statut : parcours approuvé, raccordement non implémenté et non testé en appel réel.

## Expérience attendue

Le propriétaire demande à parler au professionnel recommandé. Clara conserve le contexte de sa conversation canonique. Elle présente le projet au professionnel en privé :

> Bonjour, c’est Clara d’UNPRO. J’ai [prénom] en ligne pour [type de projet] à [ville]. Êtes-vous disponible pour lui parler?

Après acceptation explicite du professionnel, Clara présente les deux personnes puis quitte :

> [Prénom], je vous présente [professionnel]. Je vous laisse discuter ensemble. Bonne conversation!

Leur appel continue sans écoute, transcription ou enregistrement par Clara. Le professionnel entend l’origine UNPRO; ne pas dépendre de l’affichage du nom de l’appelant. En cas de refus, de répondeur ou d’absence de réponse, ne pas annoncer de connexion : Clara reprend avec le propriétaire et propose un rappel ou un rendez-vous sans prétendre l’avoir réservé.

## État inspecté

- Base de travail : branche active `lovable-sync`, commit `5da1a8e922ef`; `npm run verify:source` réussi. Cela ne prouve pas la révision déployée.
- `src/hooks/useLiveVoice.ts` utilise une session navigateur ElevenLabs. Ce transport ne constitue pas à lui seul un appel téléphonique partagé.
- `src/services/clara/claraVoiceBridge.ts` réutilise la conversation canonique : conserver ce fonctionnement.
- `supabase/functions/twilio-voice-inbound/index.ts` renvoie les appels vers `TWILIO_CALL_FORWARD_TO`. Préserver ce renvoi, sa validation de signature et ses journaux.
- Aucun numéro retourné par la liste des numéros du compte ElevenLabs connecté lors de cette vérification. Cela n’établit pas l’absence de numéros dans Twilio ou dans un autre compte.

## Raccordement à préparer

Réutiliser Twilio pour le transport humain. Vérifier d’abord les capacités Voice et la configuration effective du numéro UNPRO, sans acheter de nouveau numéro. Identifier le transport réellement utilisé par Clara sur la route publiée avant de choisir son adaptateur.

Pour un propriétaire sur le site, établir une liaison audio Twilio navigateur ou un rappel explicitement demandé. Un simple lien `tel:` ne transporte pas la session de Clara. Pour un propriétaire déjà au téléphone, conserver son appel pendant la recherche du professionnel.

Résoudre le numéro du professionnel côté serveur à partir du jumelage autorisé et de son profil vérifié. Refuser les destinations libres fournies par le navigateur, les boucles et les professionnels non admissibles. Lier la demande à la session et au propriétaire, limiter les tentatives et rendre leur création idempotente.

Le mécanisme Twilio de présentation privée (`<Number url>` avec `<Dial answerOnBridge="true">`) permet une annonce avant connexion et une acceptation par touche. Si une acceptation vocale naturelle est retenue, vérifier séparément le support du fournisseur. Utiliser Maude pour les annonces de Clara, sans remplacer silencieusement sa voix par une voix Twilio par défaut.

L’introduction commune et le départ de Clara exigent une orchestration explicite : un pont indépendant maintient les deux humains; seule la participation audio de Clara est retirée après confirmation de présence et fin de l’annonce. Ne jamais utiliser une commande de fin d’appel globale pour faire partir Clara. Un simple transfert aveugle ne satisfait pas le parcours approuvé.

Les événements de transport doivent être authentifiés et corrélés à la tentative. Une réponse HTTP positive ou le décroché du professionnel ne prouvent pas la mise en relation. Conserver uniquement les métadonnées nécessaires de tentative et de connexion dans les journaux appropriés; aucun contenu audio après le retrait de Clara.

## Validation avant activation

1. Le professionnel entend l’origine UNPRO et le résumé autorisé avant d’accepter.
2. Répondeur, refus et délai expiré ne déclenchent jamais la connexion annoncée.
3. Deux humains connectés entendent l’introduction complète; Clara se retire ensuite, et leur audio continue dans les deux sens.
4. Après son retrait, aucun flux audio n’est envoyé à Clara et aucun enregistrement n’est démarré.
5. Un double clic, un callback répété ou une reconnexion ne crée pas de second appel.
6. Numéro arbitraire, mauvaise signature et mauvaise session sont refusés; raccrocher pendant l’attente nettoie la tentative.
7. Le renvoi entrant existant reste opérationnel.

Aucun appel réel lancé, aucun webhook changé et aucun coût téléphonique engagé dans cette préparation. Prochaine dépendance : accès à la configuration Voice du compte Twilio UNPRO pour identifier le pont et son raccordement au canal vocal publié. Les essais réels devront utiliser des participants autorisés et un budget d’appel approuvé.

Références fournisseur :
- https://www.twilio.com/docs/voice/twiml/number
- https://www.twilio.com/docs/glossary/call-whisper
