// Sprint 3 : le suivi du chantier. Étapes libres, rapport du jour avec photos, devis et factures, échanges.
//
// Droits : toute personne qui suit le chantier lit tout ; le propriétaire et la personne sur place (chef ou proche)
// publient rapports, devis, factures et modifient les étapes ; seul le propriétaire approuve ou conteste.
// Une personne retirée ne voit plus que ce qu'elle avait envoyé avant son retrait.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const multer = require("multer");
const { query, one, all, tx } = require("./db");
const S = require("./security");
const notify = require("./notify");

const DIR = process.env.CORE_FILES_DIR || path.join(process.env.DATA_DIR || path.join(__dirname, "..", "..", "data"), "core-files");
fs.mkdirSync(DIR, { recursive: true });
// Clé des liens de fichiers signés (balises <img> de l'application mobile, qui n'envoient pas le jeton).
const FILE_SECRET = process.env.FILE_SECRET || crypto.randomBytes(32).toString("hex");
const LINK_HOURS = 24;
const MAX_PHOTOS = 12;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: MAX_PHOTOS, fields: 30 } });

// On ne croit pas le type annoncé : on lit les premiers octets.
function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.slice(0, 5).toString() === "%PDF-") return "application/pdf";
  return null;
}

// Signature d'un lien (fichier, export PDF) : valable jusqu'à e (secondes), vérifiée sans base de données.
function sign(key, seconds) {
  const e = Math.floor(Date.now() / 1000) + seconds;
  return { e, s: crypto.createHmac("sha256", FILE_SECRET).update(`${key}.${e}`).digest("base64url") };
}
function validSignature(key, e, s) {
  if (!/^\d{10}$/.test(String(e)) || Number(e) < Date.now() / 1000 || typeof s !== "string") return false;
  const want = crypto.createHmac("sha256", FILE_SECRET).update(`${key}.${e}`).digest("base64url");
  return s.length === want.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want));
}
function signed(fileId) {
  const { e, s } = sign(fileId, LINK_HOURS * 3600);
  return `/api/v2/files/${fileId}?e=${e}&s=${s}`;
}

