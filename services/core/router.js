// API V1 d'Archfield (montée sur /api/v2) : comptes, chantiers, personnes qui suivent, invitations, retrait d'accès.
//
// Authentification : cookie de session (site web) ou en-tête « Authorization: Bearer <jeton> » (application mobile).
// Les requêtes qui modifient des données avec le cookie doivent venir du site lui-même (protection CSRF).
const express = require("express");
const { query, one, all, tx, ready } = require("./db");
const S = require("./security");
const codes = require("./codes");
const notify = require("./notify");
const webpush = require("./webpush");

const PROD = process.env.NODE_ENV === "production";
const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const SESSION_DAYS = 60, INVITE_DAYS = 14, COOKIE = "af_s";

const r = express.Router();
r.use(express.json({ limit: "100kb" }));
r.use((req, res, next) => ready().then(() => next(), next));

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max = 120) => String(v ?? "").trim().slice(0, max);

/* ---------------------------------------------------------------- sessions */
function readToken(req) {
  const h = req.headers.authorization || "";
  if (h.startsWith("Bearer ")) return { token: h.slice(7).trim(), bearer: true };
  const m = (req.headers.cookie || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? { token: decodeURIComponent(m[1]), bearer: false } : null;
}
async function startSession(res, userId, device = "") {
  const token = S.newToken();
  await query("INSERT INTO sessions (token_hash, user_id, device, expires_at) VALUES ($1, $2, $3, now() + make_interval(days => $4))", [S.sha(token), userId, str(device, 80), SESSION_DAYS]);
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${PROD ? "; Secure" : ""}`);
  return token;
}
const clearCookie = (res) => res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${PROD ? "; Secure" : ""}`);

// Lit la session si elle existe (req.user), sans l'exiger.
r.use(wrap(async (req, res, next) => {
  const t = readToken(req);
  req.viaBearer = !!t?.bearer;
  if (t?.token) {
    const s = await one("SELECT u.* , s.token_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()", [S.sha(t.token)]);
    if (s) { req.user = s; req.sessionHash = s.token_hash; }
  }
  // CSRF : avec le cookie, une modification doit venir du site lui-même.
  if (!req.viaBearer && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    let host = null;
    try { host = req.headers.origin ? new URL(req.headers.origin).host : req.headers.host; } catch {}
    if (host !== req.headers.host) return res.status(403).json({ error: "Requête refusée." });
  }
  next();
}));
const auth = (req, res, next) => (req.user ? next() : res.status(401).json({ error: "Connectez-vous pour continuer." }));

const publicUser = (u) => ({
  id: u.id, first_name: u.first_name, last_name: u.last_name, email: u.email, phone: u.phone,
  email_verified: !!u.email_verified_at, phone_verified: !!u.phone_verified_at, created_at: u.created_at,
  tutorial_seen: !!u.tutorial_seen_at
});
// Le moyen de confirmation : celui que la personne choisit (via = "sms" ou "email"), sinon le téléphone si les SMS
// marchent, sinon l'e-mail (codes.targetOf). Confirmer l'un des deux suffit.
const verifyTarget = (u, via) => {
  const target = via === "email" && u.email ? u.email : via === "sms" && u.phone ? u.phone : codes.targetOf(u);
  return target === u.phone ? { target, purpose: "verify_phone", via: "sms" } : { target, purpose: "verify_email", via: "email" };
};

/* ---------------------------------------------------------------- comptes */
r.post("/auth/register", S.limit("register", 10, 60 * 60e3), wrap(async (req, res) => {
  const b = req.body || {};
  const first_name = str(b.first_name, 60), last_name = str(b.last_name, 60);
  if (!first_name || !last_name) fail(400, "Indiquez votre prénom et votre nom.");
  const email = b.email ? S.normalizeEmail(b.email) : null;
  if (b.email && !email) fail(400, "Cette adresse e-mail n'est pas valide.");
  const phone = b.phone ? S.normalizePhone(b.phone) : null;
  if (b.phone && !phone) fail(400, "Ce numéro n'est pas valide. Écrivez-le avec l'indicatif, par exemple +229 97 00 00 00.");
  if (!email && !phone) fail(400, "Indiquez une adresse e-mail ou un numéro de téléphone.");
  const problem = S.passwordProblem(b.password);
  if (problem) fail(400, problem);
  if (b.password_confirm !== undefined && b.password_confirm !== b.password) fail(400, "Les deux mots de passe ne correspondent pas.");
  if (await one("SELECT 1 FROM users WHERE email = $1 OR phone = $2", [email, phone])) fail(409, "Un compte existe déjà avec cet e-mail ou ce numéro. Connectez-vous.");
  const user = await one("INSERT INTO users (first_name, last_name, email, phone, password_hash) VALUES ($1, $2, $3, $4, $5) RETURNING *",
    [first_name, last_name, email, phone, await S.hashPassword(b.password)]);
  const token = await startSession(res, user.id, req.headers["user-agent"]);
  const v = verifyTarget(user, b.verify_via);
  const sent = await codes.send(v.target, v.purpose).catch(() => ({}));
  res.status(201).json({ user: publicUser(user), token, verify: { via: v.via, to: v.target, ...sent } });
}));

r.post("/auth/verify/send", auth, S.limit("verify-send", 10, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  const v = verifyTarget(req.user, req.body?.via);
  res.json({ via: v.via, to: v.target, ...(await codes.send(v.target, v.purpose)) });
}));
r.post("/auth/verify", auth, S.limit("verify", 20, 15 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  const v = verifyTarget(req.user, req.body?.via);
  await codes.check(v.target, v.purpose, req.body?.code);
  const col = v.purpose === "verify_phone" ? "phone_verified_at" : "email_verified_at";
  const user = await one(`UPDATE users SET ${col} = now() WHERE id = $1 RETURNING *`, [req.user.id]);
  res.json({ user: publicUser(user) });
}));

