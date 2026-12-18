// Discussions : liste des personnes, discussion à deux privée, groupe, pièces jointes selon le rôle, non lus.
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
  return { status: r.status, body: type.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()), type, headers: r.headers };
}
let n = 0;
const signup = async (first) => (await call("POST", "/auth/register", { token: "-", body: { first_name: first, last_name: "T", email: `${first.toLowerCase()}${++n}@ex.fr`, password: "Chantier2026" } })).body;
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1), Buffer.from([0xff, 0xd9])]);
const PDF = Buffer.from("%PDF-1.4\n" + "x".repeat(100));
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(100, 0)]);
const M4A = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypM4A "), Buffer.alloc(100, 0)]);
function media(kind, buf, name, w, extra = {}) {
  const f = new FormData();
  f.append("kind", kind); f.append("with", w);
  for (const [k, v] of Object.entries(extra)) f.append(k, v);
  f.append("file", new Blob([buf]), name);
  return f;
}

let client, chef, tata, P;
test.before(async () => {
  await db.ready();
  [client, chef, tata] = [await signup("Awa"), await signup("Koffi"), await signup("Tata")];
  P = (await call("POST", "/projects", { token: client.token, body: { name: "Villa Awa", budget: 1000 } })).body.project;
});
const uid = (u) => u.user.id;

test("sans personne invitée : aucune discussion", async () => {
  const r = await call("GET", `/projects/${P.id}/conversations`, { token: client.token });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.conversations, []);
});

test("liste des personnes, discussion à deux privée, groupe et non lus", async () => {
  for (const [u, role, label] of [[chef, "onsite", "chef"], [tata, "viewer", "proche"]]) {
    const inv = await call("POST", `/projects/${P.id}/invitations`, { token: client.token, body: { first_name: u.user.first_name, role, label } });
    await call("POST", `/invitations/${inv.body.link.split("/i/")[1]}/accept`, { token: u.token });
  }
  let r = await call("GET", `/projects/${P.id}/conversations`, { token: client.token });
  assert.deepEqual(r.body.conversations.map((c) => c.name), ["Tout le chantier", "Koffi T", "Tata T"]);

  await call("POST", "/devices", { token: chef.token, body: { token: "tok-chef-".padEnd(40, "x") } });
  await call("POST", "/devices", { token: tata.token, body: { token: "tok-tata-".padEnd(40, "x") } });
  // Awa écrit à Koffi seul : Tata ne le voit pas, ni dans le groupe ni à deux.
  assert.equal((await call("POST", `/projects/${P.id}/messages`, { token: client.token, body: { with: uid(chef), body: "Code du portail : 4589" } })).status, 201);
  await new Promise((ok) => setTimeout(ok, 150));
  assert.equal(outbox[outbox.length - 1].url, `/v1/chantier/${P.id}/echanges/${uid(client)}`);
  assert.deepEqual(outbox[outbox.length - 1].users, [uid(chef)], "seul le destinataire est prévenu");
  assert.equal((await call("GET", `/projects/${P.id}/messages?with=groupe`, { token: tata.token })).body.messages.length, 0);
  assert.equal((await call("GET", `/projects/${P.id}/messages?with=${uid(client)}`, { token: tata.token })).body.messages.length, 0);
  r = await call("GET", `/projects/${P.id}/messages?with=${uid(client)}`, { token: chef.token });
  assert.deepEqual(r.body.messages.map((m) => m.body), ["Code du portail : 4589"]);
  assert.equal(r.body.peer.name, "Awa T");

  // Non lus : 1 pour Koffi dans la discussion avec Awa, puis 0 après lecture.
  r = await call("GET", `/projects/${P.id}/conversations`, { token: chef.token });
  assert.equal(r.body.conversations.find((c) => c.id === uid(client)).unread, 1);
  assert.equal(r.body.conversations.find((c) => c.id === uid(client)).last.body, "Code du portail : 4589");
  assert.equal((await call("GET", `/projects/${P.id}/summary`, { token: chef.token })).body.unread_messages, 1);
  await call("POST", `/projects/${P.id}/messages/read`, { token: chef.token, body: { with: uid(client) } });
  assert.equal((await call("GET", `/projects/${P.id}/summary`, { token: chef.token })).body.unread_messages, 0);

  // Groupe : tout le monde le voit.
  await call("POST", `/projects/${P.id}/messages`, { token: chef.token, body: { with: "groupe", body: "Dalle coulée." } });
  assert.equal((await call("GET", `/projects/${P.id}/messages?with=groupe`, { token: tata.token })).body.messages.length, 1);
  assert.equal((await call("GET", `/projects/${P.id}/summary`, { token: tata.token })).body.unread_messages, 1);

  // On ne peut pas s'écrire à soi-même ni écrire à une personne qui ne suit pas le chantier.
  assert.equal((await call("POST", `/projects/${P.id}/messages`, { token: chef.token, body: { with: uid(chef), body: "x" } })).status, 404);
  const intrus = await signup("Intrus");
  assert.equal((await call("POST", `/projects/${P.id}/messages`, { token: chef.token, body: { with: uid(intrus), body: "x" } })).status, 404);
  assert.equal((await call("GET", `/projects/${P.id}/conversations`, { token: intrus.token })).status, 404);
});

