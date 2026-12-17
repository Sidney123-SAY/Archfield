// Sprint 4 : notifications sur le téléphone (application Android et iPhone).
//
// Les textes restent courts et sans montant : ils s'affichent sur l'écran verrouillé. Toucher la notification ouvre
// l'écran concerné de l'application (data.url, une adresse de l'application seulement).
// Sans clé Firebase, rien ne part, mais les téléphones sont enregistrés ; hors production, les envois sont gardés
// dans `outbox` pour les tests.
const { query, all } = require("./db");
const fcm = require("../api/fcm");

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

// Prévient les personnes qui suivent encore le chantier (jamais l'auteur de l'action).
//   who : "owners" (le client), "onsite" (chef ou proche), "all", ou un tableau d'identifiants.
async function members(projectId, who, exceptUserId) {
  const ids = Array.isArray(who) ? who : null;
  return all(`SELECT d.token, d.user_id FROM project_members m JOIN devices d ON d.user_id = m.user_id
    WHERE m.project_id = $1 AND m.removed_at IS NULL AND m.user_id <> $2
      AND ($3::text = 'all' OR ($3::text = 'owners' AND m.role = 'owner') OR ($3::text = 'onsite' AND m.role = 'onsite') OR m.user_id = ANY($4::uuid[]))`,
  [projectId, exceptUserId || "00000000-0000-0000-0000-000000000000", ids ? "ids" : who, ids || []]);
}

async function send(projectId, who, exceptUserId, { title, body, path }) {
  const rows = await members(projectId, who, exceptUserId);
  if (!rows.length) return 0;
  const msg = { title, body, url: `/v1${path}` };
  if (!PROD) outbox.push({ ...msg, users: [...new Set(rows.map((r) => r.user_id))] });
  return fcm.deliver(rows.map((r) => r.token), msg, unregister);
}
// Sans attendre : une notification qui échoue ne doit jamais faire échouer la requête.
const later = (...args) => { send(...args).catch((e) => console.error("notification :", e.message)); };

module.exports = { register, unregister, send, later, outbox };