module.exports = function suivi(r, { auth, wrap, fail, str, membership }) {
  const UUID = /^[0-9a-f-]{36}$/i;
  async function access(req, { write = false, owner = false } = {}) {
    const m = await membership(req.params.id, req.user.id);
    if (!m || m.removed_at) fail(404, "Chantier introuvable.");
    if (owner && m.role !== "owner") fail(403, "Seul le propriétaire du chantier peut faire cela.");
    if (write && m.role === "viewer") fail(403, "Vous suivez ce chantier en lecture seule.");
    return m;
  }
  const project = (id) => one("SELECT * FROM projects WHERE id = $1", [id]);

  // Enregistre les fichiers reçus ; renvoie leurs identifiants. En cas d'erreur, rien ne reste sur le disque.
  async function saveFiles(t, projectId, userId, files, { pdf = false } = {}) {
    const ids = [], written = [];
    try {
      for (const f of files) {
        const mime = sniff(f.buffer);
        if (!mime || (mime === "application/pdf" && !pdf)) fail(400, pdf ? "Envoyez une photo (JPEG, PNG, WebP) ou un PDF." : "Envoyez des photos (JPEG, PNG ou WebP).");
        const key = crypto.randomBytes(18).toString("base64url");
        fs.writeFileSync(path.join(DIR, key), f.buffer, { flag: "wx" });
        written.push(key);
        ids.push((await t.query("INSERT INTO files (project_id, storage_key, mime, size, uploaded_by) VALUES ($1, $2, $3, $4, $5) RETURNING id", [projectId, key, mime, f.size, userId])).rows[0].id);
      }
      return ids;
    } catch (e) {
      for (const k of written) fs.rmSync(path.join(DIR, k), { force: true });
      throw e;
    }
  }
  const multipart = (field, max) => (req, res, next) =>
    upload.array(field, max)(req, res, (err) => {
      if (!err) return next();
      const msg = err.code === "LIMIT_FILE_SIZE" ? "Une photo dépasse 15 Mo." : err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE" ? `${max} fichiers au plus.` : "Envoi illisible.";
      res.status(400).json({ error: msg });
    });
  const int = (v, min, max) => (v === undefined || v === null || v === "" ? null : Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : fail(400, "Valeur hors limites."));

  /* ---------------------------------------------------------------- fichiers */
  r.get("/files/:fileId", wrap(async (req, res) => {
    if (!UUID.test(req.params.fileId)) fail(404, "Fichier introuvable.");
    const f = await one("SELECT * FROM files WHERE id = $1", [req.params.fileId]);
    if (!f) fail(404, "Fichier introuvable.");
    let ok = validSignature(f.id, req.query.e, req.query.s);
    if (!ok && req.user) {
      const m = await membership(f.project_id, req.user.id);
      ok = m && (!m.removed_at || (f.uploaded_by === req.user.id && new Date(f.created_at) <= new Date(m.removed_at)));
    }
    if (!ok) fail(404, "Fichier introuvable.");
    res.setHeader("Content-Type", f.mime);
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", f.mime === "application/pdf" ? "inline; filename=document.pdf" : "inline");
    res.sendFile(path.join(DIR, f.storage_key));
  }));

  /* ---------------------------------------------------------------- étapes */
  const publicStep = (s) => ({ id: s.id, title: s.title, status: s.status, position: s.position, done_at: s.done_at });
  r.get("/projects/:id/steps", auth, wrap(async (req, res) => {
    await access(req);
    res.json({ steps: (await all("SELECT * FROM steps WHERE project_id = $1 ORDER BY position, created_at", [req.params.id])).map(publicStep) });
  }));
  r.post("/projects/:id/steps", auth, wrap(async (req, res) => {
    await access(req, { write: true });
    const titles = (Array.isArray(req.body?.titles) ? req.body.titles : [req.body?.title]).map((t) => str(t, 80)).filter(Boolean).slice(0, 40);
    if (!titles.length) fail(400, "Donnez un nom à l'étape.");
    if ((await one("SELECT COUNT(*)::int AS n FROM steps WHERE project_id = $1", [req.params.id])).n + titles.length > 60) fail(400, "60 étapes au plus.");
    const start = (await one("SELECT COALESCE(MAX(position), -1) + 1 AS p FROM steps WHERE project_id = $1", [req.params.id])).p;
    const out = [];
    for (const [i, title] of titles.entries())
      out.push(await one("INSERT INTO steps (project_id, title, position, created_by) VALUES ($1, $2, $3, $4) RETURNING *", [req.params.id, title, start + i, req.user.id]));
    res.status(201).json({ steps: out.map(publicStep) });
  }));
  r.patch("/projects/:id/steps/:stepId", auth, wrap(async (req, res) => {
    await access(req, { write: true });
    const s = UUID.test(req.params.stepId) && (await one("SELECT * FROM steps WHERE id = $1 AND project_id = $2", [req.params.stepId, req.params.id]));
    if (!s) fail(404, "Étape introuvable.");
    const title = req.body?.title !== undefined ? str(req.body.title, 80) || s.title : s.title;
    const status = ["todo", "doing", "done"].includes(req.body?.status) ? req.body.status : s.status;
    const done_at = status === "done" ? s.done_at || new Date() : null;
    res.json({ step: publicStep(await one("UPDATE steps SET title = $1, status = $2, done_at = $3 WHERE id = $4 RETURNING *", [title, status, done_at, s.id])) });
  }));
  // Nouvel ordre : la liste complète des identifiants.
  r.put("/projects/:id/steps/order", auth, wrap(async (req, res) => {
    await access(req, { write: true });
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    const have = (await all("SELECT id FROM steps WHERE project_id = $1", [req.params.id])).map((x) => x.id);
    if (ids.length !== have.length || !have.every((id) => ids.includes(id))) fail(400, "Liste d'étapes incomplète.");
    await tx(async (t) => { for (const [i, id] of ids.entries()) await t.query("UPDATE steps SET position = $1 WHERE id = $2", [i, id]); });
    res.json({ ok: true });
  }));
  r.delete("/projects/:id/steps/:stepId", auth, wrap(async (req, res) => {
    await access(req, { write: true });
    const out = UUID.test(req.params.stepId) && (await one("DELETE FROM steps WHERE id = $1 AND project_id = $2 RETURNING id", [req.params.stepId, req.params.id]));
    if (!out) fail(404, "Étape introuvable.");
    res.json({ ok: true });
  }));

  /* ---------------------------------------------------------------- rapports */
  async function reportsWith(where, params, limit = 30) {
    const rows = await all(`SELECT r.*, u.first_name, u.last_name, s.title AS step_title FROM reports r
      LEFT JOIN users u ON u.id = r.author_id LEFT JOIN steps s ON s.id = r.step_id WHERE ${where} ORDER BY r.created_at DESC LIMIT ${limit}`, params);
    if (!rows.length) return [];
    const photos = await all("SELECT * FROM report_photos WHERE report_id = ANY($1::uuid[]) ORDER BY position", [rows.map((x) => x.id)]);
    return rows.map((x) => ({
      id: x.id, created_at: x.created_at, progress: x.progress, workers: x.workers, note: x.note,
      step: x.step_id ? { id: x.step_id, title: x.step_title } : null,
      author: x.author_id ? { id: x.author_id, name: `${x.first_name} ${x.last_name}` } : null,
      photos: photos.filter((p) => p.report_id === x.id).map((p) => ({ url: signed(p.file_id), on_site: p.lat !== null, taken_at: p.taken_at }))
    }));
  }
  r.get("/projects/:id/reports", auth, wrap(async (req, res) => {
    await access(req);
    const before = req.query.before && !isNaN(Date.parse(req.query.before)) ? new Date(req.query.before) : new Date(Date.now() + 60e3);
    res.json({ reports: await reportsWith("r.project_id = $1 AND r.created_at < $2", [req.params.id, before]) });
  }));
  r.get("/projects/:id/reports/:reportId", auth, wrap(async (req, res) => {
    await access(req);
    const [rep] = UUID.test(req.params.reportId) ? await reportsWith("r.project_id = $1 AND r.id = $2", [req.params.id, req.params.reportId], 1) : [];
    if (!rep) fail(404, "Rapport introuvable.");
    res.json({ report: rep });
  }));
  // Rapport du jour : formulaire multipart (photos[] + champs). meta : [{lat, lng, taken_at}] dans l'ordre des photos.
  r.post("/projects/:id/reports", auth, S.limit("report", 60, 60 * 60e3, (req) => req.user.id), multipart("photos", MAX_PHOTOS), wrap(async (req, res) => {
    await access(req, { write: true });
    const b = req.body || {};
    const progress = int(b.progress, 0, 100), workers = int(b.workers, 0, 500), note = str(b.note, 4000);
    const files = req.files || [];
    if (!files.length && !note) fail(400, "Ajoutez au moins une photo ou un mot.");
    let meta = [];
    try { meta = JSON.parse(b.meta || "[]"); } catch {}
    let stepId = null;
    if (b.step_id) {
      if (!UUID.test(b.step_id) || !(await one("SELECT 1 FROM steps WHERE id = $1 AND project_id = $2", [b.step_id, req.params.id]))) fail(400, "Étape inconnue.");
      stepId = b.step_id;
    }
    const id = await tx(async (t) => {
      const fileIds = await saveFiles(t, req.params.id, req.user.id, files);
      const rep = (await t.query("INSERT INTO reports (project_id, author_id, step_id, progress, workers, note) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        [req.params.id, req.user.id, stepId, progress, workers, note])).rows[0];
      for (const [i, fid] of fileIds.entries()) {
        const m = meta[i] || {};
        const lat = Number.isFinite(m.lat) && Math.abs(m.lat) <= 90 ? m.lat : null, lng = Number.isFinite(m.lng) && Math.abs(m.lng) <= 180 ? m.lng : null;
        const taken = m.taken_at && !isNaN(Date.parse(m.taken_at)) ? new Date(m.taken_at) : null;
        await t.query("INSERT INTO report_photos (report_id, file_id, position, lat, lng, taken_at) VALUES ($1, $2, $3, $4, $5, $6)", [rep.id, fid, i, lat === null || lng === null ? null : lat, lat === null || lng === null ? null : lng, taken]);
      }
      if (stepId) await t.query(b.step_done === "1" || b.step_done === true ? "UPDATE steps SET status = 'done', done_at = COALESCE(done_at, now()) WHERE id = $1" : "UPDATE steps SET status = 'doing' WHERE id = $1 AND status = 'todo'", [stepId]);
      return rep.id;
    });
    const [rep] = await reportsWith("r.id = $1", [id], 1);
    const p = await project(req.params.id);
    notify.later(p.id, "owners", req.user.id, { title: p.name, body: `Nouveau rapport de ${req.user.first_name}${files.length ? ` · ${files.length} photo${files.length > 1 ? "s" : ""}` : ""}`, path: `/chantier/${p.id}/journal` });
    res.status(201).json({ report: rep });
  }));
  // L'auteur peut supprimer son rapport le jour même (erreur de chantier, mauvaise photo).
  r.delete("/projects/:id/reports/:reportId", auth, wrap(async (req, res) => {
    await access(req, { write: true });
    const rep = UUID.test(req.params.reportId) && (await one("SELECT * FROM reports WHERE id = $1 AND project_id = $2", [req.params.reportId, req.params.id]));
    if (!rep) fail(404, "Rapport introuvable.");
    if (rep.author_id !== req.user.id || Date.now() - new Date(rep.created_at) > 24 * 3600e3) fail(403, "Un rapport ne peut être supprimé que par son auteur, dans les 24 heures.");
    const keys = await all("SELECT f.id, f.storage_key FROM report_photos p JOIN files f ON f.id = p.file_id WHERE p.report_id = $1", [rep.id]);
    await tx(async (t) => {
      await t.query("DELETE FROM reports WHERE id = $1", [rep.id]);
      if (keys.length) await t.query("DELETE FROM files WHERE id = ANY($1::uuid[])", [keys.map((k) => k.id)]);
    });
    for (const k of keys) fs.rmSync(path.join(DIR, k.storage_key), { force: true });
    res.json({ ok: true });
  }));

  /* ---------------------------------------------------------------- devis et factures */
  async function docsWith(where, params) {
    const rows = await all(`SELECT d.*, a.first_name AS a_first, a.last_name AS a_last, c.first_name AS c_first, f.mime AS file_mime FROM documents d
      LEFT JOIN users a ON a.id = d.author_id LEFT JOIN users c ON c.id = d.decided_by LEFT JOIN files f ON f.id = d.file_id WHERE ${where} ORDER BY d.created_at DESC LIMIT 200`, params);
    return rows.map((d) => ({
      id: d.id, kind: d.kind, title: d.title, supplier: d.supplier, amount: Number(d.amount), currency: d.currency, note: d.note,
      status: d.status, decided_at: d.decided_at, decision_note: d.decision_note, decided_by: d.c_first || null, replaces_id: d.replaces_id,
      file: d.file_id ? { url: signed(d.file_id), type: d.file_mime } : null, created_at: d.created_at,
      author: d.author_id ? { id: d.author_id, name: `${d.a_first} ${d.a_last}` } : null
    }));
  }
  r.get("/projects/:id/documents", auth, wrap(async (req, res) => {
    await access(req);
    res.json({ documents: await docsWith("d.project_id = $1", [req.params.id]) });
  }));
  r.post("/projects/:id/documents", auth, S.limit("document", 60, 60 * 60e3, (req) => req.user.id), multipart("file", 1), wrap(async (req, res) => {
    await access(req, { write: true });
    const b = req.body || {};
    const kind = b.kind === "facture" ? "facture" : b.kind === "devis" ? "devis" : fail(400, "Devis ou facture ?");
    const title = str(b.title, 120) || fail(400, "Donnez un titre (par exemple : Ciment, 48 sacs).");
    const amount = Math.round(Number(String(b.amount ?? "").replace(/\s/g, "")));
    if (!(amount >= 0 && amount < 1e13)) fail(400, "Le montant n'est pas valide.");
    const p = await project(req.params.id);
    let replaces = null;
    if (b.replaces_id) {
      const old = UUID.test(b.replaces_id) && (await one("SELECT * FROM documents WHERE id = $1 AND project_id = $2", [b.replaces_id, p.id]));
      if (!old || old.status !== "contested") fail(400, "Seul un document contesté peut être remplacé.");
      replaces = old.id;
    }
    const id = await tx(async (t) => {
      const [fileId] = await saveFiles(t, p.id, req.user.id, req.files || [], { pdf: true });
      return (await t.query(`INSERT INTO documents (project_id, kind, title, supplier, amount, currency, note, file_id, replaces_id, author_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`, [p.id, kind, title, str(b.supplier, 120), amount, p.currency, str(b.note, 2000), fileId || null, replaces, req.user.id])).rows[0].id;
    });
    notify.later(p.id, "owners", req.user.id, { title: p.name, body: `${kind === "devis" ? "Un devis attend" : "Une facture attend"} votre réponse : ${title}`, path: `/chantier/${p.id}/document/${id}` });
    res.status(201).json({ document: (await docsWith("d.id = $1", [id]))[0] });
  }));
  // Le propriétaire approuve ou conteste (avec une raison).
  r.post("/projects/:id/documents/:docId/decision", auth, wrap(async (req, res) => {
    await access(req, { owner: true });
    const d = UUID.test(req.params.docId) && (await one("SELECT * FROM documents WHERE id = $1 AND project_id = $2", [req.params.docId, req.params.id]));
    if (!d) fail(404, "Document introuvable.");
    if (d.status !== "pending") fail(409, "Ce document a déjà reçu une réponse.");
    const decision = req.body?.decision === "approve" ? "approved" : req.body?.decision === "contest" ? "contested" : fail(400, "Approuver ou contester ?");
    const note = str(req.body?.note, 2000);
    if (decision === "contested" && !note) fail(400, "Dites ce qui ne va pas : la personne sur place pourra corriger.");
    await query("UPDATE documents SET status = $1, decision_note = $2, decided_by = $3, decided_at = now() WHERE id = $4", [decision, note, req.user.id, d.id]);
    const p = await project(req.params.id);
    if (d.author_id) notify.later(p.id, [d.author_id], req.user.id, { title: p.name, body: `${d.title} : ${decision === "approved" ? "approuvé" : "contesté, à reprendre"}`, path: `/chantier/${p.id}/document/${d.id}` });
    res.json({ document: (await docsWith("d.id = $1", [d.id]))[0] });
  }));
  // L'auteur retire un document en attente (erreur de saisie).
  r.post("/projects/:id/documents/:docId/withdraw", auth, wrap(async (req, res) => {
    await access(req, { write: true });
    const d = UUID.test(req.params.docId) && (await one("SELECT * FROM documents WHERE id = $1 AND project_id = $2", [req.params.docId, req.params.id]));
    if (!d) fail(404, "Document introuvable.");
    if (d.author_id !== req.user.id || d.status !== "pending") fail(409, "Seul l'auteur peut retirer un document encore en attente.");
    await query("UPDATE documents SET status = 'withdrawn' WHERE id = $1", [d.id]);
    res.json({ ok: true });
  }));

  /* ---------------------------------------------------------------- échanges */
  const publicMsg = (m) => ({ id: m.id, kind: m.kind, body: m.body, created_at: m.created_at, author: m.author_id ? { id: m.author_id, name: `${m.first_name} ${m.last_name}` } : null });
  r.get("/projects/:id/messages", auth, wrap(async (req, res) => {
    await access(req);
    const after = req.query.after && !isNaN(Date.parse(req.query.after)) ? new Date(req.query.after) : new Date(0);
    const rows = await all(`SELECT * FROM (SELECT m.*, u.first_name, u.last_name FROM messages m LEFT JOIN users u ON u.id = m.author_id
      WHERE m.project_id = $1 AND m.created_at > $2 ORDER BY m.created_at DESC LIMIT 200) x ORDER BY created_at`, [req.params.id, after]);
    res.json({ messages: rows.map(publicMsg) });
  }));
  r.post("/projects/:id/messages", auth, S.limit("message", 300, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
    await access(req);
    const kind = req.body?.kind === "video_request" ? "video_request" : "text";
    const body = str(req.body?.body, 4000) || (kind === "video_request" ? "Pouvez-vous m'envoyer une vidéo du chantier ?" : fail(400, "Message vide."));
    const m = await one("INSERT INTO messages (project_id, author_id, kind, body) VALUES ($1, $2, $3, $4) RETURNING *", [req.params.id, req.user.id, kind, body]);
    await query("UPDATE project_members SET last_read_at = now() WHERE project_id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    const p = await project(req.params.id);
    notify.later(p.id, "all", req.user.id, { title: p.name, body: kind === "video_request" ? `${req.user.first_name} demande une vidéo du chantier` : `Nouveau message de ${req.user.first_name}`, path: `/chantier/${p.id}/echanges` });
    res.status(201).json({ message: publicMsg({ ...m, first_name: req.user.first_name, last_name: req.user.last_name }) });
  }));
  r.post("/projects/:id/messages/read", auth, wrap(async (req, res) => {
    await access(req);
    await query("UPDATE project_members SET last_read_at = now() WHERE project_id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    res.json({ ok: true });
  }));

  /* ---------------------------------------------------------------- résumé (accueil du chantier) */
  r.get("/projects/:id/summary", auth, wrap(async (req, res) => {
    const m = await access(req);
    const id = req.params.id, p = await project(id);
    const steps = await all("SELECT * FROM steps WHERE project_id = $1 ORDER BY position, created_at", [id]);
    const [last] = await reportsWith("r.project_id = $1", [id], 1);
    const lastProgress = await one("SELECT progress FROM reports WHERE project_id = $1 AND progress IS NOT NULL ORDER BY created_at DESC LIMIT 1", [id]);
    const done = steps.filter((s) => s.status === "done").length;
    const progress = lastProgress ? lastProgress.progress : steps.length ? Math.round((done / steps.length) * 100) : 0;
    const money = await one(`SELECT
        COALESCE(SUM(amount) FILTER (WHERE kind = 'devis' AND status = 'approved'), 0) AS approved,
        COALESCE(SUM(amount) FILTER (WHERE kind = 'facture' AND status = 'approved'), 0) AS invoiced,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
      FROM documents WHERE project_id = $1`, [id]);
    const unread = (await one("SELECT COUNT(*)::int AS n FROM messages WHERE project_id = $1 AND created_at > $2 AND author_id IS DISTINCT FROM $3", [id, m.last_read_at, req.user.id])).n;
    const current = steps.find((s) => s.status === "doing") || steps.find((s) => s.status === "todo") || null;
    const approved = Number(money.approved), budget = p.budget === null ? null : Number(p.budget);
    res.json({
      progress, steps: { total: steps.length, done, current: current ? { id: current.id, title: current.title, index: steps.indexOf(current) + 1 } : null },
      last_report: last || null, reports_today: (await one("SELECT COUNT(*)::int AS n FROM reports WHERE project_id = $1 AND created_at > date_trunc('day', now())", [id])).n,
      pending_documents: money.pending, approved_total: approved, invoiced_total: Number(money.invoiced), budget, currency: p.currency,
      over_budget: budget !== null && approved > budget, unread_messages: unread
    });
  }));

  // Ce qu'une personne retirée garde : ses propres envois d'avant le retrait.
  /* ---------------------------------------------------------------- récapitulatif PDF (sprint 5) */
  require("./export")(r, { auth, wrap, fail, access, sign, validSignature, membership, DIR });

  r.get("/projects/:id/mine", auth, wrap(async (req, res) => {
    const m = await membership(req.params.id, req.user.id);
    if (!m || !m.removed_at) fail(404, "Chantier introuvable.");
    res.json({
      reports: await reportsWith("r.project_id = $1 AND r.author_id = $2 AND r.created_at <= $3", [req.params.id, req.user.id, m.removed_at], 10),
      documents: (await docsWith("d.project_id = $1 AND d.author_id = $2 AND d.created_at <= $3", [req.params.id, req.user.id, m.removed_at])).slice(0, 10)
    });
  }));
};
module.exports.signed = signed;
// Efface du disque les fichiers dont les lignes ont été supprimées (suppression d'un compte et de ses chantiers).
module.exports.removeStored = (keys) => { for (const k of keys) if (/^[\w.-]+$/.test(k)) fs.rmSync(path.join(DIR, k), { force: true }); };
