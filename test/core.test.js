// API V1 (services/core) : inscription, connexion, chantiers, invitation d'un chef ou d'un proche, retrait d'accès.
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

process.env.NODE_ENV = "test";
process.env.CORE_DB_DIR = "memory";
process.env.LIMIT_FACTOR = "100";
const db = require("../services/core/db");
const router = require("../services/core/router");

let base;
const app = express();
app.use("/api/v2", router);
const server = app.listen(0);
test.before(async () => { await db.ready(); base = `http://127.0.0.1:${server.address().port}/api/v2`; });
test.after(async () => { server.close(); await db.close(); });

// Client « mobile » : jeton Bearer. Client « web » : cookie.
async function call(method, path, { token, cookie, body, origin } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  const r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json(), cookie: r.headers.get("set-cookie") };
}
const PW = "Chantier2026";
async function signup(first, email, phone) {
  const r = await call("POST", "/auth/register", { token: "-", body: { first_name: first, last_name: "Test", email, phone, password: PW, password_confirm: PW } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}

test("inscription : règles, doublons, confirmation du téléphone par code", async () => {
  let r = await call("POST", "/auth/register", { token: "-", body: { first_name: "A", last_name: "B", email: "a@b.fr", password: "court1" } });
  assert.equal(r.status, 400);
  r = await call("POST", "/auth/register", { token: "-", body: { first_name: "A", last_name: "B", email: "a@b.fr", password: PW, password_confirm: PW + "x" } });
  assert.match(r.body.error, /correspondent pas/);
  r = await call("POST", "/auth/register", { token: "-", body: { first_name: "A", last_name: "B", password: PW } });
  assert.equal(r.status, 400);

  const awa = await signup("Awa", "Awa@Exemple.fr", "+33 6 12 34 56 78");
  assert.equal(awa.user.email, "awa@exemple.fr");
  assert.equal(awa.user.phone, "+33612345678");
  assert.equal(awa.user.phone_verified, false);
  assert.equal(awa.verify.via, "sms");
  assert.match(awa.verify.test_code, /^\d{6}$/);

  r = await call("POST", "/auth/register", { token: "-", body: { first_name: "X", last_name: "Y", email: "autre@x.fr", phone: "0033612345678", password: PW } });
  assert.equal(r.status, 409);

  r = await call("POST", "/auth/verify", { token: awa.token, body: { code: "000000" === awa.verify.test_code ? "111111" : "000000" } });
  assert.equal(r.status, 400);
  r = await call("POST", "/auth/verify", { token: awa.token, body: { code: awa.verify.test_code } });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.phone_verified, true);
});

test("connexion par e-mail ou téléphone, sessions, déconnexion, mot de passe oublié", async () => {
  await signup("Kofi", "kofi@exemple.fr", "+22997000001");
  let r = await call("POST", "/auth/login", { token: "-", body: { login: "kofi@exemple.fr", password: "mauvais12345" } });
  assert.equal(r.status, 401);
  r = await call("POST", "/auth/login", { token: "-", body: { login: "inconnu@exemple.fr", password: PW } });
  assert.equal(r.status, 401);
  r = await call("POST", "/auth/login", { token: "-", body: { login: "+229 97 00 00 01", password: PW } });
  assert.equal(r.status, 200);
  const token = r.body.token;
  assert.match(r.cookie, /af_s=.*HttpOnly/);
  assert.equal((await call("GET", "/me", { token })).body.user.first_name, "Kofi");

  // Mot de passe oublié : même réponse que le compte existe ou non ; l'ancien jeton ne marche plus.
  r = await call("POST", "/auth/code/send", { token: "-", body: { login: "personne@exemple.fr", purpose: "reset" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.test_code, undefined);
  r = await call("POST", "/auth/code/send", { token: "-", body: { login: "kofi@exemple.fr", purpose: "reset" } });
  const code = r.body.test_code;
  r = await call("POST", "/auth/password/reset", { token: "-", body: { login: "kofi@exemple.fr", code, password: "court" } });
  assert.equal(r.status, 400);
  r = await call("POST", "/auth/password/reset", { token: "-", body: { login: "kofi@exemple.fr", code, password: "Nouveau2026x" } });
  assert.equal(r.status, 200);
  assert.equal((await call("GET", "/me", { token })).status, 401);
  const t2 = r.body.token;
  assert.equal((await call("POST", "/auth/logout", { token: t2 })).status, 200);
  assert.equal((await call("GET", "/me", { token: t2 })).status, 401);
});

test("protection CSRF : avec le cookie, une modification doit venir du site", async () => {
  const u = await signup("Mia", "mia@exemple.fr");
  const cookie = `af_s=${u.token}`;
  let r = await call("POST", "/projects", { cookie, origin: "https://pirate.example", body: { name: "X" } });
  assert.equal(r.status, 403);
  r = await call("POST", "/projects", { cookie, body: { name: "Maison Mia" } }); // sans Origin : même hôte
  assert.equal(r.status, 201);
  assert.equal((await call("GET", "/projects", { cookie })).body.projects.length, 1);
});

test("chantier : le client invite un chef et un proche, puis retire le chef", async () => {
  const client = await signup("Adjoa", "adjoa@exemple.fr", "+33700000001");
  const chef = await signup("Koffi", null, "+22997000002");
  const proche = await signup("Maman", "maman@exemple.fr");
  const intrus = await signup("Intrus", "intrus@exemple.fr");

  let r = await call("POST", "/projects", { token: client.token, body: { name: "Villa Awa", city: "Cotonou", country: "bj", kind: "neuf", budget: 45000000 } });
  assert.equal(r.status, 201);
  const p = r.body.project;
  assert.equal(p.budget, 45000000);
  assert.equal(p.currency, "XOF");
  assert.equal(p.country, "BJ");

  // Personne d'autre ne voit le chantier ; seul le client invite.
  assert.equal((await call("GET", `/projects/${p.id}`, { token: intrus.token })).status, 404);
  assert.equal((await call("GET", `/projects/not-a-uuid`, { token: intrus.token })).status, 404);

  r = await call("POST", `/projects/${p.id}/invitations`, { token: client.token, body: { first_name: "Koffi", phone: "+229 97 00 00 02", label: "chef" } });
  assert.equal(r.status, 201);
  assert.match(r.body.link, /\/i\/[A-Za-z0-9_-]{40,}$/);
  assert.match(r.body.share.whatsapp, /^https:\/\/wa\.me\/22997000002\?text=/);
  const chefToken = r.body.link.split("/i/")[1];

  r = await call("GET", `/invitations/${chefToken}`);
  assert.equal(r.body.status, "pending");
  assert.equal(r.body.project.name, "Villa Awa");
  assert.equal(r.body.inviter, "Adjoa Test");
  assert.equal(r.body.label, "chef");
  assert.equal((await call("GET", "/invitations/faux")).status, 404);

  r = await call("POST", `/invitations/${chefToken}/accept`, { token: chef.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.role, "onsite");
  r = await call("POST", `/invitations/${chefToken}/accept`, { token: intrus.token });
  assert.equal(r.status, 410); // déjà utilisée

  r = await call("POST", `/projects/${p.id}/invitations`, { token: client.token, body: { first_name: "Maman", label: "proche" } });
  await call("POST", `/invitations/${r.body.link.split("/i/")[1]}/accept`, { token: proche.token });

  // Le chef voit le chantier mais ne peut ni inviter ni retirer.
  r = await call("GET", "/projects", { token: chef.token });
  assert.deepEqual(r.body.projects.map((x) => [x.name, x.status, x.my_label]), [["Villa Awa", "active", "chef"]]);
  assert.equal((await call("POST", `/projects/${p.id}/invitations`, { token: chef.token, body: { first_name: "X" } })).status, 403);
  assert.equal((await call("DELETE", `/projects/${p.id}/members/${client.user.id}`, { token: chef.token })).status, 403);

  r = await call("GET", `/projects/${p.id}/members`, { token: client.token });
  assert.deepEqual(r.body.members.map((m) => [m.first_name, m.role, m.label]), [["Adjoa", "owner", ""], ["Koffi", "onsite", "chef"], ["Maman", "onsite", "proche"]]);
  r = await call("GET", `/projects/${p.id}/members`, { token: chef.token });
  assert.equal(r.body.members[0].phone, undefined); // seuls les propriétaires voient les numéros

  // Retrait : l'accès est coupé tout de suite ; il voit qui l'a retiré et quand.
  assert.equal((await call("DELETE", `/projects/${p.id}/members/${client.user.id}`, { token: client.token })).status, 409);
  assert.equal((await call("DELETE", `/projects/${p.id}/members/${chef.user.id}`, { token: client.token })).status, 200);
  assert.equal((await call("GET", `/projects/${p.id}/members`, { token: chef.token })).status, 404);
  r = await call("GET", `/projects/${p.id}`, { token: chef.token });
  assert.equal(r.body.status, "removed");
  assert.equal(r.body.removed_by, "Adjoa Test");
  assert.ok(r.body.removed_at);
  assert.equal(r.body.project.budget, undefined);
  r = await call("GET", "/projects", { token: chef.token });
  assert.equal(r.body.projects[0].status, "removed");
  assert.equal(r.body.projects[0].removed_by, "Adjoa");

  // Le chef masque le chantier ; le proche, lui, suit toujours.
  assert.equal((await call("POST", `/projects/${p.id}/hide`, { token: chef.token })).status, 200);
  assert.equal((await call("GET", "/projects", { token: chef.token })).body.projects.length, 0);
  assert.equal((await call("GET", `/projects/${p.id}`, { token: proche.token })).body.status, "active");

  // Réinvité, il retrouve l'accès.
  r = await call("POST", `/projects/${p.id}/invitations`, { token: client.token, body: { first_name: "Koffi", label: "chef" } });
  const again = r.body.link.split("/i/")[1];
  const invId = r.body.invitation.id;
  assert.equal((await call("GET", `/projects/${p.id}/invitations`, { token: client.token })).body.invitations.length, 1);
  await call("POST", `/invitations/${again}/accept`, { token: chef.token });
  assert.equal((await call("GET", `/projects/${p.id}`, { token: chef.token })).body.status, "active");
  assert.equal((await call("DELETE", `/projects/${p.id}/invitations/${invId}`, { token: client.token })).status, 404); // déjà acceptée

  // Une invitation annulée ne marche plus.
  r = await call("POST", `/projects/${p.id}/invitations`, { token: client.token, body: { first_name: "Z" } });
  await call("DELETE", `/projects/${p.id}/invitations/${r.body.invitation.id}`, { token: client.token });
  assert.equal((await call("POST", `/invitations/${r.body.link.split("/i/")[1]}/accept`, { token: intrus.token })).status, 410);
});

test("un chef suit plusieurs chantiers, les plus récents d'abord", async () => {
  const chef = await signup("Edem", "edem@exemple.fr");
  for (const name of ["Maison Mensah", "Duplex Akpovi", "Immeuble Dossa"]) {
    const c = await signup("Client" + name.length, `${name.replace(/\W/g, "").toLowerCase()}@exemple.fr`);
    const p = (await call("POST", "/projects", { token: c.token, body: { name } })).body.project;
    const inv = await call("POST", `/projects/${p.id}/invitations`, { token: c.token, body: { first_name: "Edem", label: "chef" } });
    await call("POST", `/invitations/${inv.body.link.split("/i/")[1]}/accept`, { token: chef.token });
  }
  const r = await call("GET", "/projects", { token: chef.token });
  assert.deepEqual(r.body.projects.map((x) => x.name), ["Immeuble Dossa", "Duplex Akpovi", "Maison Mensah"]);
});

test("suppression du compte : mot de passe exigé, tout part avec", async () => {
  const u = await signup("Sena", "sena@exemple.fr");
  const p = (await call("POST", "/projects", { token: u.token, body: { name: "Atelier" } })).body.project;
  assert.equal((await call("DELETE", "/me", { token: u.token, body: { password: "mauvais12345" } })).status, 403);
  assert.equal((await call("DELETE", "/me", { token: u.token, body: { password: PW } })).status, 200);
  assert.equal((await call("GET", "/me", { token: u.token })).status, 401);
  assert.equal((await db.one("SELECT COUNT(*)::int AS n FROM projects WHERE id = $1", [p.id])).n, 0);
});
