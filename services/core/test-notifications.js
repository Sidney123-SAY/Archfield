// Vérifie que les notifications (Firebase) sont bien branchées, sans rien envoyer à personne :
//   npm run test-notifications
// 1. la clé du serveur (FCM_SERVICE_ACCOUNT_FILE dans .env) : lisible, complète, acceptée par Google ;
// 2. le fichier de l'application Android (apps/mobile/android/app/google-services.json) : présent, bon nom de paquet,
//    même projet Firebase que la clé du serveur.
// N'affiche jamais de clé : seulement le nom du projet, l'adresse du compte de service et oui/non.
// Ensuite, l'essai réel se fait dans l'application : Compte › Tester les notifications.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PACKAGE = "com.archfield.app";
const GS = path.join(__dirname, "..", "..", "apps", "mobile", "android", "app", "google-services.json");
let problems = 0;
const ok = (m) => console.log("  ✔ " + m);
const ko = (m, fix) => { problems++; console.log("  ✘ " + m + (fix ? "\n      → " + fix : "")); };

(async () => {
  console.log("\n1. Clé du serveur (FCM_SERVICE_ACCOUNT_FILE)");
  let sa = null;
  const file = process.env.FCM_SERVICE_ACCOUNT_FILE;
  if (!file && !process.env.FCM_SERVICE_ACCOUNT_JSON) {
    ko("FCM_SERVICE_ACCOUNT_FILE absent de .env", "Firebase › ⚙ Paramètres du projet › Comptes de service › Générer une nouvelle clé privée, enregistrez le fichier hors du projet, puis ajoutez dans .env : FCM_SERVICE_ACCOUNT_FILE=C:\\Users\\VOUS\\Cles\\firebase-archfield.json");
  } else {
    try {
      sa = JSON.parse(process.env.FCM_SERVICE_ACCOUNT_JSON || fs.readFileSync(file, "utf8"));
      if (sa.type !== "service_account" || !sa.private_key || !sa.client_email || !sa.project_id) { ko("ce fichier n'est pas une clé de compte de service Firebase", "téléchargez-la dans Comptes de service (pas le fichier google-services.json)"); sa = null; }
      else ok(`clé lue : projet « ${sa.project_id} », compte ${sa.client_email}`);
    } catch (e) {
      ko(`fichier illisible (${e.code === "ENOENT" ? "introuvable à cet emplacement" : e.message})`, "vérifiez le chemin dans .env (sous Windows : C:\\Users\\...\\fichier.json)");
    }
  }
  if (sa) {
    try {
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const now = Math.floor(Date.now() / 1000);
      const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 600 })}`;
      const sig = crypto.sign("RSA-SHA256", Buffer.from(unsigned), sa.private_key).toString("base64url");
      const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }) });
      if (r.ok) ok("Google accepte la clé : le serveur peut envoyer des notifications");
      else ko(`Google refuse la clé (erreur ${r.status})`, "clé supprimée ou révoquée : générez-en une nouvelle dans Comptes de service");
    } catch (e) {
      ko("impossible de joindre Google (" + e.message + ")", "vérifiez la connexion Internet de ce PC");
    }
  }

  console.log("\n2. Application Android (google-services.json)");
  if (!fs.existsSync(GS)) {
    ko("google-services.json absent de apps/mobile/android/app/", `Firebase › Ajouter une application › Android, nom de paquet ${PACKAGE}, téléchargez le fichier et placez-le dans ce dossier`);
  } else {
    try {
      const gs = JSON.parse(fs.readFileSync(GS, "utf8"));
      const pid = gs.project_info?.project_id;
      const pkgs = (gs.client || []).map((c) => c.client_info?.android_client_info?.package_name);
      ok(`fichier présent : projet « ${pid} »`);
      if (pkgs.includes(PACKAGE)) ok(`application ${PACKAGE} déclarée`);
      else ko(`application ${PACKAGE} absente (trouvé : ${pkgs.join(", ") || "aucune"})`, `ajoutez une application Android avec le nom de paquet exact ${PACKAGE}, puis retéléchargez le fichier`);
      if (sa && pid && pid !== sa.project_id) ko(`projets différents : l'application est sur « ${pid} », la clé du serveur sur « ${sa.project_id} »`, "les deux fichiers doivent venir du même projet Firebase");
      else if (sa && pid) ok("même projet Firebase que la clé du serveur");
    } catch (e) {
      ko("google-services.json illisible (" + e.message + ")", "retéléchargez-le depuis Firebase");
    }
  }

  console.log(problems
    ? `\n${problems} point(s) à corriger.`
    : "\nTout est branché. Relancez npm start, recompilez l'application (npm run mobile:local, puis ▶ dans Android Studio),\nacceptez les notifications sur le téléphone, puis Compte › Tester les notifications.");
  process.exitCode = problems ? 1 : 0; // pas de process.exit() : sous Windows il coupe une connexion réseau encore en fermeture et Node affiche « Assertion failed »
})();
