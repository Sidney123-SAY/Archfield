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

Tests : `test/core.test.js` (`npm test`).
