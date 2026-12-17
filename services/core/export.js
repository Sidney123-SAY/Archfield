// Sprint 5 : récapitulatif du chantier en PDF (à garder, à montrer à la famille, à une banque ou à un notaire).
//
// Toujours sur fond blanc, pour l'impression. Contenu : chiffres clés, étapes, devis et factures, derniers rapports
// avec leurs photos. Seules les personnes qui suivent encore le chantier peuvent le télécharger.
//
//   GET  /projects/:id/export.pdf          avec la session (site web)
//   POST /projects/:id/export-link         lien signé valable 10 minutes (application mobile : ouvert dans le
//                                          navigateur du téléphone, qui n'a pas la session)
const fs = require("node:fs");
const path = require("node:path");
const PDFDocument = require("pdfkit");
const { one, all } = require("./db");

const NOIR = "#0B0B0C", AMBRE = "#D9921A", GRIS = "#6B6A66", LIGNE = "#DDD8CE";
const ARCH = "M26 86V56A48 48 0 0 1 50 14.4 48 48 0 0 1 74 56V86";
const LINK_SECONDS = 600;

// Les polices intégrées du PDF ne connaissent pas les espaces fines ni certains signes.
const clean = (s) => String(s ?? "").replace(/[\u202f\u00a0]/g, " ").replace(/[’]/g, "'").replace(/[…]/g, "...").replace(/[^\x00-\xff]/g, "");
// Franc CFA écrit « F », comme dans l'application.
const money = (n, cur) => ["XOF", "XAF", undefined, null, ""].includes(cur)
  ? clean(new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Number(n) || 0) + " F")
  : clean(new Intl.NumberFormat("fr-FR", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(Number(n) || 0));
const day = (d) => clean(new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d)));
const STEP = { todo: "A faire", doing: "En cours", done: "Fait" };
const DOC = { pending: "En attente", approved: "Approuvé", contested: "Contesté", withdrawn: "Retiré" };

function logo(doc, x, y, size) {
  doc.save().translate(x, y).scale(size / 100);
  doc.path(ARCH).lineWidth(9).lineCap("round").lineJoin("round").stroke(NOIR);
  doc.roundedRect(36, 56, 28, 10, 2).fill(AMBRE);
  doc.restore();
}

