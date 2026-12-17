// Notifications push vers l'application Android (Firebase Cloud Messaging, API HTTP v1).
//
// Sans configuration, rien n'est envoyé : les appareils sont enregistrés quand même, et tout marche dès que la clé est là.
// Configuration (dans .env ou sur le serveur, jamais dans le dépôt) :
//   FCM_SERVICE_ACCOUNT_FILE=/chemin/vers/compte-de-service.json   (Firebase › Paramètres du projet › Comptes de service)
// ou FCM_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
const crypto = require("node:crypto");
const fs = require("node:fs");
const { db, all, run } = require("./db");

db.exec(`
CREATE TABLE IF NOT EXISTS devices (
  token TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'android',
  created_at TEXT NOT NULL,
  seen_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS devices_owner ON devices(owner);
`);

// Le propriétaire d'un appareil : "a:12" pour un compte entreprise ou chef de chantier, "s:34" pour le client du chantier 34.
const ownerOfArtisan = (id) => `a:${Number(id)}`;
const ownerOfSiteClient = (siteId) => `s:${Number(siteId)}`;

const TOKEN_RE = /^[A-Za-z0-9_:\-.]{20,4096}$/;
function register(owner, token, platform = "android") {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  const now = new Date().toISOString();
  run(
    "INSERT INTO devices (token, owner, platform, created_at, seen_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(token) DO UPDATE SET owner = excluded.owner, platform = excluded.platform, seen_at = excluded.seen_at",
    token, owner, platform === "ios" ? "ios" : "android", now, now
  );
  return true;
}
const unregister = (token) => run("DELETE FROM devices WHERE token = ?", String(token || ""));
const devicesOf = (owner) => all("SELECT token FROM devices WHERE owner = ?", owner).map((d) => d.token);

function serviceAccount() {
  try {
    if (process.env.FCM_SERVICE_ACCOUNT_JSON) return JSON.parse(process.env.FCM_SERVICE_ACCOUNT_JSON);
    if (process.env.FCM_SERVICE_ACCOUNT_FILE) return JSON.parse(fs.readFileSync(process.env.FCM_SERVICE_ACCOUNT_FILE, "utf8"));
  } catch (e) {
    console.error("push : compte de service Firebase illisible", e.message);
  }
  return null;
}
const pushEnabled = () => !!serviceAccount();

// Jeton d'accès Google (OAuth 2.0, JWT signé avec la clé du compte de service), gardé 50 minutes.
let cached = null;
async function accessToken(sa) {
  if (cached && cached.exp > Date.now()) return cached.token;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const sig = crypto.sign("RSA-SHA256", Buffer.from(unsigned), sa.private_key).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` })
  });
  if (!res.ok) throw new Error(`jeton Google refusé (${res.status})`);
  const j = await res.json();
  cached = { token: j.access_token, exp: Date.now() + 50 * 60e3 };
  return cached.token;
}

// Le contenu reste court : pas de montant ni de détail sensible sur l'écran verrouillé, seulement de quoi ouvrir l'app.
async function sendTo(owner, { title, body, url, channel = "chantier" }) {
  const tokens = devicesOf(owner);
  const sa = tokens.length ? serviceAccount() : null;
  if (!sa) return 0;
  let sent = 0;
  try {
    const bearer = await accessToken(sa);
    for (const token of tokens) {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: String(title).slice(0, 80), body: String(body || "").slice(0, 160) },
            data: { url: String(url || "/") },
            android: { priority: "high", notification: { channel_id: channel, tag: channel } }
          }
        })
      });
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 400) unregister(token); // appareil désinstallé ou jeton périmé
    }
  } catch (e) {
    console.error("push :", e.message);
  }
  return sent;
}

module.exports = { register, unregister, sendTo, devicesOf, pushEnabled, ownerOfArtisan, ownerOfSiteClient };
