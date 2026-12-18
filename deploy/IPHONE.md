# Archfield sur iPhone

Il y a deux étapes, et la première ne coûte rien.

## Étape 1 — Tout de suite : l'application web sur l'écran d'accueil (gratuit)

Dès que le site est en ligne en HTTPS ([HEBERGEMENT.md](HEBERGEMENT.md)) :

1. Sur l'iPhone, ouvrez **Safari** à l'adresse `https://archfield.fr/v1/`.
2. Touchez **Partager** (le carré avec une flèche vers le haut) › **Sur l'écran d'accueil** › Ajouter.
3. L'icône Archfield apparaît : l'application s'ouvre en plein écran, sans barre d'adresse.

Ce qui marche : connexion, chantiers, rapport du jour avec photos (appareil photo de l'iPhone), étapes, devis,
échanges, récapitulatif PDF, et les **notifications** (iOS 16.4 ou plus). Seuls manquent les raccourcis sur l'icône.

### Les notifications sur iPhone (sans compte Apple, sans Firebase)

1. Ouvrez Archfield **depuis l'icône de l'écran d'accueil** (dans un onglet Safari, Apple ne les permet pas : l'écran
   Compte l'explique).
2. Connectez-vous : l'application propose « Être prévenu tout de suite ? » › **Activer**, puis **Autoriser**.
   Ou bien : **Compte › Activer les notifications**.
3. **Compte › Tester les notifications** : une notification « Archfield » arrive en quelques secondes.

Si elles ont été refusées : Réglages de l'iPhone › Notifications › Archfield › Autoriser les notifications.
Les mêmes notifications marchent sur un ordinateur (Chrome, Edge, Firefox, Safari) et dans Chrome sur Android.

Côté serveur, rien à configurer : la clé des notifications web est créée au premier démarrage dans
`data/web-push.json` (gardée dans les sauvegardes). Elle ne doit pas être publiée. Le contenu des notifications est
chiffré pour l'appareil : Apple, Google ou Mozilla, qui les transportent, ne peuvent pas le lire.

C'est suffisant pour que vous testiez sur votre iPhone, et pour les premiers testeurs iPhone de la bêta.

## Étape 2 — L'application native (App Store, TestFlight)

### Ce qu'il faut

| Quoi | Coût | Délai |
|---|---|---|
| **Apple Developer Program** (developer.apple.com/programs) | 99 $ par an | 1 à 2 jours en individuel |
| … au nom de la société (conseillé, le nom de la société s'affiche dans l'App Store) | idem | numéro **D-U-N-S** d'abord (gratuit, 1 à 4 semaines), puis 1 à 2 semaines de vérification |
| **Un Mac** avec Xcode, **ou** un service de compilation en ligne : **Codemagic** (offre gratuite, 500 minutes de Mac par mois) | 0 € avec Codemagic | — |
| La clé **APNs** (notifications Apple), à déposer dans Firebase | inclus | 10 minutes |

Pas besoin d'acheter un Mac : Codemagic compile et envoie l'application vers TestFlight depuis le dépôt GitHub.

### Les étapes (je prépare le code, vous faites les comptes)

1. **Compte Apple Developer** : avec votre identifiant Apple, double authentification activée.
2. **App Store Connect** › Mes apps › **+** › Nouvelle app : nom « Archfield », identifiant `com.archfield.app`
   (le même qu'Android), langue français.
3. **Le projet iPhone** (côté code, je m'en occupe) : `@capacitor/ios`, `npx cap add ios`, icônes et écran de démarrage,
   textes des autorisations en français (caméra, position, notifications), raccourcis, liens `archfield://`.
4. **Notifications** : Apple Developer › Certificates, IDs & Profiles › **Keys** › + › cochez **Apple Push Notifications
   service (APNs)** › téléchargez le fichier `.p8` (une seule fois possible). Firebase › Paramètres du projet ›
   Cloud Messaging › Application Apple › **déposez la clé `.p8`** avec son Key ID et votre Team ID. Puis ajoutez une
   application iOS dans Firebase et récupérez `GoogleService-Info.plist` (jamais dans le dépôt, il est refusé).
5. **Codemagic** : connexion avec GitHub, dépôt Arcfield, lien avec App Store Connect (clé d'API App Store Connect,
   créée dans App Store Connect › Utilisateurs et accès › Intégrations). Codemagic signe et envoie vers TestFlight.
6. **TestFlight** : testeurs internes (jusqu'à 100, membres de l'équipe, sans examen) tout de suite ; testeurs externes
   (jusqu'à 10 000, par simple lien) après un court examen d'Apple (1 à 2 jours).
7. **Publication sur l'App Store** : fiche (captures d'écran iPhone 6,7 et 6,5 pouces), règles de confidentialité
   `https://archfield.fr/v1/confidentialite`, « étiquette de confidentialité » (mêmes réponses que la rubrique
   Sécurité des données de Google Play), compte de test pour l'examinateur, suppression du compte dans l'application
   (déjà en place : Compte › Supprimer mon compte). Examen : 1 à 3 jours.

### Point d'attention de l'examen Apple

Apple refuse les applications qui ne sont « qu'un site dans une coquille » (règle 4.2). Archfield a de vraies fonctions
natives (notifications, appareil photo, raccourcis, ouverture des liens d'invitation) : on les met en avant dans la note
à l'examinateur, avec le compte de test et un chantier d'exemple rempli.
