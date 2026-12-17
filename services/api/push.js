// Notifications push vers l'application Android (Firebase Cloud Messaging, API HTTP v1).
//
// Sans configuration, rien n'est envoyé : les appareils sont enregistrés quand même, et tout marche dès que la clé est là.
// Configuration (dans .env ou sur le serveur, jamais dans le dépôt) :
//   FCM_SERVICE_ACCOUNT_FILE=/chemin/vers/compte-de-service.json   (Firebase › Paramètres du projet › Comptes de service)
// ou FCM_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
const fcm = require("./fcm");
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

const pushEnabled = fcm.enabled;

const sendTo = (owner, msg) => fcm.deliver(devicesOf(owner), msg, unregister);

module.exports = { register, unregister, sendTo, devicesOf, pushEnabled, ownerOfArtisan, ownerOfSiteClient };
