// Sprint 3 : étapes, rapport du jour avec photos, devis (approuver, contester, remplacer), échanges, résumé, retrait.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");

process.env.NODE_ENV = "test";
process.env.CORE_DB_DIR = "memory";
process.env.CORE_FILES_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "archfield-files-"));
process.env.LIMIT_FACTOR = "100";
const db = require("../services/core/db");
const router = require("../services/core/router");

let base;
const app = express();
app.use("/api/v2", router);
const server = app.listen(0);
test.before(async () => { await db.ready(); base = `http://127.0.0.1:${server.address().port}`; });
test.after(async () => { server.close(); await db.close(); });

async function call(method, p, { token, body, form } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers["Content-Type"] = "application/json";
  const r = await fetch(base + "/api/v2" + p, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  const type = r.headers.get("content-type") || "";
  return { status: r.status, body: type.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()), type };
}
const PW = "Chantier2026";
let n = 0;
async function signup(first) {
  const r = await call("POST", "/auth/register", { token: "-", body: { first_name: first, last_name: "T", email: `${first.toLowerCase()}${++n}@ex.fr`, password: PW } });
  return r.body;
}
// Une vraie image JPEG minuscule (en-tête suffisant pour la reconnaissance du type).
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1), Buffer.from([0xff, 0xd9])]);
const photo = (name = "a.jpg", buf = JPEG) => new Blob([buf], { type: "image/jpeg" });

let client, chef, viewer, intrus, P;
test.before(async () => {
  await db.ready();
  [client, chef, viewer, intrus] = [await signup("Awa"), await signup("Koffi"), await signup("Tata"), await signup("Intrus")];
  P = (await call("POST", "/projects", { token: client.token, body: { name: "Villa Awa", budget: 1000000 } })).body.project;
  for (const [u, role, label] of [[chef, "onsite", "chef"], [viewer, "viewer", ""]]) {
    const inv = await call("POST", `/projects/${P.id}/invitations`, { token: client.token, body: { first_name: u.user.first_name, role, label } });
    await call("POST", `/invitations/${inv.body.link.split("/i/")[1]}/accept`, { token: u.token });
  }
});

test("étapes libres : ajout, renommage, ordre, suppression ; lecture seule pour un simple spectateur", async () => {
  let r = await call("POST", `/projects/${P.id}/steps`, { token: client.token, body: { titles: ["Terrassement", "Fondations", "Élévation", "Toiture"] } });
  assert.equal(r.status, 201);
  const [a, b, c, d] = r.body.steps;
  r = await call("PATCH", `/projects/${P.id}/steps/${c.id}`, { token: chef.token, body: { title: "Élévation des murs" } });
  assert.equal(r.body.step.title, "Élévation des murs");
  r = await call("PUT", `/projects/${P.id}/steps/order`, { token: chef.token, body: { ids: [a.id, b.id, d.id, c.id] } });
  assert.equal(r.status, 200);
  assert.equal((await call("PUT", `/projects/${P.id}/steps/order`, { token: chef.token, body: { ids: [a.id] } })).status, 400);
  assert.equal((await call("DELETE", `/projects/${P.id}/steps/${d.id}`, { token: chef.token })).status, 200);
  r = await call("GET", `/projects/${P.id}/steps`, { token: viewer.token });
  assert.deepEqual(r.body.steps.map((s) => s.title), ["Terrassement", "Fondations", "Élévation des murs"]);
  assert.equal((await call("POST", `/projects/${P.id}/steps`, { token: viewer.token, body: { title: "X" } })).status, 403);
  assert.equal((await call("GET", `/projects/${P.id}/steps`, { token: intrus.token })).status, 404);
});

test("rapport du jour : photos vérifiées sur place, étape en cours, fichiers protégés", async () => {
  const steps = (await call("GET", `/projects/${P.id}/steps`, { token: chef.token })).body.steps;
  const form = new FormData();
  form.append("progress", "12"); form.append("workers", "6"); form.append("note", "Fouilles terminées.");
  form.append("step_id", steps[0].id); form.append("step_done", "1");
  form.append("meta", JSON.stringify([{ lat: 6.37, lng: 2.39, taken_at: new Date().toISOString() }, {}]));
  form.append("photos", photo(), "a.jpg"); form.append("photos", photo(), "b.jpg");
  let r = await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const rep = r.body.report;
  assert.equal(rep.progress, 12);
  assert.equal(rep.photos.length, 2);
  assert.deepEqual(rep.photos.map((p) => p.on_site), [true, false]);
  assert.equal(rep.step.title, "Terrassement");
  assert.equal((await call("GET", `/projects/${P.id}/steps`, { token: chef.token })).body.steps[0].status, "done");

  // Faux JPEG refusé ; lecture seule refusée ; rapport vide refusé.
  const bad = new FormData(); bad.append("photos", new Blob([Buffer.from("<html>pas une image</html>")]), "x.jpg");
  assert.equal((await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form: bad })).status, 400);
  const v = new FormData(); v.append("note", "coucou");
  assert.equal((await call("POST", `/projects/${P.id}/reports`, { token: viewer.token, form: v })).status, 403);
  assert.equal((await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form: new FormData() })).status, 400);

  // Le lien signé marche sans session ; sans signature, il faut avoir accès.
  const url = rep.photos[0].url;
  r = await fetch(base + url);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/jpeg");
  const bare = url.split("?")[0].replace("/api/v2", "");
  assert.equal((await call("GET", bare, { token: intrus.token })).status, 404);
  assert.equal((await call("GET", bare, { token: client.token })).status, 200);
  assert.equal((await fetch(base + url.replace(/s=[^&]+/, "s=faux"))).status, 404);

  r = await call("GET", `/projects/${P.id}/reports`, { token: client.token });
  assert.equal(r.body.reports.length, 1);
  assert.equal(r.body.reports[0].author.name, "Koffi T");
});

