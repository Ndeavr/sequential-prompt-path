# Présence IA 12 mois incluse dans un forfait payant — STAGED (non appliqué)

Décision du 25 déc. 2026 : tout forfait de rendez-vous payant comprend le profil et 12 mois de Présence IA, sans supplément.

Déjà en place (fonctions déployées, aucun changement de schéma) :
- `create-checkout-session` ne crée plus de ligne 350 $ ni de frais de profil pour un forfait; session marquée `annual_presence=bundled_with_plan`.
- Droits pendant que le forfait est actif : `contractor_plan_code()` retourne le forfait dès l'abonnement confirmé par le webhook signé.

À appliquer SEULEMENT après autorisation explicite de migration (sauvegarde et préflight) :
`plan-presence-included.sql` — fait durer la Présence 12 mois à partir du premier paiement signé du forfait, même si le forfait est annulé avant.
Sans cette migration, la Présence incluse suit l'abonnement actif et un ancien abonné devrait racheter le profil seul.
