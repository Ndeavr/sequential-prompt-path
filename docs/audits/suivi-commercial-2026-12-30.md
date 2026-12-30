# Suivi commercial — validation et état de livraison

## Emplacement

`/admin/suivi-commercial`, sous la garde admin existante et dans la section Acquisition. `/admin/crm` est conservé; aucune route existante ni automation n'est remplacée.

## Sources

- `contractor_leads`, `leads`, `project_requests`: fiches et suivi; aucun contact copié.
- `funnel_internal_actors`, `user_roles`, `profiles`: exclusions et responsables.
- `contractors`, `appointments`: preuves indépendantes de profil et de rendez-vous.
- `stripe_webhook_events`, `contractor_activation_ledger`: même calcul LIVE vérifié que KDD, limité aux activations 350; les autres paiements ne sont pas certifiés ici.
- `sms_events_v2`, `contractor_outreach_logs`, `agent_outreach_messages`, `affiliate_lead_events`, `crm_prospect_timeline`: historique. Les brouillons ne sont jamais des envois; une tentative d'appel ne prouve pas une conversation.
- `crm_prospect_notes`: notes partagées avec le CRM lorsque l'identifiant vérifié existe.

## Validation

- Suite complète initiale: 445 fichiers réussis, 1 ignoré préexistant; 3 774 tests réussis, 1 ignoré.
- Derniers ajustements: 44 tests ciblés réussis (exclusions, dédoublonnage, projets distincts, preuves, accès, conflits et persistance simulée).
- Lint ciblé: aucun problème sur le module ajouté. `lint:critical` réussi lors de l'itération initiale.
- Compilation automatique: `build OK` après les dernières modifications.
- Avant pause: mobile 360 FR / 390 EN / bureau 1280 FR avec données CRM réellement lues mais réponses réseau interceptées; onglets, recherche, filtres URL, notes et suivi simulés réussis. Aucun appel à une fonction d'envoi, débordement horizontal nul. Les erreurs de websocket de développement ne sont pas des erreurs du module.
- Après reprise: `/admin/suivi-commercial` redirige réellement vers `/login` sans session à 360/390 px; aucune donnée CRM exposée, aucun envoi.
- Lectures Cloud réelles confirmées: 556 lignes contractor_leads, 18 leads, 0 project_requests et 2 acteurs internes actifs. Ce sont des volumes bruts, pas des prospects validés.
- Lecture et calcul initial des exclusions: 63 lignes exclues, 73 doublons regroupés, 4 coordonnées partagées ignorées pour le regroupement. Ces totaux restent calculés, jamais figés dans l'application.

## Protections de sauvegarde

Seuls le responsable admin, la date et les métadonnées de suivi sont modifiés sur la fiche source. Aucun statut d'envoi, consentement ou pipeline n'est écrit. La modification refuse une collision de métadonnées concurrentes et une réponse ne retournant aucune ligne. Notes sur la table CRM existante, sans appel d'agent. Ajout de prospects absent: un nouvel enregistrement peut déclencher des automations existantes.

## Limites et publication

La session du demandeur n'a pas pu être ouverte par Lovable (`no auth user matches`). Aucun nouveau compte ni rôle n'a été créé. Les vérifications réseau interceptées ne prouvent pas l'accès Data API admin réel, les RPC en session réelle ni la persistance hébergée. Les demandes project_requests sont en lecture seule pour le suivi. L'historique détaillé est limité aux derniers événements, pas une exportation exhaustive. Les filtres sont client sur lecture paginée; les lectures trop volumineuses échouent explicitement plutôt que de présenter des KPI partiels. Le passage à des agrégats serveur indexés est nécessaire pour des volumes élevés.

Publication suspendue avant validation admin réelle; version publiée précédente conservée. Les 12 constats critiques préexistants de sécurité n'ont été ni corrigés ni ignorés dans ce travail. Aucun envoi, paiement, réservation, achat, mutation de sécurité, migration ou modification d'automation effectué.

## Complément — déclencheurs d'enrôlement (lecture seule, 30 déc.)

- `trg_enroll_contractor_onboarding` est défini `AFTER INSERT OR UPDATE OF pipeline_status` : il ne s'exécute que si `pipeline_status` figure dans la liste SET de la requête. La fonction ne compare pas OLD et NEW ; la limite vient donc uniquement de la définition du déclencheur.
- `trg_enroll_curiosity` (`BEFORE UPDATE`, toutes colonnes) exige `funnel_type = ai_score_curiosity`, un changement réel de `pipeline_status` vers `ready_for_outreach` et un téléphone validé.
- La vue écrit seulement `assigned_admin_id`, `next_follow_up_at`, `metadata_json` (contractor_leads), `payload` (leads) et une ligne `crm_prospect_notes` (aucun déclencheur sortant). Elle n'écrit jamais `pipeline_status` et ne fait aucun INSERT dans `contractor_leads`.
- Garde-fous ajoutés : liste fermée de colonnes (`assertSafeFollowupPatch`), fiche `ready_for_outreach` en lecture seule dans la vue et refusée à la sauvegarde (`automation_queue_locked`), mise à jour conditionnelle au `pipeline_status` lu, test qui échoue si la migration élargit le déclencheur.
- Effet restant connu : `next_follow_up_at` influence l'ordre de la file de travail humaine d'un affilié assigné (`affiliate-next-prospect`) ; aucun envoi automatique n'en dépend.
- Au moment du contrôle : aucune fiche `ready_for_outreach`, aucune séquence onboarding ou curiosité ouverte ; les tâches planifiées des séquences sont inactives. Aucune écriture de production pour cette vérification.
