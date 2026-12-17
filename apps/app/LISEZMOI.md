# Application Archfield (Ionic React)

Une seule base de code pour le **web**, **Android** et **iPhone**. Elle remplace peu à peu `apps/web`.
Elle parle uniquement à l'API V1 (`/api/v2`, `services/core`).

## Lancer sur son ordinateur

```bash
npm install && npm run app:installer      # une fois
npm run dev                               # serveur Archfield (port 3000)
npm run app:dev                           # application (http://localhost:5173/v1/), dans un 2e terminal
```

Ou, sans Vite : `npm run app:build` puis `npm start`, et ouvrir http://localhost:3000/v1/.
Sans service SMS configuré, les codes s'affichent à l'écran (« Code de test ») et dans le terminal du serveur.

## Vérifier

`npm run app:build && npm run app:parcours` : un vrai navigateur fait le parcours complet (inscription du client,
chantier, invitation du chef, acceptation, retrait). `CAPTURES=captures npm run app:parcours` garde les captures d'écran.

## Écrans (sprint 2)

| Adresse | Écran |
|---|---|
| `/v1/bienvenue` | Bienvenue : « Je fais construire », « J'ai reçu une invitation », se connecter |
| `/v1/inscription`, `/v1/connexion`, `/v1/oubli`, `/v1/code` | Compte : inscription, connexion (mot de passe ou code), mot de passe oublié, code SMS |
| `/v1/chantier/nouveau`, `/v1/chantier/:id/inviter` | Créer son chantier, inviter un chef ou un proche (WhatsApp, SMS, lien) |
| `/v1/invitation/:jeton` (lien court `/i/:jeton`) | Invitation reçue : accepter et créer son compte |
| `/v1/accueil`, `/v1/chantiers`, `/v1/chantier/:id` | Accueil, tous les chantiers (Tous / En cours / Archivés), un chantier, ou l'écran « retiré » |
| `/v1/chantier/:id/acces` | Qui suit le chantier : retirer, changer de chef, annuler une invitation |
| `/v1/compte` | Compte : téléphone confirmé, déconnexion, suppression du compte |

Règle Ionic à respecter : chaque écran rend **toujours** un seul `<Screen>` (le chargement se met dedans, avec
`<Spinner />`). Changer d'écran racine pendant une transition laisse la page invisible.
