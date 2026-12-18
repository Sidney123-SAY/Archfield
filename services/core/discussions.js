// Discussions du chantier, comme sur WhatsApp : la liste des personnes, puis une discussion par personne, plus une
// discussion de groupe (« Tout le chantier »).
//
// Pièces jointes :
//   - photo ou vidéo : seulement la personne sur place (chef de chantier ou proche sur place) ;
//   - fichier (plan, document à signer : PDF, photo, Word, Excel) : tout le monde ;
//   - note vocale : tout le monde.
// Le type de fichier est vérifié par ses premiers octets, jamais par ce que le téléphone annonce.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const multer = require("multer");
const { query, one, all, tx } = require("./db");
const S = require("./security");
const notify = require("./notify");

const GROUP = "00000000-0000-0000-0000-000000000000";
const UUID = /^[0-9a-f-]{36}$/i;
const MAX_MB = 100;

// Type réel d'un fichier d'après ses premiers octets.
function sniff(b, name = "") {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b.subarray(4, 8).toString("latin1") === "ftyp") {
    const brand = b.subarray(8, 12).toString("latin1");
    if (/^(heic|heix|mif1|msf1|heim|heis|hevc)$/.test(brand)) return "image/heic";
    if (brand === "M4A ") return "audio/mp4";
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "video/webm";
  if (b.subarray(0, 4).toString("latin1") === "OggS") return "audio/ogg";
  if (b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    if (/\.docx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (/\.xlsx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  return null;
}
const IMAGES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
// Types acceptés pour chaque sorte de message. Une note vocale enregistrée dans un conteneur vidéo (mp4, webm) est
// rangée comme son.
const ALLOWED = {
  photo: IMAGES,
  video: ["video/mp4", "video/quicktime", "video/webm"],
  file: [...IMAGES, "application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  audio: ["audio/mp4", "video/mp4", "video/webm", "audio/ogg"]
};
const AUDIO_MIME = { "video/mp4": "audio/mp4", "video/webm": "audio/webm" };

module.exports = function discussions(r, { auth, wrap, fail, str, access, project, signed, DIR }) {
  const TMP = path.join(DIR, "tmp");
  fs.mkdirSync(TMP, { recursive: true });
  const upload = multer({ dest: TMP, limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 10 } });

  // L'autre personne d'une discussion : "groupe" ou l'identifiant d'une personne qui suit encore le chantier.
  async function peerOf(req, raw) {
    const w = String(raw || "groupe");
    if (w === "groupe" || w === GROUP) return null;
    if (!UUID.test(w) || w === req.user.id) fail(404, "Discussion introuvable.");
    const m = await one(`SELECT m.user_id, m.role, m.label, u.first_name, u.last_name FROM project_members m JOIN users u ON u.id = m.user_id
      WHERE m.project_id = $1 AND m.user_id = $2 AND m.removed_at IS NULL`, [req.params.id, w]);
    if (!m) fail(404, "Cette personne ne suit plus ce chantier.");
    return m;
  }
  // Messages d'une discussion (groupe ou à deux).
  const inThread = (alias = "") => `${alias}project_id = $1 AND (($2::uuid IS NULL AND ${alias}recipient_id IS NULL)
    OR ($2::uuid IS NOT NULL AND ((${alias}author_id = $3 AND ${alias}recipient_id = $2) OR (${alias}author_id = $2 AND ${alias}recipient_id = $3))))`;

  const publicMsg = (m) => ({
    id: m.id, kind: m.kind, body: m.body, created_at: m.created_at,
    author: m.author_id ? { id: m.author_id, name: `${m.first_name} ${m.last_name}` } : null,
    file: m.file_id ? { url: signed(m.file_id), type: m.file_mime, name: m.file_name || null, size: m.file_size } : null,
    duration: m.duration_s ?? null
  });
  const select = `SELECT m.*, u.first_name, u.last_name, f.mime AS file_mime, f.size AS file_size FROM messages m
    LEFT JOIN users u ON u.id = m.author_id LEFT JOIN files f ON f.id = m.file_id`;

  async function markRead(projectId, userId, peerId) {
    await query(`INSERT INTO message_reads (project_id, user_id, peer_id, read_at) VALUES ($1, $2, $3, now())
      ON CONFLICT (project_id, user_id, peer_id) DO UPDATE SET read_at = now()`, [projectId, userId, peerId || GROUP]);
  }

  // Non lus d'une personne, par discussion : { groupe: n, <userId>: n }.
  async function unreadByThread(projectId, userId, joinedAt) {
    const rows = await all(`SELECT COALESCE(m.recipient_id::text, 'groupe') AS t, m.author_id, COUNT(*)::int AS n FROM messages m
      LEFT JOIN message_reads r ON r.project_id = m.project_id AND r.user_id = $2 AND r.peer_id = CASE WHEN m.recipient_id IS NULL THEN $3::uuid ELSE m.author_id END
      WHERE m.project_id = $1 AND m.author_id IS DISTINCT FROM $2 AND (m.recipient_id IS NULL OR m.recipient_id = $2)
        AND m.created_at > COALESCE(r.read_at, $4)
      GROUP BY 1, 2`, [projectId, userId, GROUP, joinedAt]);
    const out = {};
    for (const x of rows) { const k = x.t === "groupe" ? "groupe" : x.author_id; out[k] = (out[k] || 0) + x.n; }
    return out;
  }

  // Liste des discussions : le groupe et chaque personne qui suit le chantier, avec le dernier message et les non lus.
  r.get("/projects/:id/conversations", auth, wrap(async (req, res) => {
    const me = await access(req);
    const people = await all(`SELECT m.user_id, m.role, m.label, u.first_name, u.last_name FROM project_members m JOIN users u ON u.id = m.user_id
      WHERE m.project_id = $1 AND m.removed_at IS NULL AND m.user_id <> $2 ORDER BY (m.role = 'owner') DESC, (m.role = 'onsite') DESC, m.joined_at`, [req.params.id, req.user.id]);
    const unread = await unreadByThread(req.params.id, req.user.id, me.joined_at);
    const last = async (peer) => {
      const m = await one(`${select} WHERE ${inThread("m.")} ORDER BY m.created_at DESC LIMIT 1`, [req.params.id, peer, req.user.id]);
      return m ? { kind: m.kind, body: m.body.slice(0, 120), created_at: m.created_at, mine: m.author_id === req.user.id, author: m.first_name || null } : null;
    };
    const list = people.length ? [{ id: "groupe", group: true, name: "Tout le chantier", members: people.length + 1, last: await last(null), unread: unread.groupe || 0 }] : [];
    for (const p of people) {
      list.push({ id: p.user_id, name: `${p.first_name} ${p.last_name}`, role: p.role, label: p.label, last: await last(p.user_id), unread: unread[p.user_id] || 0 });
    }
    res.json({ conversations: list, my_role: me.role });
  }));

  r.get("/projects/:id/messages", auth, wrap(async (req, res) => {
    await access(req);
    const peer = await peerOf(req, req.query.with);
    const after = req.query.after && !isNaN(Date.parse(req.query.after)) ? new Date(req.query.after) : new Date(0);
    const rows = await all(`SELECT * FROM (${select} WHERE ${inThread("m.")} AND m.created_at > $4 ORDER BY m.created_at DESC LIMIT 200) x ORDER BY created_at`,
      [req.params.id, peer?.user_id || null, req.user.id, after]);
    res.json({ messages: rows.map(publicMsg), peer: peer ? { id: peer.user_id, name: `${peer.first_name} ${peer.last_name}`, role: peer.role, label: peer.label } : null });
  }));

  async function afterSend(req, m, peer) {
    await markRead(req.params.id, req.user.id, peer?.user_id);
    const p = await project(req.params.id);
    const what = { text: `Nouveau message de ${req.user.first_name}`, video_request: `${req.user.first_name} demande une vidéo du chantier`,
      photo: `${req.user.first_name} a envoyé une photo`, video: `${req.user.first_name} a envoyé une vidéo`,
      file: `${req.user.first_name} a envoyé un document`, audio: `${req.user.first_name} a envoyé une note vocale` }[m.kind];
    const thread = peer ? req.user.id : "groupe";
    notify.later(p.id, peer ? [peer.user_id] : "all", req.user.id, { title: p.name, body: what, path: `/chantier/${p.id}/echanges/${thread}` });
  }

  // Message écrit ou demande de vidéo.
  r.post("/projects/:id/messages", auth, S.limit("message", 300, 60 * 60e3, (req) => req.user.id), wrap(async (req, res) => {
    const me = await access(req);
    const peer = await peerOf(req, req.body?.with);
    const kind = req.body?.kind === "video_request" ? "video_request" : "text";
    if (kind === "video_request" && me.role === "onsite") fail(400, "Vous êtes sur place : envoyez directement la vidéo.");
    const body = str(req.body?.body, 4000) || (kind === "video_request" ? "Pouvez-vous m'envoyer une vidéo du chantier ?" : fail(400, "Message vide."));
    const m = await one("INSERT INTO messages (project_id, author_id, recipient_id, kind, body) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [req.params.id, req.user.id, peer?.user_id || null, kind, body]);
    await afterSend(req, m, peer);
    res.status(201).json({ message: publicMsg({ ...m, first_name: req.user.first_name, last_name: req.user.last_name }) });
  }));

  // Photo, vidéo, fichier ou note vocale (un fichier par message).
  r.post("/projects/:id/messages/media", auth, S.limit("message-media", 120, 60 * 60e3, (req) => req.user.id), (req, res, next) =>
    upload.single("file")(req, res, (err) => {
      if (!err) return next();
      res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? `Le fichier dépasse ${MAX_MB} Mo.` : "Envoi illisible." });
    }), wrap(async (req, res) => {
    const tmp = req.file?.path;
    try {
      const me = await access(req);
      const peer = await peerOf(req, req.body?.with);
      const kind = ["photo", "video", "file", "audio"].includes(req.body?.kind) ? req.body.kind : fail(400, "Type d'envoi inconnu.");
      if ((kind === "photo" || kind === "video") && me.role !== "onsite") fail(403, "Seule la personne sur place envoie des photos et des vidéos. Pour un plan ou un document, utilisez « Fichier ».");
      if (!req.file) fail(400, "Aucun fichier reçu.");
      const fd = fs.openSync(tmp, "r");
      const head = Buffer.alloc(64);
      fs.readSync(fd, head, 0, 64, 0);
      fs.closeSync(fd);
      const name = str(req.file.originalname, 200).replace(/[\\/:*?"<>|\r\n]+/g, "_") || null;
      let mime = sniff(head, name || "");
      if (!mime || !ALLOWED[kind].includes(mime)) {
        fail(400, { photo: "Envoyez une photo (JPEG, PNG, WebP ou HEIC).", video: "Envoyez une vidéo (MP4, MOV ou WebM).",
          file: "Envoyez un PDF, une photo, un document Word ou Excel.", audio: "Note vocale illisible." }[kind]);
      }
      if (kind === "audio") mime = AUDIO_MIME[mime] || mime;
      const duration = kind === "audio" || kind === "video" ? Math.min(3600, Math.max(0, Math.round(Number(req.body?.duration) || 0))) : null;
      const key = crypto.randomBytes(18).toString("base64url");
      fs.renameSync(tmp, path.join(DIR, key));
      try {
        const m = await tx(async (t) => {
          const f = (await t.query("INSERT INTO files (project_id, storage_key, mime, size, uploaded_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
            [req.params.id, key, mime, req.file.size, req.user.id])).rows[0];
          return (await t.query(`INSERT INTO messages (project_id, author_id, recipient_id, kind, body, file_id, file_name, duration_s)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
          [req.params.id, req.user.id, peer?.user_id || null, kind, str(req.body?.body, 4000) || "", f.id, kind === "file" ? name : null, duration])).rows[0];
        });
        await afterSend(req, m, peer);
        res.status(201).json({ message: publicMsg({ ...m, first_name: req.user.first_name, last_name: req.user.last_name, file_mime: mime, file_size: req.file.size }) });
      } catch (e) {
        fs.rmSync(path.join(DIR, key), { force: true });
        throw e;
      }
    } finally {
      if (tmp) fs.rmSync(tmp, { force: true });
    }
  }));

  r.post("/projects/:id/messages/read", auth, wrap(async (req, res) => {
    await access(req);
    const peer = await peerOf(req, req.body?.with);
    await markRead(req.params.id, req.user.id, peer?.user_id);
    res.json({ ok: true });
  }));

  // Total des non lus (pastille de l'onglet Échanges).
  return { unreadTotal: async (projectId, m) => Object.values(await unreadByThread(projectId, m.user_id, m.joined_at)).reduce((a, b) => a + b, 0) };
};
module.exports.sniff = sniff;
