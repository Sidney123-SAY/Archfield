// Profil du chef, avis des clients, tutoriel.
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
const uid = (u) => u.user.id;

let client, chef, tata, autre, P;
async function join(u, role, label) {
  const inv = await call("POST", `/projects/${P.id}/invitations`, { token: client.token, body: { first_name: u.user.first_name, role, label } });
  await call("POST", `/invitations/${inv.body.link.split("/i/")[1]}/accept`, { token: u.token });
}
test.before(async () => {
  await db.ready();
  [client, chef, tata, autre] = [await signup("Awa"), await signup("Koffi"), await signup("Tata"), await signup("Inconnu")];
  P = (await call("POST", "/projects", { token: client.token, body: { name: "Villa Awa", city: "Lomé" } })).body.project;
  await join(chef, "onsite", "chef");
  await join(tata, "onsite", "proche");
});

test("tutoriel : pas vu à l'inscription, puis vu", async () => {
  assert.equal((await call("GET", "/me", { token: chef.token })).body.user.tutorial_seen, false);
  assert.equal((await call("POST", "/me/tutorial", { token: chef.token })).status, 200);
  assert.equal((await call("GET", "/me", { token: chef.token })).body.user.tutorial_seen, true);
});

test("profil du chef : déclaré par lui, chiffres calculés, visible seulement de qui partage un chantier", async () => {
  let r = await call("GET", "/me/profile", { token: chef.token });
  assert.equal(r.body.is_chef, true);
  assert.equal(r.body.profile, null);
  assert.equal((await call("GET", "/me/profile", { token: tata.token })).body.is_chef, false, "un proche n'est pas chef");

  assert.equal((await call("PUT", "/me/profile", { token: chef.token, body: { experience_years: 80 } })).status, 400);
  r = await call("PUT", "/me/profile", { token: chef.token, body: { experience_years: 12, specialties: ["maison", "plomberie", "pirate", "maison"], zone: "Lomé et environs", bio: "Maisons R+1 depuis 2012." } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.profile.specialties, ["maison", "plomberie"]);

  const f = new FormData();
  f.append("progress", "20"); f.append("note", "Fondations"); f.append("photos", new Blob([JPEG]), "a.jpg");
  f.append("meta", JSON.stringify([{ lat: 6.13, lng: 1.22 }]));
  assert.equal((await call("POST", `/projects/${P.id}/reports`, { token: chef.token, form: f })).status, 201);

  r = await call("GET", `/people/${uid(chef)}`, { token: client.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.person.name, "Koffi T");
  assert.equal(r.body.person.is_chef, true);
  assert.equal(r.body.profile.experience_years, 12);
  assert.equal(r.body.stats.chantiers, 1);
  assert.equal(r.body.stats.en_cours, 1);
  assert.equal(r.body.stats.rapports, 1);
  assert.equal(r.body.stats.photos, 1);
  assert.equal(r.body.stats.note, null);
  assert.equal((await call("GET", `/people/${uid(chef)}`, { token: tata.token })).status, 200, "les membres du chantier le voient");
  assert.equal((await call("GET", `/people/${uid(chef)}`, { token: autre.token })).status, 404, "un inconnu ne le voit pas");
  assert.equal((await call("GET", `/people/${uid(tata)}`, { token: client.token })).body.person.is_chef, false);
});

test("avis : propriétaire seulement, chef seulement, chantier terminé ou chef retiré", async () => {
  let r = await call("GET", `/projects/${P.id}/reviews`, { token: client.token });
  assert.deepEqual(r.body.chefs.map((c) => [c.name, c.can_review]), [["Koffi T", false]], "le proche n'apparaît pas");
  assert.equal((await call("PUT", `/projects/${P.id}/reviews/${uid(chef)}`, { token: client.token, body: { rating: 5 } })).status, 409, "chantier pas terminé");
  assert.equal((await call("GET", `/projects/${P.id}/reviews`, { token: chef.token })).status, 403);

  await call("POST", "/devices", { token: chef.token, body: { token: "tok-chef-".padEnd(40, "x") } });
  assert.equal((await call("PATCH", `/projects/${P.id}`, { token: client.token, body: { finished: true } })).status, 200);
  assert.equal((await call("PUT", `/projects/${P.id}/reviews/${uid(tata)}`, { token: client.token, body: { rating: 5 } })).status, 404, "pas d'avis sur un proche");
  assert.equal((await call("PUT", `/projects/${P.id}/reviews/${uid(chef)}`, { token: client.token, body: { rating: 6 } })).status, 400);
  assert.equal((await call("PUT", `/projects/${P.id}/reviews/${uid(chef)}`, { token: tata.token, body: { rating: 1 } })).status, 403, "un proche ne note pas");
  r = await call("PUT", `/projects/${P.id}/reviews/${uid(chef)}`, { token: client.token, body: { rating: 4, comment: "Sérieux, photos chaque jour." } });
  assert.equal(r.status, 200);
  await new Promise((ok) => setTimeout(ok, 150));
  assert.deepEqual(outbox[outbox.length - 1].users, [uid(chef)]);
  assert.equal(outbox[outbox.length - 1].url, `/v1/profil/${uid(chef)}`);
  // Modifier son avis : toujours un seul avis par chantier.
  await call("PUT", `/projects/${P.id}/reviews/${uid(chef)}`, { token: client.token, body: { rating: 5, comment: "Très sérieux." } });

  r = await call("GET", `/people/${uid(chef)}`, { token: chef.token });
  assert.equal(r.body.person.me, true);
  assert.equal(r.body.stats.avis, 1);
  assert.equal(r.body.stats.note, 5);
  assert.equal(r.body.stats.termines, 1);
  assert.deepEqual(r.body.reviews.map((v) => [v.rating, v.comment, v.author, v.city]), [[5, "Très sérieux.", "Awa T.", "Lomé"]]);
});

test("avis sur un chef retiré, chantier en cours", async () => {
  const Q = (await call("POST", "/projects", { token: client.token, body: { name: "Boutique" } })).body.project;
  const inv = await call("POST", `/projects/${Q.id}/invitations`, { token: client.token, body: { first_name: "Inconnu", role: "onsite", label: "chef" } });
  await call("POST", `/invitations/${inv.body.link.split("/i/")[1]}/accept`, { token: autre.token });
  await call("DELETE", `/projects/${Q.id}/members/${uid(autre)}`, { token: client.token });
  const r = await call("GET", `/projects/${Q.id}/reviews`, { token: client.token });
  assert.deepEqual(r.body.chefs.map((c) => [c.removed, c.can_review]), [[true, true]]);
  assert.equal((await call("PUT", `/projects/${Q.id}/reviews/${uid(autre)}`, { token: client.token, body: { rating: 2, comment: "Absent." } })).status, 200);
  assert.equal((await call("GET", `/people/${uid(autre)}`, { token: client.token })).body.stats.note, 2, "le propriétaire voit encore le profil du chef retiré");
});
