# Mettre Archfield en ligne (bêta)

Ce guide met Archfield en ligne sur un serveur en Europe, avec une adresse en HTTPS (obligatoire pour la caméra, la
position et l'installation sur iPhone), une base PostgreSQL, des sauvegardes chaque nuit et une mise à jour en une
commande. Compter une heure la première fois. **C'est vous (Sidney ou Darryl) qui le faites : les mots de passe et les
clés naissent sur le serveur et y restent.** Personne d'autre n'a besoin d'y accéder, ni de les voir.

Ce qui tourne sur le serveur (`compose.yaml` à la racine du projet) :

| Service | Rôle | Données |
|---|---|---|
| `db` | PostgreSQL 17 : comptes, chantiers, rapports, devis, échanges | dossier `postgres/` |
| `app` | Archfield : l'API, l'application `/v1/` et la page d'accueil | photos et documents dans `data/` |
| `caddy` | le HTTPS (certificat Let's Encrypt gratuit, renouvelé seul) | — |

## 1. Le serveur (Scaleway ou OVH, en France)

La société sera française et les données sont personnelles (RGPD) : on prend un hébergeur européen, serveur en France.

**Scaleway (conseillé pour la bêta)** — console.scaleway.com
1. Créez le compte (carte bancaire). Activez la double authentification (Compte › Sécurité).
2. **Instances › Créer une instance** : zone **Paris (PAR1/PAR2)**, type **DEV1-S** ou **PLAY2-PICO** (2 Go de
   mémoire, environ 5 à 10 € par mois), image **Ubuntu 24.04**.
3. Clé SSH : sur votre PC, dans PowerShell, `ssh-keygen -t ed25519` (Entrée à chaque question), puis collez le contenu
   de `C:\Users\Sidney\.ssh\id_ed25519.pub` dans la console Scaleway (Projet › Clés SSH). La clé **privée** ne quitte
   jamais votre PC.
4. Notez l'**adresse IP publique** de l'instance.

**OVH** (VPS Starter ou Value, Gravelines/Strasbourg) convient aussi : même chose, Ubuntu 24.04, clé SSH.

## 2. Le nom de domaine

Achetez le domaine (par exemple `archfield.fr` ou `archfield.app`, 10 à 20 € par an) chez OVH, Gandi ou Scaleway.
Dans la zone DNS, créez un enregistrement **A** : nom vide (ou `@`) → l'adresse IP du serveur. Ajoutez `www` si vous
voulez. Comptez de quelques minutes à une heure pour que l'adresse réponde.

## 3. Se connecter au serveur

Depuis PowerShell (remplacez l'adresse IP) :

```powershell
ssh root@123.45.67.89
```

La première fois, répondez `yes`. (Chez OVH, l'utilisateur est souvent `ubuntu` au lieu de `root`.)

## 4. Installer Archfield (une commande)

Sur le serveur :

```bash
git clone -b main https://github.com/Sidney123-SAY/Arcfield.git
bash Arcfield/deploy/installer.sh
```

Dépôt privé : Git demande un identifiant et un mot de passe. Donnez votre nom GitHub et, comme mot de passe, un jeton
**en lecture seule** (GitHub › Settings › Developer settings › Fine-grained tokens › accès au seul dépôt Arcfield,
permission Contents : Read-only).

Le script demande l'adresse du site (ex. `archfield.fr`) et un e-mail de contact, puis fait tout seul :
- mises à jour de sécurité automatiques, blocage des attaques SSH (fail2ban), Docker ;
- le fichier `.env`, lisible par vous seul, avec **deux clés tirées au hasard sur le serveur** :
  `POSTGRES_PASSWORD` (la base) et `FILE_SECRET` (signature des liens de photos et de PDF) ;
- la construction de l'application, le démarrage de la base, de l'application et du HTTPS ;
- la sauvegarde chaque nuit à 3 h 30.

Après une à deux minutes :
- `https://archfield.fr` : la page d'accueil ;
- `https://archfield.fr/v1/` : l'application ;
- `curl -s https://archfield.fr/healthz` doit répondre `ok`.

**Garde-fou :** en production, le serveur refuse de démarrer s'il manque la base, `FILE_SECRET` ou une adresse en
`https://`, et l'écrit dans `docker compose logs app`. Il avertit aussi s'il manque l'envoi des SMS, des e-mails ou des
notifications.

Pour modifier la configuration : `nano ~/Arcfield/.env` (Ctrl+O enregistrer, Ctrl+X quitter), puis
`cd ~/Arcfield && docker compose up -d`.

## 5. Les services d'envoi (à brancher avant d'inviter des testeurs)

Sans eux, personne ne reçoit son code de connexion : le serveur ne l'écrit **jamais** dans le journal en production.

| Quoi | Où | Lignes de `.env` |
|---|---|---|
| SMS des codes | Twilio (voir [TELEPHONE.md](TELEPHONE.md)) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` |
| E-mails des codes | Brevo, gratuit jusqu'à 300 par jour (voir [EMAIL.md](EMAIL.md)) | `SMTP_URL`, `MAIL_FROM` |
| Notifications | Firebase (étape 6) | `FCM_SERVICE_ACCOUNT_FILE` |

Après chaque changement : `docker compose up -d`.

## 6. Les notifications sur les téléphones (Firebase)

1. console.firebase.google.com › votre projet Archfield › ⚙ Paramètres du projet › **Comptes de service** ›
   **Générer une nouvelle clé privée** : un fichier `.json` se télécharge.
2. Envoyez-le sur le serveur, depuis PowerShell (dans le dossier où il se trouve) :
   ```powershell
   scp .\archfield-firebase-adminsdk-xxxx.json root@123.45.67.89:Arcfield/data/firebase-compte-de-service.json
   ```
3. Sur le serveur : `chmod 600 ~/Arcfield/data/firebase-compte-de-service.json`, enlevez le `#` devant la ligne
   `FCM_SERVICE_ACCOUNT_FILE=/data/firebase-compte-de-service.json` dans `.env`, puis `docker compose up -d`.
4. Supprimez le fichier de votre dossier Téléchargements. Ne le mettez jamais dans le dépôt ni dans une conversation.

## 7. Sauvegardes

Chaque nuit, `deploy/sauvegarde.sh` met dans `~/Arcfield/backups/` une archive (14 jours gardés) avec la base
PostgreSQL et toutes les photos et documents. Une sauvegarde est aussi faite avant chaque mise à jour.

**Copie hors du serveur (fortement conseillé)** : si le serveur disparaît, ses sauvegardes aussi.
1. Scaleway › Object Storage › créer un bucket `archfield-sauvegardes` (Paris, privé) ; IAM › clé d'API.
2. Sur le serveur : `apt install -y rclone`, puis `rclone config` › nouvelle destination nommée **`sauvegardes`**,
   type `s3`, fournisseur `Scaleway`, avec la clé d'API.
3. C'est tout : le script de sauvegarde l'envoie chaque nuit s'il trouve la destination `sauvegardes`.

**Rapatrier une archive sur votre PC** :
```powershell
scp root@123.45.67.89:Arcfield/backups/archfield-2026-12-17.tar.gz .
```

**Restaurer une sauvegarde** (remplace les données actuelles ; une sauvegarde du moment est faite avant) :
```bash
cd ~/Arcfield && ./deploy/restaurer.sh backups/archfield-2026-12-17.tar.gz
```
Faites un essai de restauration une fois avant l'ouverture aux testeurs : une sauvegarde jamais restaurée n'est pas
une sauvegarde.

## 8. Mettre à jour

Le site en ligne suit la branche `main` sur GitHub, et ne change que quand vous le décidez :

1. On travaille sur `sidney` / `darryl`, on vérifie (`npm test`, `npm run app:parcours`).
2. On fusionne dans `main` (sur votre PC : `git push origin sidney:main`).
3. Sur le serveur : `cd ~/Arcfield && ./deploy/mettre-a-jour.sh` (sauvegarde, nouvelle version, quelques secondes de
   coupure ; les nouvelles tables sont ajoutées seules au démarrage).
4. Problème ? `./deploy/revenir-en-arriere.sh` revient à la version précédente sans perdre de données.

## 9. Brancher l'application Android sur le site en ligne

Sur votre PC : `npm run mobile:publication -- https://archfield.fr`, puis Android Studio (voir
[GOOGLE-PLAY.md](GOOGLE-PLAY.md)). L'iPhone : [IPHONE.md](IPHONE.md).

## 10. Surveillance

- **UptimeRobot** (gratuit) sur `https://archfield.fr/healthz` : un e-mail si le site ou la base ne répond plus.
- Journal : `docker compose logs -f app` (Ctrl+C pour sortir). Il ne contient ni code de connexion, ni mot de passe, ni
  clé.

## Base gérée (plus tard)

Quand il y aura beaucoup d'utilisateurs : Scaleway **Managed Database for PostgreSQL** (sauvegardes et mises à jour
faites par Scaleway). Restaurez-y la dernière sauvegarde (`pg_restore`), mettez `DATABASE_URL=postgres://…` dans
`.env`, puis `docker compose up -d` : l'application l'utilise à la place de la base du serveur.

## Sécurité

Ce qui protège le site et la liste à suivre : [SECURITE.md](SECURITE.md).

## En cas de souci

- Le site ne répond pas : le domaine pointe-t-il vers la bonne IP ? Les ports 80 et 443 sont-ils ouverts (groupe de
  sécurité Scaleway / pare-feu OVH) ?
- Pas de cadenas HTTPS : Caddy n'obtient le certificat que si le domaine pointe déjà vers le serveur. Corrigez, puis
  `docker compose restart caddy`.
- « Démarrage refusé » dans `docker compose logs app` : il manque une ligne dans `.env`, le message dit laquelle.
