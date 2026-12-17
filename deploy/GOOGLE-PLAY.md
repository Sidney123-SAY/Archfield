# Archfield sur Google Play : test fermé (bêta)

Prérequis : le site est en ligne en HTTPS ([HEBERGEMENT.md](HEBERGEMENT.md)) et Firebase est branché (notifications).
Tout se fait sur votre PC Windows, dans Android Studio. Comptez une demi-journée la première fois, puis 14 jours de test.

## 1. Le compte développeur

play.google.com/console › créer un compte (25 $ une seule fois, pièce d'identité demandée).

- **Compte personnel** (possible tout de suite) : Google exige un **test fermé avec au moins 12 testeurs inscrits,
  pendant 14 jours d'affilée**, avant d'ouvrir l'application au public.
- **Compte organisation** (une fois la société créée) : demande un numéro **D-U-N-S** (gratuit, via Dun & Bradstreet,
  1 à 4 semaines), mais pas cette obligation des 12 testeurs. Le nom de la société s'affiche comme éditeur.

Conseil : commencez en personnel pour la bêta si la société tarde ; l'application pourra être transférée à la société.

## 2. Pointer l'application vers le site en ligne

```powershell
cd C:\Users\Sidney\Arcfield
git pull
npm run mobile:publication -- https://archfield.fr
```

Puis augmentez la version à chaque envoi sur Google Play : `apps/mobile/android/app/build.gradle`,
`versionCode 1` → `2`, `3`… (un nombre entier qui monte toujours) et `versionName "1.0"` → `"1.0.1"`…

## 3. Le fichier signé (.aab)

1. `npm run mobile:android` : Android Studio s'ouvre.
2. Menu **Build › Generate Signed App Bundle or APK** › **Android App Bundle** › Next.
3. **Create new…** (la première fois) : créez la clé d'envoi `archfield-envoi.jks` **hors du dossier du projet**, par
   exemple `C:\Users\Sidney\Cles\archfield-envoi.jks`, avec un mot de passe fort.
   **Sauvegardez ce fichier et son mot de passe** (gestionnaire de mots de passe + clé USB). Le dépôt refuse les fichiers
   `.jks` : il ne doit jamais aller sur GitHub.
4. Variante **release** › Create. Le fichier est dans `apps/mobile/android/app/release/app-release.aab`.

Google garde la vraie clé de signature (« Play App Signing ») : si la clé d'envoi est perdue, Google peut la remplacer,
mais c'est long. Gardez-la bien.

## 4. La fiche de l'application

Dans la Console › **Créer une application** : nom « Archfield », langue français, application gratuite.

| Rubrique | Quoi mettre |
|---|---|
| Règles de confidentialité | `https://archfield.fr/v1/confidentialite` |
| Accès à l'application | un compte de test (e-mail + mot de passe) pour les vérificateurs de Google |
| Sécurité des données | collecte : nom, e-mail, téléphone, photos, messages ; chiffrées en transit ; suppression du compte dans l'application (Compte › Supprimer mon compte) et, pour le lien web demandé par Google, `https://archfield.fr/v1/compte` ; pas de partage avec des tiers ; pas de publicité |
| Public cible | 18 ans et plus |
| Catégorie | Maison et intérieur (ou Productivité) |
| Fiche | icône 512 px : `apps/app/public/icon-512.png` ; bannière 1024 × 500 ; 2 à 8 captures d'écran du téléphone |
| Autorisations | caméra (photos du rapport), notifications, position (vérifier que la photo est prise sur le chantier), micro (déclaré par le projet ; à retirer du manifeste s'il ne sert pas en V1) |

## 5. Le test fermé

1. **Tester › Test fermé › Créer un canal** (« Bêta »).
2. **Testeurs** : une liste d'adresses Gmail (au moins 12 pour un compte personnel ; prévoyez-en 15 à 20, certains ne
   s'inscrivent jamais). Famille, amis de la diaspora, chefs de chantier partenaires.
3. **Créer une version** › envoyez le `.aab` › notes de version › Enregistrer › **Envoyer pour examen**
   (quelques heures à quelques jours).
4. Envoyez aux testeurs le **lien d'inscription** affiché par la Console : ils acceptent, puis installent depuis
   Google Play. Ils doivent rester inscrits 14 jours ; demandez-leur de s'en servir et de faire des retours.
5. Au bout des 14 jours : **Demander l'accès à la production** (questionnaire sur le test), puis publication.

## 6. Mettre à jour l'application Android

La plupart des changements (écrans, textes, fonctions) arrivent **sans nouvelle version sur Google Play** : l'application
ouvre le site, il suffit de mettre le site à jour. Une nouvelle version n'est nécessaire que si on change la partie
native (icône, raccourcis, nouvelle extension Capacitor, autorisations) : étapes 2 et 3, puis nouvelle version.