// Connexion : e-mail ou téléphone, et mot de passe.
const findByLogin = (login) => {
  const email = S.normalizeEmail(login), phone = S.normalizePhone(login);
  return email ? one("SELECT * FROM users WHERE email = $1", [email]) : phone ? one("SELECT * FROM users WHERE phone = $1", [phone]) : null;
};
r.post("/auth/login", S.limit("login", 20, 15 * 60e3), wrap(async (req, res) => {
  const user = await findByLogin(req.body?.login);
  const ok = await S.checkPassword(req.body?.password, user?.password_hash || S.DUMMY);
  if (!user || !ok) fail(401, "E-mail, téléphone ou mot de passe incorrect.");
  const token = await startSession(res, user.id, req.headers["user-agent"]);
  res.json({ user: publicUser(user), token });
}));

// Connexion par code, et mot de passe oublié : la réponse est la même que le compte existe ou non.
r.post("/auth/code/send", S.limit("code-send", 8, 60 * 60e3), wrap(async (req, res) => {
  const purpose = req.body?.purpose === "reset" ? "reset" : "login";
  const user = await findByLogin(req.body?.login);
  let out = { wait: codes.RESEND_S };
  if (user) out = await codes.send(user.phone || user.email, purpose);
  res.json({ sent: true, ...out });
}));
r.post("/auth/code/login", S.limit("code-login", 20, 15 * 60e3), wrap(async (req, res) => {
  const user = await findByLogin(req.body?.login);
  if (!user) fail(400, "Code incorrect. Vérifiez les 6 chiffres reçus.");
  await codes.check(user.phone || user.email, "login", req.body?.code);
  const token = await startSession(res, user.id, req.headers["user-agent"]);
  res.json({ user: publicUser(user), token });
}));
r.post("/auth/password/reset", S.limit("reset", 10, 15 * 60e3), wrap(async (req, res) => {
  const user = await findByLogin(req.body?.login);
  if (!user) fail(400, "Code incorrect. Vérifiez les 6 chiffres reçus.");
  const problem = S.passwordProblem(req.body?.password);
  if (problem) fail(400, problem);
  await codes.check(user.phone || user.email, "reset", req.body?.code);
  await query("UPDATE users SET password_hash = $1 WHERE id = $2", [await S.hashPassword(req.body.password), user.id]);
  await query("DELETE FROM sessions WHERE user_id = $1", [user.id]); // les anciennes sessions sont fermées partout
  const token = await startSession(res, user.id, req.headers["user-agent"]);
  res.json({ user: publicUser(user), token });
}));

