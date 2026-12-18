// Profil du chef de chantier et avis des clients.
//
// Profil : ce que le chef déclare (années d'expérience, spécialités, zone, présentation) et ce que l'application
// constate (chantiers suivis comme chef, chantiers terminés, rapports et photos publiés, note moyenne). Les chiffres
// constatés ne sont pas modifiables : ce sont eux qui font la crédibilité du profil.
//
// Pour l'instant, un profil n'est visible que des personnes qui partagent (ou ont partagé) un chantier avec lui.
// L'annuaire public viendra avec une mise à jour.
//
// Avis : seul le propriétaire du chantier note, et seulement la personne qui en est le chef (pas les proches),
// une fois le chantier terminé ou le chef retiré. Un avis par chantier et par chef ; il peut être modifié.
const { one, all } = require("./db");
const notify = require("./notify");

const SPECIALTIES = ["maison", "immeuble", "renovation", "extension", "gros-oeuvre", "second-oeuvre", "plomberie", "electricite", "finitions", "voirie"];
const UUID = /^[0-9a-f-]{36}$/i;

module.exports = function profils(r, { auth, wrap, fail, str, membership }) {
  const fullName = (u) => `${u.first_name} ${u.last_name}`.trim();
  // « Koffi D. » : dans les avis, l'auteur n'est pas affiché en entier.
  const shortName = (u) => (u ? `${u.first_name} ${u.last_name ? u.last_name[0] + "." : ""}`.trim() : "Un client");

  function publicProfile(p) {
    return p ? { experience_years: p.experience_years, specialties: p.specialties || [], zone: p.zone, bio: p.bio, updated_at: p.updated_at } : null;
  }

  async function stats(userId) {
    const c = await one(`SELECT COUNT(DISTINCT m.project_id)::int AS chantiers,
        COUNT(DISTINCT m.project_id) FILTER (WHERE p.finished_at IS NOT NULL)::int AS termines,
        COUNT(DISTINCT m.project_id) FILTER (WHERE m.removed_at IS NULL AND p.finished_at IS NULL)::int AS en_cours
      FROM project_members m JOIN projects p ON p.id = m.project_id
      WHERE m.user_id = $1 AND m.label = 'chef' AND m.role <> 'owner'`, [userId]);
    const rep = await one(`SELECT COUNT(DISTINCT r.id)::int AS rapports, COUNT(ph.file_id)::int AS photos,
        COUNT(ph.file_id) FILTER (WHERE ph.lat IS NOT NULL)::int AS photos_situees
      FROM reports r LEFT JOIN report_photos ph ON ph.report_id = r.id WHERE r.author_id = $1`, [userId]);
    const rv = await one("SELECT COUNT(*)::int AS n, ROUND(AVG(rating)::numeric, 1)::float AS moyenne FROM reviews WHERE chef_id = $1", [userId]);
    return { ...c, ...rep, avis: rv.n, note: rv.n ? rv.moyenne : null };
  }

  // Voir le profil de quelqu'un : soi-même, ou une personne avec qui on suit (ou a suivi) un chantier.
  async function canSee(viewerId, userId) {
    if (viewerId === userId) return true;
    return !!(await one(`SELECT 1 FROM project_members a JOIN project_members b ON b.project_id = a.project_id
      WHERE a.user_id = $1 AND a.removed_at IS NULL AND b.user_id = $2 LIMIT 1`, [viewerId, userId]));
  }

  /* ---------------------------------------------------------------- mon profil */
  r.get("/me/profile", auth, wrap(async (req, res) => {
    const chef = await one("SELECT 1 FROM project_members WHERE user_id = $1 AND label = 'chef' AND role <> 'owner' LIMIT 1", [req.user.id]);
    res.json({ profile: publicProfile(await one("SELECT * FROM pro_profiles WHERE user_id = $1", [req.user.id])), is_chef: !!chef });
  }));

  r.put("/me/profile", auth, wrap(async (req, res) => {
    const b = req.body || {};
    let years = null;
    if (b.experience_years !== undefined && b.experience_years !== null && b.experience_years !== "") {
      years = Number(b.experience_years);
      if (!Number.isInteger(years) || years < 0 || years > 70) fail(400, "Indiquez un nombre d'années entre 0 et 70.");
    }
    const specialties = Array.isArray(b.specialties) ? [...new Set(b.specialties.filter((s) => SPECIALTIES.includes(s)))] : [];
    const p = await one(`INSERT INTO pro_profiles (user_id, experience_years, specialties, zone, bio) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (user_id) DO UPDATE SET experience_years = $2, specialties = $3, zone = $4, bio = $5, updated_at = now() RETURNING *`,
    [req.user.id, years, specialties, str(b.zone, 80), str(b.bio, 600)]);
    res.json({ profile: publicProfile(p) });
  }));

  r.post("/me/tutorial", auth, wrap(async (req, res) => {
    await one("UPDATE users SET tutorial_seen_at = COALESCE(tutorial_seen_at, now()) WHERE id = $1 RETURNING id", [req.user.id]);
    res.json({ ok: true });
  }));

  /* ---------------------------------------------------------------- profil d'une personne */
  r.get("/people/:userId", auth, wrap(async (req, res) => {
    const id = req.params.userId;
    if (!UUID.test(id) || !(await canSee(req.user.id, id))) fail(404, "Profil introuvable.");
    const u = await one("SELECT id, first_name, last_name, created_at FROM users WHERE id = $1", [id]);
    if (!u) fail(404, "Profil introuvable.");
    const reviews = await all(`SELECT v.rating, v.comment, v.updated_at, p.city, a.first_name, a.last_name
      FROM reviews v JOIN projects p ON p.id = v.project_id LEFT JOIN users a ON a.id = v.author_id
      WHERE v.chef_id = $1 ORDER BY v.updated_at DESC LIMIT 30`, [id]);
    const s = await stats(id);
    res.json({
      person: { id: u.id, name: fullName(u), first_name: u.first_name, last_name: u.last_name, member_since: u.created_at, me: u.id === req.user.id, is_chef: s.chantiers > 0 },
      profile: publicProfile(await one("SELECT * FROM pro_profiles WHERE user_id = $1", [id])),
      stats: s,
      reviews: reviews.map((v) => ({ rating: v.rating, comment: v.comment, date: v.updated_at, city: v.city, author: shortName(v.first_name ? v : null) }))
    });
  }));

  /* ---------------------------------------------------------------- avis */
  async function ownerOf(req) {
    const m = await membership(req.params.id, req.user.id);
    if (!m || m.removed_at) fail(404, "Chantier introuvable.");
    if (m.role !== "owner") fail(403, "Seul le propriétaire du chantier peut donner un avis.");
    return one("SELECT * FROM projects WHERE id = $1", [req.params.id]);
  }

  // Les chefs du chantier (même retirés) et l'avis du propriétaire sur chacun.
  r.get("/projects/:id/reviews", auth, wrap(async (req, res) => {
    const p = await ownerOf(req);
    const rows = await all(`SELECT m.user_id, m.removed_at, u.first_name, u.last_name, v.rating, v.comment, v.updated_at
      FROM project_members m JOIN users u ON u.id = m.user_id LEFT JOIN reviews v ON v.project_id = m.project_id AND v.chef_id = m.user_id
      WHERE m.project_id = $1 AND m.label = 'chef' AND m.role <> 'owner' ORDER BY m.removed_at NULLS FIRST, m.joined_at`, [p.id]);
    res.json({
      finished: !!p.finished_at,
      chefs: rows.map((x) => ({
        user_id: x.user_id, name: fullName(x), first_name: x.first_name, removed: !!x.removed_at,
        can_review: !!p.finished_at || !!x.removed_at,
        review: x.rating ? { rating: x.rating, comment: x.comment, date: x.updated_at } : null
      }))
    });
  }));

  r.put("/projects/:id/reviews/:userId", auth, wrap(async (req, res) => {
    const p = await ownerOf(req);
    const target = await membership(p.id, req.params.userId);
    if (!target || target.role === "owner" || target.label !== "chef") fail(404, "Seul le chef de chantier peut recevoir un avis.");
    if (!p.finished_at && !target.removed_at) fail(409, "Vous pourrez donner votre avis quand le chantier sera terminé.");
    const rating = Number(req.body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail(400, "Choisissez une note de 1 à 5 étoiles.");
    const before = await one("SELECT 1 FROM reviews WHERE project_id = $1 AND chef_id = $2", [p.id, target.user_id]);
    const v = await one(`INSERT INTO reviews (project_id, chef_id, author_id, rating, comment) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (project_id, chef_id) DO UPDATE SET rating = $4, comment = $5, author_id = $3, updated_at = now() RETURNING *`,
    [p.id, target.user_id, req.user.id, rating, str(req.body?.comment, 1000)]);
    if (!before) notify.later(p.id, [target.user_id], req.user.id, { title: p.name, body: `${req.user.first_name} vous a laissé un avis : ${rating}/5`, path: `/profil/${target.user_id}` });
    res.json({ review: { rating: v.rating, comment: v.comment, date: v.updated_at } });
  }));
};
module.exports.SPECIALTIES = SPECIALTIES;
