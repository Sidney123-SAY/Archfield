// Sprint 4 : notifications sur le téléphone (application Android et iPhone par Firebase) et, depuis, notifications
// web (iPhone avec Archfield sur l'écran d'accueil, navigateurs des ordinateurs : webpush.js).
//
// Les textes restent courts et sans montant : ils s'affichent sur l'écran verrouillé. Toucher la notification ouvre
// l'écran concerné de l'application (data.url, une adresse de l'application seulement).
// Sans clé Firebase, rien ne part, mais les téléphones sont enregistrés ; hors production, les envois sont gardés
// dans `outbox` pour les tests.
const { query, all } = require("./db");
const fcm = require("../api/fcm");
const webpush = require("./webpush");

const PROD = process.env.NODE_ENV === "production";
const TOKEN_RE = /^[A-Za-z0-9_:\-.]{20,4096}$/;
const outbox = [];

async function register(userId, token, platform) {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  await query(`INSERT INTO devices (token, user_id, platform) VALUES ($1, $2, $3)
    ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, platform = excluded.platform, seen_at = now()`,
  [token, userId, platform === "ios" ? "ios" : "android"]);
  return true;
}
const unregister = (token) => query("DELETE FROM devices WHERE token = $1", [String(token || "")]);

async function registerWeb(userId, subscription) {
  const s = webpush.valid(subscription);
  if (!s) return false;
  await query(`INSERT INTO web_push (endpoint, user_id, p256dh, auth) VALUES ($1, $2, $3, $4)
    ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = now()`,
  [s.endpoint, userId, s.p256dh, s.auth]);
  return true;
}
const unregisterWeb = (endpoint) => query("DELETE FROM web_push WHERE endpoint = $1", [String(endpoint || "")]);

// Envoie à tous les appareils des personnes : téléphones (Firebase) et navigateurs (web). Renvoie le nombre d'envois.
async function devicesOf(userIds) {
  const [phones, browsers] = await Promise.all([
    all("SELECT token, user_id FROM devices WHERE user_id = ANY($1::uuid[])", [userIds]),
    all("SELECT endpoint, p256dh, auth, user_id FROM web_push WHERE user_id = ANY($1::uuid[])", [userIds])
  ]);
  return { phones, browsers, users: [...new Set([...phones, ...browsers].map((r) => r.user_id))] };
}
async function deliver({ phones, browsers }, msg) {
  const [a, b] = await Promise.all([
    phones.length ? fcm.deliver(phones.map((r) => r.token), msg, unregister) : 0,
    browsers.length ? webpush.deliver(browsers, msg, unregisterWeb) : 0
  ]);
  return a + b;
}

// Prévient les personnes qui suivent encore le chantier (jamais l'auteur de l'action).
//   who : "owners" (le client), "onsite" (chef ou proche), "all", ou un tableau d'identifiants.
async function members(projectId, who, exceptUserId) {
  const ids = Array.isArray(who) ? who : null;
  const rows = await all(`SELECT DISTINCT m.user_id FROM project_members m
    WHERE m.project_id = $1 AND m.removed_at IS NULL AND m.user_id <> $2
      AND ($3::text = 'all' OR ($3::text = 'owners' AND m.role = 'owner') OR ($3::text = 'onsite' AND m.role = 'onsite') OR m.user_id = ANY($4::uuid[]))`,
  [projectId, exceptUserId || "00000000-0000-0000-0000-000000000000", ids ? "ids" : who, ids || []]);
  return rows.map((r) => r.user_id);
}

async function send(projectId, who, exceptUserId, { title, body, path }) {
  const userIds = await members(projectId, who, exceptUserId);
  const d = userIds.length ? await devicesOf(userIds) : null;
  if (!d?.users.length) return 0;
  const msg = { title, body, url: `/v1${path}` };
  if (!PROD) outbox.push({ ...msg, users: d.users });
  return deliver(d, msg);
}
// Sans attendre : une notification qui échoue ne doit jamais faire échouer la requête.
const later = (...args) => { send(...args).catch((e) => console.error("notification :", e.message)); };

// Notification d'essai vers les appareils de la personne elle-même (bouton du Compte) : pour vérifier que tout est
// bien branché, sans attendre une vraie nouveauté sur un chantier. Les navigateurs n'ont besoin d'aucune clé Firebase.
async function test(userId) {
  const d = await devicesOf([userId]);
  const devices = d.phones.length + d.browsers.length;
  const configured = d.browsers.length > 0 || fcm.enabled();
  const msg = { title: "Archfield", body: "Les notifications fonctionnent sur cet appareil.", url: "/v1/compte" };
  if (devices && !PROD) outbox.push({ ...msg, users: [userId] });
  if (!fcm.enabled()) d.phones = []; // sans clé Firebase, seuls les navigateurs reçoivent
  const sent = devices && configured ? await deliver(d, msg) : 0;
  return { devices, configured, sent };
}

module.exports = { register, unregister, registerWeb, unregisterWeb, send, later, test, outbox };