r.post("/auth/logout", wrap(async (req, res) => {
  // Ce téléphone ne reçoit plus les notifications du compte.
  if (req.body?.device_token) await notify.unregister(req.body.device_token);
  if (req.body?.web_endpoint) await notify.unregisterWeb(req.body.web_endpoint);
  if (req.sessionHash) await query("DELETE FROM sessions WHERE token_hash = $1", [req.sessionHash]);
  clearCookie(res);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- téléphones (notifications) */
r.post("/devices", auth, S.limit("device", 30, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  if (!(await notify.register(req.user.id, req.body?.token, req.body?.platform))) fail(400, "Jeton de notification invalide.");
  res.json({ ok: true });
}));
r.post("/devices/test", auth, S.limit("device-test", 6, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  const t = await notify.test(req.user.id);
  if (!t.devices) fail(409, "Aucun appareil n'est abonné aux notifications pour ce compte. Activez-les d'abord (sur iPhone : Archfield doit être ouvert depuis l'écran d'accueil).");
  if (!t.configured) fail(503, "Les notifications ne sont pas encore branchées sur le serveur (clé Firebase manquante).");
  if (!t.sent) fail(502, "L'envoi a été refusé. Désactivez puis réactivez les notifications, et réessayez.");
  res.json({ ok: true, sent: t.sent });
}));
// Notifications web : clé publique du serveur, abonnement d'un navigateur, désabonnement.
r.get("/push/web/key", (req, res) => res.json({ key: webpush.publicKey() }));
r.post("/push/web", auth, S.limit("device", 30, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  if (!(await notify.registerWeb(req.user.id, req.body?.subscription))) fail(400, "Abonnement aux notifications invalide.");
  res.json({ ok: true });
}));
r.post("/push/web/remove", wrap(async (req, res) => {
  await notify.unregisterWeb(req.body?.endpoint);
  res.json({ ok: true });
}));
r.post("/devices/remove", wrap(async (req, res) => {
  await notify.unregister(req.body?.token);
  res.json({ ok: true });
}));

