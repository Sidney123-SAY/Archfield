# Archfield sur Google Play et l'App Store

Cette application ouvre l'application Archfield (`apps/app`, servie sous `/v1/`) dans une vraie application Android
et iPhone, avec son icône, son écran de démarrage et une page « Pas de connexion ». Une seule base pour le web, Android
et iPhone. Le pont natif (retour d'Android, notifications, retour dans l'application) est dans `apps/app/src/native.jsx`. Outil : [Capacitor 8](https://capacitorjs.com) (Node 22 ; Capacitor 9 demande Node 24).

```
apps/mobile/
  capacitor.config.json   nom, identifiant (com.archfield.app), adresse du site
  www/                    écran de secours : page « Pas de connexion »
  assets/                 icône et écran de démarrage (sources)
  android/                le projet Android, à ouvrir dans Android Studio
  ios/                    le projet iPhone, à créer sur un Mac (voir plus bas)
```

## Avant tout : l'adresse du site

Une commande écrit `capacitor.config.json` et met à jour le projet Android, sans rien modifier à la main :

```
npm run mobile:installer                              (une fois)
npm run mobile:local                                  émulateur Android : le site de ce PC (npm start)
npm run mobile:local -- 192.168.1.42                  vrai téléphone sur le même Wi-Fi (adresse du PC)
npm run mobile:publication -- https://votre-domaine   avant de publier : le site en ligne, en HTTPS
```

L'identifiant `com.archfield.app` ne pourra plus changer une fois l'application publiée : changez-le avant si vous
préférez votre nom de domaine à l'envers (par exemple `com.monentreprise.archfield`).

## Android (Google Play)

1. Installez [Android Studio](https://developer.android.com/studio), puis `npm run mobile:android` : le projet s'ouvre.
2. Essai : branchez un téléphone Android (mode développeur) et cliquez sur ▶.
3. Publication : menu **Build › Generate Signed App Bundle** (fichier `.aab`). Gardez précieusement la clé de signature
   créée à cette étape, hors du dépôt : sans elle, plus aucune mise à jour possible.
4. [Console Google Play](https://play.google.com/console) : compte développeur (25 $ une fois), fiche de l'application,
   politique de confidentialité (`https://VOTRE-DOMAINE/confidentialite`), formulaire « Sécurité des données ».
5. Compte personnel : test fermé avec au moins 12 testeurs pendant 14 jours avant la publication.

## Raccourcis et PDF

- Appui long sur l'icône (Android) : « Nouveau rapport » et « Échanges », qui ouvrent le dernier chantier consulté
  (`android/app/src/main/res/xml/shortcuts.xml`, liens `archfield://raccourci/...`).
- Le récapitulatif PDF s'ouvre dans le navigateur du téléphone (extension `@capacitor/browser`), d'où on peut
  l'enregistrer ou le partager.

Après une mise à jour du dépôt : `npm run mobile:installer` puis `npm run mobile:local` (ou `npm run mobile:sync`).

## Icônes et écran de démarrage

Toutes les icônes (Android, iPhone, web, favicon, notification) et les écrans de démarrage viennent du signe Archfield,
dessiné dans `tools/icons.js`. Pour les refaire : `node tools/icons.js`. Ne pas les retoucher à la main.

## iPhone (App Store)

Il faut un Mac avec Xcode, ou un service de compilation en ligne, et un compte Apple Developer (99 $ par an).

```
npm --prefix apps/mobile install @capacitor/ios@8
npx --prefix apps/mobile cap add ios
npx --prefix apps/mobile @capacitor/assets generate --ios
npm --prefix apps/mobile run ios
```

Apple refuse les applications qui ne sont qu'un site dans une boîte : avant de l'envoyer, ajouter des fonctions du
téléphone (notifications, appareil photo avec position, Face ID pour valider un paiement). Les abonnements se prennent
sur le site, pas dans l'application iPhone.

## Ce que fait l'application sur Android

Le code est dans `apps/web/js/native.js` (côté site) et `android/app/src/main/AndroidManifest.xml` (autorisations).

- **Bouton Retour** (triangle des 3 boutons, ou geste depuis le bord de l'écran) : ferme d'abord ce qui est ouvert
  (fenêtre, clavier), puis revient à l'écran précédent. Sur un écran d'accueil, l'application passe en arrière-plan
  comme avec le bouton Accueil, au lieu de revenir à la page de connexion.
- **Bouton Accueil et applications récentes** (carré) : l'application reste ouverte en arrière-plan ; au retour après
  plus d'une minute, l'écran se met à jour tout seul.
- **Barres du système** : le contenu ne passe ni sous la barre d'état ni sous les 3 boutons (marges de sécurité).
- **Notifications** : en bandeau par-dessus l'écran (pop-up), avec le son. L'application explique d'abord pourquoi,
  quelques secondes après l'ouverture, puis Android demande l'accord. Refusé : redemandé au plus une fois par semaine.
  Sur l'écran verrouillé, seul le titre s'affiche. Toucher la notification ouvre le bon écran.
- **Appareil photo, micro, position** : demandés par Android au premier usage (photo, message vocal, position de la
  photo). Le micro et la position demandent le site en **HTTPS** : ils ne marchent pas avec `mobile:local`
  (adresse `http://`), mais avec un tunnel HTTPS ou le site en ligne.

### Activer les notifications (Firebase, gratuit)

1. <https://console.firebase.google.com> › Ajouter un projet (Google Analytics : pas nécessaire).
2. Ajouter une application **Android**, nom du paquet `com.archfield.app`.
3. Télécharger `google-services.json` et le placer dans `apps/mobile/android/app/` (il est ignoré par git).
4. Paramètres du projet › **Comptes de service** › Générer une nouvelle clé privée. Sur le serveur, dans `.env` :
   `FCM_SERVICE_ACCOUNT_FILE=/chemin/vers/ce-fichier.json`. Ce fichier est secret : jamais dans le dépôt ni dans un chat.
5. `npm run mobile:sync`, puis ▶ dans Android Studio.

Envois prévus : le client est prévenu d'un rapport, de nouvelles photos ou d'un point à voir ; le chef, quand le client
valide une étape.

## À venir

- Notifications pour les devis, les messages et les demandes de vidéo (avec les nouveaux écrans)
- iPhone : notifications avec un compte Apple Developer
- Empreinte ou visage pour ouvrir l'application
