# Archfield sur Google Play et l'App Store

Cette application ouvre le site Archfield dans une vraie application Android et iPhone, avec son icône, son écran de
démarrage et une page « Pas de connexion ». Le code du site reste dans `apps/web/` : une seule base pour le web, Android
et iPhone. Outil : [Capacitor 8](https://capacitorjs.com) (Node 22 ; Capacitor 9 demande Node 24).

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

## À venir

- Notifications push (nouvelle photo, étape à valider)
- Appareil photo natif avec la position GPS
- Face ID ou empreinte pour valider un paiement
