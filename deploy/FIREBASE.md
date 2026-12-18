# Brancher les notifications (Firebase) — 15 minutes, gratuit

Le code est prêt : il ne manque que le projet Firebase et ses deux fichiers. Ils se créent avec le compte Google du
projet (arcfield7@gmail.com) et **ne vont jamais sur GitHub ni dans une conversation** : le dépôt les refuse.

## 1. Créer le projet

1. console.firebase.google.com, connecté avec le compte Google du projet.
2. **Créer un projet** › nom : `Archfield` › **désactivez Google Analytics** (inutile) › Créer.

## 2. L'application Android → `google-services.json`

1. Page d'accueil du projet › icône **Android** (« Ajouter une application »).
2. Nom du package Android : **`com.archfield.app`** (exactement : il ne pourra plus changer). Surnom : `Archfield Android`.
   Laissez le certificat SHA-1 vide › Enregistrer l'application.
3. **Télécharger google-services.json**, puis placez-le dans :
   `C:\Users\Sidney\Arcfield\apps\mobile\android\app\google-services.json`
4. Ignorez les étapes suivantes de l'assistant (« Ajouter le SDK ») : c'est déjà fait dans le projet. Cliquez jusqu'à la fin.

## 3. La clé du serveur → `FCM_SERVICE_ACCOUNT_FILE`

1. ⚙ (en haut à gauche) › **Paramètres du projet** › onglet **Comptes de service** › **Générer une nouvelle clé privée**.
2. Enregistrez le fichier **hors du dossier du projet**, par exemple `C:\Users\Sidney\Cles\firebase-archfield.json`.
   Rangez-en une copie dans Bitwarden (pièce jointe), pas ailleurs.
3. Dans `C:\Users\Sidney\Arcfield\.env`, ajoutez la ligne :
   ```
   FCM_SERVICE_ACCOUNT_FILE=C:\Users\Sidney\Cles\firebase-archfield.json
   ```

## 4. Vérifier

```powershell
cd C:\Users\Sidney\Arcfield
npm run test-notifications
```

Chaque ligne doit avoir ✔ (clé lue et acceptée par Google, fichier Android présent, même projet). Sinon, la commande
dit quoi corriger. Elle n'affiche jamais de clé.

## 5. Essayer sur le téléphone

```powershell
npm run app:build
npm run mobile:local
npm start
```

Puis ▶ dans Android Studio (désinstallez d'abord l'ancienne version de l'application sur le téléphone). Connectez-vous,
acceptez « Être prévenu tout de suite ? », puis **Compte › Tester les notifications** : la notification arrive en
quelques secondes, même application fermée.

## Sur le serveur, plus tard

Même clé, déposée dans `data/` du serveur : voir [HEBERGEMENT.md](HEBERGEMENT.md), étape 6.
Pour l'iPhone, Firebase demandera en plus la clé Apple (APNs) : voir [IPHONE.md](IPHONE.md).