r.get("/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));
r.patch("/me", auth, wrap(async (req, res) => {
  const first_name = str(req.body?.first_name, 60) || req.user.first_name, last_name = str(req.body?.last_name, 60) || req.user.last_name;
  res.json({ user: publicUser(await one("UPDATE users SET first_name = $1, last_name = $2 WHERE id = $3 RETURNING *", [first_name, last_name, req.user.id])) });
}));
// Suppression du compte (exigée par Apple et Google) : mot de passe demandé. Les chantiers créés par ce compte sont
// supprimés avec lui ; les personnes qui les suivaient perdent l'accès.
r.delete("/me", auth, S.limit("delete-me", 5, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  if (!(await S.checkPassword(req.body?.password, req.user.password_hash))) fail(403, "Mot de passe incorrect.");
  // Les photos et documents des chantiers créés par ce compte sont effacés du disque, pas seulement de la base.
  const stored = await all("SELECT f.storage_key FROM files f JOIN projects p ON p.id = f.project_id WHERE p.owner_id = $1", [req.user.id]);
  await query("DELETE FROM users WHERE id = $1", [req.user.id]);
  require("./suivi").removeStored(stored.map((f) => f.storage_key));
  clearCookie(res);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- chantiers */
const KINDS = ["neuf", "renovation", "extension"];
const publicProject = (p) => ({ id: p.id, name: p.name, city: p.city, country: p.country, kind: p.kind, budget: p.budget === null ? null : Number(p.budget), currency: p.currency, created_at: p.created_at, finished_at: p.finished_at });

// L'accès d'une personne à un chantier : null si aucun ; removed si on l'a retirée.
async function membership(projectId, userId) {
  if (!/^[0-9a-f-]{36}$/i.test(String(projectId))) return null;
  return one("SELECT m.*, p.owner_id FROM project_members m JOIN projects p ON p.id = m.project_id WHERE m.project_id = $1 AND m.user_id = $2", [projectId, userId]);
}
async function mustAccess(req, { owner = false } = {}) {
  const m = await membership(req.params.id, req.user.id);
  if (!m || m.removed_at) fail(404, "Chantier introuvable.");
  if (owner && m.role !== "owner") fail(403, "Seul le propriétaire du chantier peut faire cela.");
  return m;
}

r.post("/projects", auth, S.limit("project-create", 30, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 80);
  if (!name) fail(400, "Donnez un nom à votre chantier.");
  const kind = KINDS.includes(b.kind) ? b.kind : "neuf";
  const budget = b.budget === undefined || b.budget === null || b.budget === "" ? null : Math.round(Number(b.budget));
  if (budget !== null && !(budget >= 0 && budget < 1e13)) fail(400, "Le budget n'est pas valide.");
  const currency = /^[A-Z]{3}$/.test(b.currency || "") ? b.currency : "XOF";
  const p = await tx(async (t) => {
    const p = (await t.query("INSERT INTO projects (owner_id, name, city, country, kind, budget, currency) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *",
      [req.user.id, name, str(b.city, 80), str(b.country, 2).toUpperCase(), kind, budget, currency])).rows[0];
    await t.query("INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner')", [p.id, req.user.id]);
    return p;
  });
  res.status(201).json({ project: { ...publicProject(p), my_role: "owner" } });
}));

// Mes chantiers : ceux que je suis (les plus récents d'abord), et ceux dont on m'a retiré (sauf si je les ai masqués).
r.get("/projects", auth, wrap(async (req, res) => {
  const rows = await all(`SELECT p.*, m.role, m.label, m.joined_at, m.removed_at, m.hidden_at, u.first_name AS removed_by_name
    FROM project_members m JOIN projects p ON p.id = m.project_id LEFT JOIN users u ON u.id = m.removed_by
    WHERE m.user_id = $1 AND m.hidden_at IS NULL ORDER BY COALESCE(m.removed_at, p.created_at) DESC`, [req.user.id]);
  // Dernière photo de chaque chantier suivi (affiche de l'accueil).
  const activeIds = rows.filter((p) => !p.removed_at).map((p) => p.id);
  const photos = activeIds.length ? await all(`SELECT DISTINCT ON (r.project_id) r.project_id, p.file_id FROM reports r
    JOIN report_photos p ON p.report_id = r.id WHERE r.project_id = ANY($1::uuid[]) ORDER BY r.project_id, r.created_at DESC, p.position`, [activeIds]) : [];
  const { signed } = require("./suivi");
  const photoOf = Object.fromEntries(photos.map((x) => [x.project_id, signed(x.file_id)]));
  res.json({
    projects: rows.map((p) => p.removed_at
      ? { id: p.id, name: p.name, city: p.city, status: "removed", removed_at: p.removed_at, removed_by: p.removed_by_name }
      : { ...publicProject(p), status: p.finished_at ? "finished" : "active", my_role: p.role, my_label: p.label, photo: photoOf[p.id] || null })
  });
}));

r.get("/projects/:id", auth, wrap(async (req, res) => {
  const m = await membership(req.params.id, req.user.id);
  if (!m) fail(404, "Chantier introuvable.");
  const p = await one("SELECT * FROM projects WHERE id = $1", [req.params.id]);
  if (m.removed_at) {
    // Retiré : qui, quand, et rien d'autre du chantier (ses propres derniers envois viendront avec les rapports).
    const by = m.removed_by ? await one("SELECT first_name, last_name FROM users WHERE id = $1", [m.removed_by]) : null;
    return res.json({ project: { id: p.id, name: p.name, city: p.city }, status: "removed", removed_at: m.removed_at, removed_by: by ? `${by.first_name} ${by.last_name}` : null });
  }
  res.json({ project: { ...publicProject(p), my_role: m.role, my_label: m.label }, status: p.finished_at ? "finished" : "active" });
}));

r.patch("/projects/:id", auth, wrap(async (req, res) => {
  await mustAccess(req, { owner: true });
  const b = req.body || {}, p = await one("SELECT * FROM projects WHERE id = $1", [req.params.id]);
  const name = b.name !== undefined ? str(b.name, 80) || p.name : p.name;
  const city = b.city !== undefined ? str(b.city, 80) : p.city;
  const kind = KINDS.includes(b.kind) ? b.kind : p.kind;
  const budget = b.budget === undefined ? p.budget : b.budget === null || b.budget === "" ? null : Math.round(Number(b.budget));
  if (budget !== null && !(Number(budget) >= 0 && Number(budget) < 1e13)) fail(400, "Le budget n'est pas valide.");
  const finished_at = b.finished === true ? p.finished_at || new Date() : b.finished === false ? null : p.finished_at;
  const out = await one("UPDATE projects SET name = $1, city = $2, kind = $3, budget = $4, finished_at = $5 WHERE id = $6 RETURNING *", [name, city, kind, budget, finished_at, p.id]);
  res.json({ project: { ...publicProject(out), my_role: "owner" } });
}));

// La personne retirée peut masquer le chantier de sa liste.
r.post("/projects/:id/hide", auth, wrap(async (req, res) => {
  const m = await membership(req.params.id, req.user.id);
  if (!m || !m.removed_at) fail(409, "Seul un chantier dont on vous a retiré peut être masqué.");
  await query("UPDATE project_members SET hidden_at = now() WHERE project_id = $1 AND user_id = $2", [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

/* ---------------------------------------------------------------- personnes */
r.get("/projects/:id/members", auth, wrap(async (req, res) => {
  const m = await mustAccess(req);
  const rows = await all(`SELECT m.user_id, m.role, m.label, m.joined_at, m.removed_at, u.first_name, u.last_name, u.phone
    FROM project_members m JOIN users u ON u.id = m.user_id WHERE m.project_id = $1 ${m.role === "owner" ? "" : "AND m.removed_at IS NULL"}
    ORDER BY (m.role = 'owner') DESC, m.removed_at NULLS FIRST, m.joined_at`, [req.params.id]);
  res.json({ members: rows.map((x) => ({ ...x, phone: m.role === "owner" ? x.phone : undefined, me: x.user_id === req.user.id })) });
}));

// Retirer une personne : l'accès est coupé à la requête suivante, sur tous ses appareils.
r.delete("/projects/:id/members/:userId", auth, wrap(async (req, res) => {
  await mustAccess(req, { owner: true });
  const target = await membership(req.params.id, req.params.userId);
  if (!target || target.removed_at) fail(404, "Cette personne ne suit pas ce chantier.");
  if (target.role === "owner") fail(409, "Le propriétaire ne peut pas être retiré.");
  await query("UPDATE project_members SET removed_at = now(), removed_by = $1 WHERE project_id = $2 AND user_id = $3", [req.user.id, req.params.id, req.params.userId]);
  res.json({ ok: true });
}));

// Changer les droits : suivre sur place ou regarder seulement ; chef ou proche.
r.patch("/projects/:id/members/:userId", auth, wrap(async (req, res) => {
  await mustAccess(req, { owner: true });
  const target = await membership(req.params.id, req.params.userId);
  if (!target || target.removed_at || target.role === "owner") fail(404, "Cette personne ne suit pas ce chantier.");
  const role = ["onsite", "viewer"].includes(req.body?.role) ? req.body.role : target.role;
  const label = ["chef", "proche"].includes(req.body?.label) ? req.body.label : target.label;
  await query("UPDATE project_members SET role = $1, label = $2 WHERE project_id = $3 AND user_id = $4", [role, label, req.params.id, req.params.userId]);
  res.json({ ok: true, role, label });
}));

/* ---------------------------------------------------------------- invitations */
// Adresse du site pour les liens partagés. En test (pas de BASE_URL, ou localhost), celle par laquelle on est venu
// (tunnel https, adresse du PC sur le Wi-Fi) : un lien « localhost » ne marche que sur le PC lui-même.
function siteUrl(req) {
  if (PROD || (process.env.BASE_URL && !/localhost|127\.0\.0\.1/.test(process.env.BASE_URL))) return BASE_URL;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return BASE_URL;
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || /^[^.]+(:\d+)?$/.test(host);
  return `${local ? "http" : "https"}://${host}`;
}
const inviteLink = (req, token) => `${siteUrl(req)}/i/${token}`;
r.post("/projects/:id/invitations", auth, S.limit("invite", 30, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  await mustAccess(req, { owner: true });
  const b = req.body || {};
  const first_name = str(b.first_name, 60);
  if (!first_name) fail(400, "Indiquez le prénom de la personne.");
  const phone = b.phone ? S.normalizePhone(b.phone) : null;
  if (b.phone && !phone) fail(400, "Ce numéro n'est pas valide. Écrivez-le avec l'indicatif, par exemple +229 97 00 00 00.");
  const role = b.role === "viewer" ? "viewer" : "onsite";
  const label = b.label === "chef" ? "chef" : b.label === "proche" ? "proche" : "";
  const token = S.newToken();
  const inv = await one(`INSERT INTO invitations (project_id, token_hash, first_name, phone, role, label, created_by, expires_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(days => $8)) RETURNING id, first_name, phone, role, label, created_at, expires_at`,
    [req.params.id, S.sha(token), first_name, phone, role, label, req.user.id, INVITE_DAYS]);
  const p = await one("SELECT name FROM projects WHERE id = $1", [req.params.id]);
  const link = inviteLink(req, token);
  const text = `Bonjour ${first_name}, je vous invite à suivre mon chantier « ${p.name} » sur Archfield : ${link}`;
  res.status(201).json({
    invitation: inv, link,
    share: { text, whatsapp: `https://wa.me/${phone ? phone.slice(1) : ""}?text=${encodeURIComponent(text)}`, sms: `sms:${phone || ""}?body=${encodeURIComponent(text)}` }
  });
}));
r.get("/projects/:id/invitations", auth, wrap(async (req, res) => {
  await mustAccess(req, { owner: true });
  res.json({ invitations: await all("SELECT id, first_name, phone, role, label, created_at, expires_at FROM invitations WHERE project_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC", [req.params.id]) });
}));
r.delete("/projects/:id/invitations/:invId", auth, wrap(async (req, res) => {
  await mustAccess(req, { owner: true });
  const out = await one("UPDATE invitations SET revoked_at = now() WHERE id::text = $1 AND project_id = $2 AND accepted_at IS NULL RETURNING id", [String(req.params.invId), req.params.id]);
  if (!out) fail(404, "Invitation introuvable.");
  res.json({ ok: true });
}));

async function invitationByToken(token) {
  const inv = await one(`SELECT i.*, p.name AS project_name, p.city, p.kind, u.first_name AS inviter_first, u.last_name AS inviter_last
    FROM invitations i JOIN projects p ON p.id = i.project_id JOIN users u ON u.id = i.created_by WHERE i.token_hash = $1`, [S.sha(String(token || ""))]);
  if (!inv) fail(404, "Cette invitation n'existe pas ou n'est plus valable.");
  return inv;
}
const invStatus = (inv) => (inv.revoked_at ? "revoked" : inv.accepted_at ? "accepted" : new Date(inv.expires_at) < new Date() ? "expired" : "pending");
// Page d'invitation : ce que la personne voit avant d'accepter (aucune donnée du chantier au-delà du nom et de la ville).
r.get("/invitations/:token", S.limit("invite-view", 60, 15 * 60e3), wrap(async (req, res) => {
  const inv = await invitationByToken(req.params.token);
  res.json({
    status: invStatus(inv), first_name: inv.first_name, role: inv.role, label: inv.label,
    phone_hint: inv.phone ? inv.phone.slice(0, 4) + " ••• " + inv.phone.slice(-2) : null,
    project: { name: inv.project_name, city: inv.city, kind: inv.kind }, inviter: `${inv.inviter_first} ${inv.inviter_last}`
  });
}));
r.post("/invitations/:token/accept", auth, S.limit("invite-accept", 20, 15 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
  const inv = await invitationByToken(req.params.token);
  const status = invStatus(inv);
  if (status !== "pending") fail(410, status === "accepted" ? "Cette invitation a déjà été utilisée." : status === "revoked" ? "Cette invitation a été annulée." : "Cette invitation a expiré. Demandez-en une nouvelle.");
  const existing = await membership(inv.project_id, req.user.id);
  if (existing?.role === "owner") fail(409, "C'est votre propre chantier.");
  await tx(async (t) => {
    // Une personne retirée puis réinvitée retrouve l'accès.
    await t.query(`INSERT INTO project_members (project_id, user_id, role, label) VALUES ($1, $2, $3, $4)
      ON CONFLICT (project_id, user_id) DO UPDATE SET role = excluded.role, label = excluded.label, removed_at = NULL, removed_by = NULL, hidden_at = NULL, joined_at = now()`,
      [inv.project_id, req.user.id, inv.role, inv.label]);
    await t.query("UPDATE invitations SET accepted_at = now(), accepted_by = $1 WHERE id = $2", [req.user.id, inv.id]);
  });
  res.json({ project_id: inv.project_id, role: inv.role, label: inv.label });
}));

/* ---------------------------------------------------------------- suivi du chantier (sprint 3) */
require("./suivi")(r, { auth, wrap, fail, str, membership });
/* ---------------------------------------------------------------- profil du chef, avis, tutoriel */
require("./profils")(r, { auth, wrap, fail, str, membership });

/* ---------------------------------------------------------------- erreurs */
r.use((req, res) => res.status(404).json({ error: "Adresse inconnue." }));
// eslint-disable-next-line no-unused-vars
r.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Requête illisible." });
  const status = err.status && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error("[api v2]", err);
  res.status(status).json({ error: status >= 500 ? "Une erreur est survenue. Réessayez dans un instant." : err.message });
});

module.exports = r;
