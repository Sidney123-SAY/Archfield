// Sprint 4 : téléphones enregistrés et notifications (qui est prévenu, de quoi, et jamais l'auteur ni une personne retirée).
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
const { outbox } = require("../services/core/notify");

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


const TOK = (s) => `tok-${s}-`.padEnd(40, "x");
const wait = () => new Promise((r) => setTimeout(r, 150));
const last = () => outbox[outbox.length - 1];
const uid = (u) => u.user.id;

test("enregistrer un téléphone : jeton vérifié, compte obligatoire, oublié à la déconnexion", async () => {
  assert.equal((await call("POST", "/devices", { token: client.token, body: { token: "court" } })).status, 400);
  assert.equal((await call("POST", "/devices", { body: { token: TOK("x") } })).status, 401);
  for (const [u, k] of [[client, "client"], [chef, "chef"], [viewer, "viewer"]]) {
    assert.equal((await call("POST", "/devices", { token: u.token, body: { token: TOK(k), platform: "android" } })).status, 200);
  }
  // Le même jeton réenregistré par un autre compte (téléphone prêté) passe à ce compte.
  await call("POST", "/devices", { token: intrus.token, body: { token: TOK("pret") } });
  await call("POST", "/devices", { token: viewer.token, body: { token: TOK("pret") } });
  assert.equal((await db.one("SELECT user_id FROM devices WHERE token = $1", [TOK("pret")])).user_id, uid(viewer));
  await call("POST", "/devices/remove", { body: { token: TOK("pret") } });
  assert.equal(await db.one("SELECT 1 FROM devices WHERE token = $1", [TOK("pret")]), null);
});

test("rapport et devis : le client est prévenu, pas l'auteur ; la décision prévient l'auteur", async () => {
  const f = new FormData();
  f.append("photos", photo(), "a.jpg"); f.append("note", "Coulage de la dalle"); f.append("progress", "40");
  await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form: f });
  await wait();
  assert.deepEqual(last().users, [uid(client)]);
  assert.match(last().body, /Nouveau rapport de Koffi · 1 photo/);
  assert.equal(last().url, `/v1/chantier/${P.id}/journal`);

  const d = new FormData();
  d.append("kind", "devis"); d.append("title", "Ciment, 48 sacs"); d.append("amount", "250000");
  const doc = (await call("POST", `/projects/${P.id}/documents`, { token: chef.token, form: d })).body.document;
  await wait();
  assert.deepEqual(last().users, [uid(client)]);
  assert.doesNotMatch(last().body, /250/); // pas de montant sur l'écran verrouillé

  await call("POST", `/projects/${P.id}/documents/${doc.id}/decision`, { token: client.token, body: { decision: "contest", note: "Trop cher" } });
  await wait();
  assert.deepEqual(last().users, [uid(chef)]);
  assert.match(last().body, /contesté/);
  assert.equal(last().url, `/v1/chantier/${P.id}/document/${doc.id}`);
});

test("message : tout le monde sauf l'auteur, sans le texte ; une personne retirée n'est plus prévenue", async () => {
  await call("POST", `/projects/${P.id}/messages`, { token: client.token, body: { body: "Code du portail : 4589" } });
  await wait();
  assert.deepEqual(last().users.sort(), [uid(chef), uid(viewer)].sort());
  assert.doesNotMatch(last().body, /4589/);

  await call("DELETE", `/projects/${P.id}/members/${uid(chef)}`, { token: client.token });
  await call("POST", `/projects/${P.id}/messages`, { token: client.token, kind: "video_request", body: { kind: "video_request" } });
  await wait();
  assert.deepEqual(last().users, [uid(viewer)]);
  assert.match(last().body, /demande une vidéo/);
});

test("déconnexion avec le jeton du téléphone : plus de notification sur ce téléphone", async () => {
  await call("POST", "/auth/logout", { token: viewer.token, body: { device_token: TOK("viewer") } });
  assert.equal(await db.one("SELECT 1 FROM devices WHERE token = $1", [TOK("viewer")]), null);
});

test("notification d'essai : ses propres téléphones seulement, message clair sans Firebase", async () => {
  // Sans téléphone enregistré : on le dit.
  assert.equal((await call("POST", "/devices/test", { token: intrus.token })).status, 409);
  assert.equal((await call("POST", "/devices/test", {})).status, 401);
  // Avec un téléphone, mais sans clé Firebase (les tests n'en ont pas) : on le dit aussi, et rien ne part ailleurs.
  await call("POST", "/devices", { token: client.token, body: { token: TOK("essai"), platform: "android" } });
  const before = outbox.length;
  const r = await call("POST", "/devices/test", { token: client.token });
  assert.equal(r.status, 503);
  assert.deepEqual(outbox.slice(before).map((m) => m.users), [[uid(client)]]);
});