async function build(projectId, DIR) {
  const p = await one("SELECT * FROM projects WHERE id = $1", [projectId]);
  const owner = await one("SELECT first_name, last_name FROM users WHERE id = $1", [p.owner_id]);
  const steps = await all("SELECT * FROM steps WHERE project_id = $1 ORDER BY position, created_at", [projectId]);
  const docs = await all("SELECT * FROM documents WHERE project_id = $1 AND status <> 'withdrawn' ORDER BY created_at DESC LIMIT 60", [projectId]);
  const reports = await all(`SELECT r.*, u.first_name, u.last_name FROM reports r LEFT JOIN users u ON u.id = r.author_id
    WHERE r.project_id = $1 ORDER BY r.created_at DESC LIMIT 10`, [projectId]);
  const photos = reports.length ? await all(`SELECT rp.report_id, f.storage_key, f.mime FROM report_photos rp JOIN files f ON f.id = rp.file_id
    WHERE rp.report_id = ANY($1::uuid[]) ORDER BY rp.position`, [reports.map((r) => r.id)]) : [];
  const done = steps.filter((s) => s.status === "done").length;
  const lastProgress = reports.find((r) => r.progress !== null)?.progress;
  const progress = lastProgress ?? (steps.length ? Math.round((done / steps.length) * 100) : 0);
  const approved = docs.filter((d) => d.kind === "devis" && d.status === "approved").reduce((t, d) => t + Number(d.amount), 0);
  const invoiced = docs.filter((d) => d.kind === "facture" && d.status === "approved").reduce((t, d) => t + Number(d.amount), 0);

  const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true, info: { Title: clean(`${p.name} - récapitulatif`), Author: "Archfield" } });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const L = 48, W = doc.page.width - 96, bottom = () => doc.page.height - 70;
  const room = (h) => { if (doc.y + h > bottom()) doc.addPage(); };
  const title = (t) => { room(60); doc.moveDown(1.2).font("Helvetica-Bold").fontSize(13).fillColor(NOIR).text(t, L); doc.moveTo(L, doc.y + 4).lineTo(L + W, doc.y + 4).lineWidth(.8).strokeColor(LIGNE).stroke(); doc.moveDown(.8); };

  // En-tête
  logo(doc, L, 40, 30);
  doc.font("Helvetica-Bold").fontSize(14).fillColor(NOIR).text("Archfield", L + 36, 49);
  doc.font("Helvetica").fontSize(9).fillColor(GRIS).text(clean(`Récapitulatif au ${day(new Date())}`), L, 52, { width: W, align: "right" });
  doc.moveDown(2.4);
  doc.font("Helvetica-Bold").fontSize(24).fillColor(NOIR).text(clean(p.name), L);
  doc.font("Helvetica").fontSize(11).fillColor(GRIS).text(clean([p.city, p.country].filter(Boolean).join(", ") + ` · chantier de ${owner?.first_name || ""} ${owner?.last_name || ""}`));

  // Chiffres clés
  doc.moveDown(1.2);
  const boxes = [["Avancement", `${progress} %`], ["Étapes faites", `${done} / ${steps.length}`], ["Devis approuvés", money(approved, p.currency)],
    [p.budget !== null ? "Reste sur le budget" : "Factures approuvées", p.budget !== null ? money(Number(p.budget) - approved, p.currency) : money(invoiced, p.currency)]];
  const bw = (W - 30) / 4, by = doc.y;
  boxes.forEach(([k, v], i) => {
    const x = L + i * (bw + 10);
    doc.roundedRect(x, by, bw, 58, 6).fill("#F4F1EA");
    doc.font("Helvetica").fontSize(8.5).fillColor(GRIS).text(clean(k), x + 10, by + 10, { width: bw - 20 });
    doc.font("Helvetica-Bold").fontSize(14).fillColor(NOIR).text(clean(v), x + 10, by + 28, { width: bw - 20 });
  });
  doc.y = by + 58;
  doc.rect(L, doc.y + 12, W, 6).fill(LIGNE).rect(L, doc.y + 12, W * Math.min(progress, 100) / 100, 6).fill(AMBRE);
  doc.y += 18;
  if (p.budget !== null) doc.moveDown(.6).font("Helvetica").fontSize(9).fillColor(GRIS).text(clean(`Budget prévu : ${money(p.budget, p.currency)} · factures approuvées : ${money(invoiced, p.currency)}`), L);

  // Étapes
  title("Étapes");
  if (!steps.length) doc.font("Helvetica").fontSize(10).fillColor(GRIS).text("Aucune étape pour l'instant.", L);
  for (const s of steps) {
    room(18);
    const y = doc.y;
    doc.circle(L + 4, y + 5, 3.5).fill(s.status === "done" ? AMBRE : s.status === "doing" ? NOIR : LIGNE);
    doc.font("Helvetica").fontSize(10).fillColor(NOIR).text(clean(s.title), L + 16, y, { width: W - 140 });
    doc.fillColor(GRIS).text(clean(STEP[s.status] + (s.done_at ? ` · ${day(s.done_at)}` : "")), L + W - 120, y, { width: 120, align: "right" });
    doc.y = Math.max(doc.y, y + 16);
  }

  // Devis et factures
  title("Devis et factures");
  if (!docs.length) doc.font("Helvetica").fontSize(10).fillColor(GRIS).text("Aucun devis ni facture.", L);
  for (const d of docs) {
    room(30);
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(10).fillColor(NOIR).text(clean(`${d.kind === "devis" ? "Devis" : "Facture"} · ${d.title}`), L, y, { width: W - 200 });
    doc.font("Helvetica").fontSize(8.5).fillColor(GRIS).text(clean([d.supplier, day(d.created_at), d.status === "contested" && d.decision_note ? `contesté : ${d.decision_note}` : ""].filter(Boolean).join(" · ")), L, doc.y, { width: W - 200 });
    const h = doc.y;
    doc.font("Helvetica-Bold").fontSize(10).fillColor(NOIR).text(money(d.amount, d.currency), L + W - 190, y, { width: 110, align: "right" });
    doc.font("Helvetica").fontSize(8.5).fillColor(d.status === "approved" ? AMBRE : GRIS).text(clean(DOC[d.status]), L + W - 75, y + 1, { width: 75, align: "right" });
    doc.y = Math.max(h, y + 14) + 6;
  }

  // Derniers rapports avec photos (JPEG et PNG : le format que le PDF sait afficher)
  title("Derniers rapports");
  if (!reports.length) doc.font("Helvetica").fontSize(10).fillColor(GRIS).text("Aucun rapport pour l'instant.", L);
  for (const r of reports) {
    const pics = photos.filter((x) => x.report_id === r.id && /image\/(jpeg|png)/.test(x.mime)).slice(0, 3)
      .map((x) => path.join(DIR, x.storage_key)).filter((f) => fs.existsSync(f));
    room(pics.length ? 160 : 50);
    doc.font("Helvetica-Bold").fontSize(10).fillColor(NOIR).text(clean(`${day(r.created_at)} · ${r.first_name || ""} ${r.last_name || ""}`), L);
    const facts = [r.progress !== null ? `avancement ${r.progress} %` : "", r.workers ? `${r.workers} ouvrier${r.workers > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
    if (facts) doc.font("Helvetica").fontSize(8.5).fillColor(GRIS).text(clean(facts), L);
    if (r.note) doc.font("Helvetica").fontSize(10).fillColor(NOIR).text(clean(r.note), L, doc.y + 2, { width: W });
    if (pics.length) {
      const pw = (W - 20) / 3, y = doc.y + 6;
      pics.forEach((f, i) => { try { doc.image(f, L + i * (pw + 10), y, { fit: [pw, 110], align: "center", valign: "center" }); } catch { /* image illisible : ignorée */ } });
      doc.y = y + 116;
    }
    doc.moveDown(.8);
  }

  // Pied de page
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // sinon écrire sous la marge ajoute une page
    doc.font("Helvetica").fontSize(8).fillColor(GRIS).text(clean(`Archfield · ${p.name} · page ${i + 1} sur ${range.count}`), L, doc.page.height - 40, { width: W, align: "center", lineBreak: false });
  }
  doc.end();
  await new Promise((ok) => doc.on("end", ok));
  return { pdf: Buffer.concat(chunks), name: p.name };
}

const filename = (name) => `archfield-${String(name).normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40) || "chantier"}.pdf`;

module.exports = function exportRoutes(r, { auth, wrap, fail, access, sign, validSignature, DIR }) {
  async function send(res, projectId) {
    const { pdf, name } = await build(projectId, DIR);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${filename(name)}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.end(pdf);
  }
  r.get("/projects/:id/export.pdf", wrap(async (req, res) => {
    // Lien signé (téléphone) ou session.
    if (req.query.e && validSignature(`export.${req.params.id}`, req.query.e, req.query.s)) return send(res, req.params.id);
    if (!req.user) fail(401, "Connectez-vous pour continuer.");
    await access(req);
    return send(res, req.params.id);
  }));
  r.post("/projects/:id/export-link", auth, wrap(async (req, res) => {
    await access(req);
    const { e, s } = sign(`export.${req.params.id}`, LINK_SECONDS);
    res.json({ url: `/api/v2/projects/${req.params.id}/export.pdf?e=${e}&s=${s}`, expires_in: LINK_SECONDS });
  }));
};
