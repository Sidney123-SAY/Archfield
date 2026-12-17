# API V1 d'Archfield (`/api/v2`)

Nouvelle base du serveur, sur PostgreSQL. Elle remplace peu à peu l'ancienne API (`services/api`, SQLite, modèle « artisan d'abord »).

- **Production** : `DATABASE_URL=postgres://…` (base gérée chez l'hébergeur, en Europe, sauvegardée chaque jour).
- **Développement et tests** : rien à installer, un vrai PostgreSQL embarqué (PGlite) écrit dans `data/pg`. `CORE_DB_DIR=memory` pour une base en mémoire.
- Les migrations (`migrations/*.sql`) s'appliquent au démarrage, une seule fois chacune.
- Connexion : cookie `af_s` (site web, httpOnly) ou `Authorization: Bearer <jeton>` (application mobile). Avec le cookie, une modification doit venir du site lui-même.
- Codes à 6 chiffres : SMS (Twilio, variables `TWILIO_*`) ou e-mail (Brevo, via `services/api/mail`). Sans service configuré, le code est écrit dans le journal du serveur.

| Route | Rôle |
|---|---|
| `POST /auth/register` | Inscription : prénom, nom, e-mail et/ou téléphone, mot de passe + confirmation |
| `POST /auth/verify/send`, `POST /auth/verify` | Confirmer le téléphone (ou l'e-mail) par code |
| `POST /auth/login` | Connexion par e-mail ou téléphone + mot de passe |
| `POST /auth/code/send`, `POST /auth/code/login` | Connexion par code (secours) |
| `POST /auth/password/reset` | Mot de passe oublié (code + nouveau mot de passe ; ferme les autres sessions) |
| `POST /auth/logout`, `GET/PATCH/DELETE /me` | Session, profil, suppression du compte (exigée par Apple et Google) |
| `POST/GET /projects`, `GET/PATCH /projects/:id` | Chantiers ; un chantier dont on a été retiré montre seulement qui et quand |
| `POST /projects/:id/hide` | Masquer un chantier dont on a été retiré |
| `GET /projects/:id/members`, `PATCH/DELETE …/members/:userId` | Personnes qui suivent ; retrait immédiat |
| `POST/GET /projects/:id/invitations`, `DELETE …/invitations/:id` | Inviter un chef de chantier ou un proche (lien + partage WhatsApp/SMS) |
| `GET /invitations/:token`, `POST /invitations/:token/accept` | Page d'invitation, accepter |
| `POST /devices`, `POST /devices/remove` | Téléphone qui reçoit les notifications (jeton Firebase) ; `POST /auth/logout` avec `device_token` l'oublie aussi |

| `GET /projects/:id/export.pdf`, `POST /projects/:id/export-link` | Récapitulatif PDF (session, ou lien signé de 10 minutes pour le téléphone) |

### Rappel du rapport (sprint 5, `rappels.js`)

À 17 h heure du chantier (fuseau selon le pays), sauf le dimanche, si aucun rapport n'est arrivé dans la journée, la
personne sur place reçoit une notification. Un seul rappel par chantier et par jour. `REPORT_REMINDER=off` le coupe,
`REPORT_REMINDER_HOUR` change l'heure.

### Notifications (sprint 4, `notify.js`)

Envoyées par Firebase (`FCM_SERVICE_ACCOUNT_FILE` ou `FCM_SERVICE_ACCOUNT_JSON`, sur le serveur seulement). Sans clé,
rien ne part. Jamais à l'auteur de l'action, jamais à une personne retirée, jamais de montant ni de texte de message
(l'écran verrouillé est visible de tous).

| Événement | Qui est prévenu | Écran ouvert |
|---|---|---|
| Nouveau rapport | le client | Journal |
| Nouveau devis ou facture | le client | le document |
| Approuvé ou contesté | l'auteur du document | le document |
| Message ou demande de vidéo | toutes les autres personnes | Échanges |

Tests : `test/core.test.js`, `test/suivi.test.js`, `test/notify.test.js`, `test/sprint5.test.js` (`npm test`).