test("devis : le client approuve ou conteste (avec une raison), puis un 2e devis remplace le contesté", async () => {
  const f = new FormData();
  f.append("kind", "devis"); f.append("title", "Ciment, 48 sacs"); f.append("amount", "312 000"); f.append("supplier", "Quincaillerie Dossou");
  f.append("file", photo(), "devis.jpg");
  let r = await call("POST", `/projects/${P.id}/documents`, { token: chef.token, form: f });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const d1 = r.body.document;
  assert.equal(d1.amount, 312000);
  assert.equal(d1.currency, "XOF");
  assert.ok(d1.file.url);

  assert.equal((await call("POST", `/projects/${P.id}/documents/${d1.id}/decision`, { token: chef.token, body: { decision: "approve" } })).status, 403);
  assert.equal((await call("POST", `/projects/${P.id}/documents/${d1.id}/decision`, { token: client.token, body: { decision: "contest" } })).status, 400);
  r = await call("POST", `/projects/${P.id}/documents/${d1.id}/decision`, { token: client.token, body: { decision: "contest", note: "Trop cher, 6 000 F le sac ailleurs." } });
  assert.equal(r.body.document.status, "contested");
  assert.equal(r.body.document.decided_by, "Awa");
  assert.equal((await call("POST", `/projects/${P.id}/documents/${d1.id}/decision`, { token: client.token, body: { decision: "approve" } })).status, 409);

  const f2 = new FormData();
  f2.append("kind", "devis"); f2.append("title", "Ciment, 48 sacs (2e devis)"); f2.append("amount", "288000"); f2.append("replaces_id", d1.id);
  r = await call("POST", `/projects/${P.id}/documents`, { token: chef.token, form: f2 });
  const d2 = r.body.document;
  assert.equal(d2.replaces_id, d1.id);
  await call("POST", `/projects/${P.id}/documents/${d2.id}/decision`, { token: client.token, body: { decision: "approve" } });

  // Dépassement du budget (1 000 000) : un gros devis approuvé.
  const f3 = new FormData(); f3.append("kind", "devis"); f3.append("title", "Fer à béton"); f3.append("amount", "900000");
  const d3 = (await call("POST", `/projects/${P.id}/documents`, { token: chef.token, form: f3 })).body.document;
  let s = (await call("GET", `/projects/${P.id}/summary`, { token: client.token })).body;
  assert.equal(s.pending_documents, 1);
  assert.equal(s.over_budget, false);
  await call("POST", `/projects/${P.id}/documents/${d3.id}/decision`, { token: client.token, body: { decision: "approve" } });
  s = (await call("GET", `/projects/${P.id}/summary`, { token: client.token })).body;
  assert.equal(s.approved_total, 1188000);
  assert.equal(s.over_budget, true);
  assert.equal(s.progress, 12);
  assert.equal(s.steps.done, 1);
  assert.equal(s.steps.current.title, "Fondations");
  assert.equal(s.last_report.photos.length, 2);
});

test("échanges : messages, demande de vidéo, non lus", async () => {
  let r = await call("POST", `/projects/${P.id}/messages`, { token: client.token, body: { kind: "video_request" } });
  assert.equal(r.status, 201);
  assert.match(r.body.message.body, /vidéo/);
  await call("POST", `/projects/${P.id}/messages`, { token: client.token, body: { body: "Merci pour les photos !" } });
  assert.equal((await call("GET", `/projects/${P.id}/summary`, { token: chef.token })).body.unread_messages, 2);
  assert.equal((await call("GET", `/projects/${P.id}/summary`, { token: client.token })).body.unread_messages, 0);
  await call("POST", `/projects/${P.id}/messages`, { token: chef.token, body: { body: "Vidéo ce soir." } });
  assert.equal((await call("GET", `/projects/${P.id}/summary`, { token: chef.token })).body.unread_messages, 0);
  r = await call("GET", `/projects/${P.id}/messages`, { token: viewer.token });
  assert.deepEqual(r.body.messages.map((m) => m.author.name), ["Awa T", "Awa T", "Koffi T"]);
  assert.equal((await call("POST", `/projects/${P.id}/messages`, { token: chef.token, body: { body: "   " } })).status, 400);
  assert.equal((await call("GET", `/projects/${P.id}/messages`, { token: intrus.token })).status, 404);
});

test("retrait : le chef ne voit plus rien, sauf ses propres envois d'avant", async () => {
  const photoUrl = (await call("GET", `/projects/${P.id}/reports`, { token: chef.token })).body.reports[0].photos[0].url.split("?")[0].replace("/api/v2", "");
  await call("DELETE", `/projects/${P.id}/members/${chef.user.id}`, { token: client.token });
  for (const p of ["reports", "documents", "messages", "steps", "summary"]) assert.equal((await call("GET", `/projects/${P.id}/${p}`, { token: chef.token })).status, 404, p);
  const f = new FormData(); f.append("note", "après retrait");
  assert.equal((await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form: f })).status, 404);
  const mine = (await call("GET", `/projects/${P.id}/mine`, { token: chef.token })).body;
  assert.equal(mine.reports.length, 1);
  assert.equal(mine.documents.length, 3);
  assert.equal((await call("GET", photoUrl, { token: chef.token })).status, 200); // sa propre photo, prise avant
  assert.equal((await call("GET", `/projects/${P.id}/mine`, { token: client.token })).status, 404);
});
