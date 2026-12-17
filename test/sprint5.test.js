// Sprint 5 : rappel du rapport du jour, récapitulatif PDF (accès, lien signé).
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
process.env.REPORT_REMINDER_HOUR = "17";
const db = require("../services/core/db");
const router = require("../services/core/router");
const { outbox } = require("../services/core/notify");
const rappels = require("../services/core/rappels");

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



// Jeudi 17 décembre 2026 : 18 h à Cotonou (UTC+1), puis 15 h, puis dimanche 20 décembre 18 h.
const JEUDI_18H = new Date("2026-12-17T17:00:00Z"), JEUDI_15H = new Date("2026-12-17T14:00:00Z"), DIMANCHE = new Date("2026-12-20T17:00:00Z");

test("rappel du rapport : à 17 h heure du chantier, une seule fois, seulement pour la personne sur place", async () => {
  await db.query("UPDATE projects SET country = 'BJ' WHERE id = $1", [P.id]);
  await call("POST", "/devices", { token: chef.token, body: { token: "tok-chef-".padEnd(40, "x") } });
  await call("POST", "/devices", { token: client.token, body: { token: "tok-client-".padEnd(40, "x") } });
  const before = outbox.length;
  assert.equal(await rappels.run(JEUDI_15H), 0);  // trop tôt
  assert.equal(await rappels.run(DIMANCHE), 0);   // pas le dimanche
  assert.equal(await rappels.run(JEUDI_18H), 1);
  const m = outbox[outbox.length - 1];
  assert.deepEqual(m.users, [chef.user.id]);
  assert.equal(m.url, `/v1/chantier/${P.id}/nouveau-rapport`);
  assert.equal(await rappels.run(JEUDI_18H), 0);  // pas deux fois le même jour
  assert.equal(outbox.length, before + 1);
});

test("rappel du rapport : rien si un rapport est déjà arrivé dans la journée", async () => {
  const f = new FormData(); f.append("note", "Ferraillage");
  const rep = (await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form: f })).body.report;
  await db.query("UPDATE reports SET created_at = $1 WHERE id = $2", ["2026-12-18T09:00:00Z", rep.id]);
  assert.equal(await rappels.run(new Date("2026-12-18T17:30:00Z")), 0);
  assert.equal(await rappels.run(new Date("2026-12-19T17:30:00Z")), 1); // samedi sans rapport
});

test("récapitulatif PDF : membres seulement, lien signé pour le téléphone", async () => {
  const d = new FormData(); d.append("kind", "devis"); d.append("title", "Ciment, 48 sacs"); d.append("amount", "250000");
  const doc = (await call("POST", `/projects/${P.id}/documents`, { token: chef.token, form: d })).body.document;
  await call("POST", `/projects/${P.id}/documents/${doc.id}/decision`, { token: client.token, body: { decision: "approve" } });
  const f = new FormData(); f.append("photos", photo(), "a.jpg"); f.append("note", "Dalle coulée, séchage en cours"); f.append("progress", "45");
  await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form: f });

  let r = await call("GET", `/projects/${P.id}/export.pdf`, { token: client.token });
  assert.equal(r.status, 200);
  assert.match(r.type, /application\/pdf/);
  assert.equal(r.body.slice(0, 5).toString(), "%PDF-");
  assert.ok(r.body.length > 2000);
  assert.equal((await call("GET", `/projects/${P.id}/export.pdf`, { token: viewer.token })).status, 200);
  assert.equal((await call("GET", `/projects/${P.id}/export.pdf`, { token: intrus.token })).status, 404);
  assert.equal((await call("GET", `/projects/${P.id}/export.pdf`)).status, 401);

  const link = (await call("POST", `/projects/${P.id}/export-link`, { token: chef.token })).body.url;
  assert.match(link, /export\.pdf\?e=\d+&s=/);
  r = await call("GET", link.replace("/api/v2", ""));
  assert.equal(r.status, 200);
  assert.equal((await call("GET", link.replace("/api/v2", "").replace(/s=./, "s=x"))).status, 401);
  assert.equal((await call("POST", `/projects/${P.id}/export-link`, { token: intrus.token })).status, 404);
});

test("suppression du compte : les photos de ses chantiers sont effacées du disque", async () => {
  const u = await signup("Efface");
  const p = (await call("POST", "/projects", { token: u.token, body: { name: "À effacer" } })).body.project;
  const f = new FormData(); f.append("photos", photo(), "a.jpg"); f.append("note", "x");
  await call("POST", `/projects/${p.id}/reports`, { token: u.token, form: f });
  const keys = (await db.all("SELECT storage_key FROM files WHERE project_id = $1", [p.id])).map((r) => r.storage_key);
  assert.equal(keys.length, 1);
  assert.ok(fs.existsSync(path.join(process.env.CORE_FILES_DIR, keys[0])));
  assert.equal((await call("DELETE", "/me", { token: u.token, body: { password: PW } })).status, 200);
  assert.equal(fs.existsSync(path.join(process.env.CORE_FILES_DIR, keys[0])), false);
});