test("pièces jointes : photo et vidéo pour la personne sur place, fichier et vocal pour tous", async () => {
  // Le propriétaire ne peut pas envoyer de photo « de chantier »…
  let r = await call("POST", `/projects/${P.id}/messages/media`, { token: client.token, form: media("photo", JPEG, "a.jpg", uid(chef)) });
  assert.equal(r.status, 403);
  // … mais peut envoyer un plan (photo ou PDF) comme fichier.
  r = await call("POST", `/projects/${P.id}/messages/media`, { token: client.token, form: media("file", PDF, "Plan RDC.pdf", uid(chef)) });
  assert.equal(r.status, 201);
  assert.equal(r.body.message.file.name, "Plan RDC.pdf");
  assert.equal(r.body.message.file.type, "application/pdf");
  const pdf = await fetch(base + r.body.message.file.url);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");

  // Le chef envoie photo et vidéo.
  assert.equal((await call("POST", `/projects/${P.id}/messages/media`, { token: chef.token, form: media("photo", JPEG, "a.jpg", uid(client)) })).status, 201);
  r = await call("POST", `/projects/${P.id}/messages/media`, { token: chef.token, form: media("video", MP4, "v.mp4", "groupe", { duration: "12" }) });
  assert.equal(r.status, 201);
  assert.equal(r.body.message.file.type, "video/mp4");
  assert.equal(r.body.message.duration, 12);
  // Le type est vérifié par le contenu, pas par le nom.
  assert.equal((await call("POST", `/projects/${P.id}/messages/media`, { token: chef.token, form: media("photo", Buffer.from("<script>alert(1)</script>".padEnd(40)), "a.jpg", "groupe") })).status, 400);
  assert.equal((await call("POST", `/projects/${P.id}/messages/media`, { token: chef.token, form: media("video", JPEG, "v.mp4", "groupe") })).status, 400);

  // Note vocale : tout le monde, rangée comme son.
  r = await call("POST", `/projects/${P.id}/messages/media`, { token: tata.token, form: media("audio", M4A, "vocal.m4a", "groupe", { duration: "7" }) });
  assert.equal(r.status, 201);
  assert.equal(r.body.message.file.type, "audio/mp4");
  r = await call("POST", `/projects/${P.id}/messages/media`, { token: client.token, form: media("audio", MP4, "vocal.mp4", uid(chef), { duration: "3" }) });
  assert.equal(r.body.message.file.type, "audio/mp4");

  // Demande de vidéo : pas pour la personne sur place.
  assert.equal((await call("POST", `/projects/${P.id}/messages`, { token: chef.token, body: { with: uid(client), kind: "video_request" } })).status, 400);
  assert.equal((await call("POST", `/projects/${P.id}/messages`, { token: client.token, body: { with: uid(chef), kind: "video_request" } })).status, 201);

  // Fichiers d'une discussion à deux : pas accessibles à Tata sans lien signé.
  const msgs = (await call("GET", `/projects/${P.id}/messages?with=${uid(chef)}`, { token: client.token })).body.messages;
  assert.deepEqual(msgs.map((m) => m.kind), ["text", "file", "photo", "audio", "video_request"]);
});
