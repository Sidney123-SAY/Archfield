// Notifications web : chiffrement conforme à la RFC 8291, signature VAPID valide, seuls les services des navigateurs
// acceptés, abonnement lié au compte, oublié à la déconnexion, et envoi déchiffrable par le navigateur seul.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");

process.env.NODE_ENV = "test";
process.env.CORE_DB_DIR = "memory";
process.env.CORE_FILES_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "archfield-files-"));
process.env.VAPID_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "archfield-vapid-")), "web-push.json");
process.env.LIMIT_FACTOR = "100";
delete process.env.FCM_SERVICE_ACCOUNT_FILE;
delete process.env.FCM_SERVICE_ACCOUNT_JSON;
const db = require("../services/core/db");
const router = require("../services/core/router");
const webpush = require("../services/core/webpush");

const b64u = (b) => Buffer.from(b).toString("base64url");
const unb64u = (s) => Buffer.from(s, "base64url");

// Les envois vers le service de notification sont interceptés : rien ne sort de la machine.
const pushed = [];
const realFetch = globalThis.fetch;
let pushStatus = 201;
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith("https://fcm.googleapis.com/")) { pushed.push({ url: String(url), opts }); return new Response(null, { status: pushStatus }); }
  return realFetch(url, opts);
};

let base;
const app = express();
app.use("/api/v2", router);
const server = app.listen(0);
test.before(async () => { await db.ready(); base = `http://127.0.0.1:${server.address().port}`; });
test.after(async () => { server.close(); await db.close(); });

async function call(method, p, { token, body } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers["Content-Type"] = "application/json";
  const r = await realFetch(base + "/api/v2" + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
}
let n = 0;
const signup = async (first) => (await call("POST", "/auth/register", { token: "-", body: { first_name: first, last_name: "T", email: `${first.toLowerCase()}${++n}@ex.fr`, password: "Chantier2026" } })).body;

// Un « navigateur » : sa paire de clés et son secret, pour déchiffrer ce que le serveur lui envoie.
function browser(id) {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, sub: { endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } } };
}
const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
function decrypt(b, body) {
  const salt = body.subarray(0, 16), idlen = body[20], asPublic = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const uaPublic = b.ecdh.getPublicKey();
  const ikm = hmac(hmac(b.auth, b.ecdh.computeSecret(asPublic)), Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const d = crypto.createDecipheriv("aes-128-gcm", hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01")).subarray(0, 16), hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01")).subarray(0, 12));
  d.setAuthTag(ct.subarray(-16));
  const plain = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2);
  return JSON.parse(plain.subarray(0, -1).toString());
}

test("chiffrement identique à l'exemple de la RFC 8291", () => {
  const out = webpush.encrypt("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg",
    "When I grow up, I want to be a watermelon", { privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", salt: "DGv6ra1nlYgDCS1FRnbzlw" });
  assert.equal(b64u(out), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

test("seuls les services de notification des navigateurs sont acceptés", () => {
  const keys = browser("x").sub.keys;
  for (const e of ["https://fcm.googleapis.com/fcm/send/a", "https://web.push.apple.com/QOx", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://wns2-par02p.notify.windows.com/w/?token=a"]) {
    assert.ok(webpush.valid({ endpoint: e, keys }), e);
  }
  for (const e of ["http://fcm.googleapis.com/a", "https://exemple.fr/a", "https://fcm.googleapis.com:8443/a", "https://push.apple.com.exemple.fr/a", "https://127.0.0.1/a", "https://user@fcm.googleapis.com/a"]) {
    assert.equal(webpush.valid({ endpoint: e, keys }), null, e);
  }
  assert.equal(webpush.valid({ endpoint: "https://fcm.googleapis.com/a", keys: { p256dh: "abc", auth: keys.auth } }), null);
});

test("abonnement : compte obligatoire, envoi chiffré et signé, oublié à la déconnexion", async () => {
  const awa = await signup("Awa");
  const b = browser("awa-1");
  const { body: { key } } = await call("GET", "/push/web/key");
  assert.equal(unb64u(key).length, 65);
  assert.equal(JSON.parse(fs.readFileSync(process.env.VAPID_FILE, "utf8")).publicKey, key, "la clé est gardée pour les prochains démarrages");
  assert.equal(fs.statSync(process.env.VAPID_FILE).mode & 0o077, 0, "fichier de clé lisible par le serveur seul");

  assert.equal((await call("POST", "/push/web", { body: { subscription: b.sub } })).status, 401);
  assert.equal((await call("POST", "/push/web", { token: awa.token, body: { subscription: { ...b.sub, endpoint: "https://exemple.fr/x" } } })).status, 400);
  // Sans abonnement : le test explique quoi faire.
  assert.equal((await call("POST", "/devices/test", { token: awa.token })).status, 409);
  assert.equal((await call("POST", "/push/web", { token: awa.token, body: { subscription: b.sub } })).status, 200);

  // Pas besoin de Firebase pour les navigateurs.
  const r = await call("POST", "/devices/test", { token: awa.token });
  assert.equal(r.status, 200);
  assert.equal(pushed.length, 1);
  const { url, opts } = pushed[0];
  assert.equal(url, b.sub.endpoint);
  assert.equal(opts.headers["Content-Encoding"], "aes128gcm");
  assert.deepEqual(decrypt(b, Buffer.from(opts.body)), { title: "Archfield", body: "Les notifications fonctionnent sur cet appareil.", url: "/v1/compte" });

  // Signature VAPID vérifiable avec la clé publique, pour ce service-là.
  const [, t, k] = opts.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, key);
  const [h, p, sig] = t.split(".");
  const pub = unb64u(key);
  const jwk = crypto.createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) } });
  assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${p}`), { key: jwk, dsaEncoding: "ieee-p1363" }, unb64u(sig)));
  const claims = JSON.parse(unb64u(p));
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.match(claims.sub, /^(mailto:|https:\/\/)/);

  // Navigateur désabonné (410) : l'abonnement est oublié.
  pushStatus = 410;
  await call("POST", "/devices/test", { token: awa.token });
  assert.equal(await db.one("SELECT 1 FROM web_push WHERE endpoint = $1", [b.sub.endpoint]), null);
  pushStatus = 201;

  // Déconnexion : l'abonnement de ce navigateur est oublié.
  await call("POST", "/push/web", { token: awa.token, body: { subscription: b.sub } });
  await call("POST", "/auth/logout", { token: awa.token, body: { web_endpoint: b.sub.endpoint } });
  assert.equal(await db.one("SELECT 1 FROM web_push WHERE endpoint = $1", [b.sub.endpoint]), null);
});

test("confirmation : on peut recevoir le code par e-mail au lieu du SMS ; lien d'invitation à l'adresse utilisée", async () => {
  const r = await call("POST", "/auth/register", { token: "-", body: { first_name: "Léa", last_name: "T", email: `lea${++n}@ex.fr`, phone: "+22997000011", password: "Chantier2026" } });
  const t = r.body.token;
  assert.equal(r.body.verify.via, "sms");
  const r2 = await call("POST", "/auth/register", { token: "-", body: { first_name: "Léo", last_name: "T", email: `leo${++n}@ex.fr`, phone: "+22997000012", password: "Chantier2026", verify_via: "email" } });
  assert.equal(r2.body.verify.via, "email", "choix fait à l'inscription");
  assert.equal(r2.body.verify.to, r2.body.user.email);
  const e = await call("POST", "/auth/verify/send", { token: t, body: { via: "email" } });
  assert.equal(e.status, 200);
  assert.equal(e.body.via, "email");
  assert.equal(e.body.to, r.body.user.email);
  // Le code de l'e-mail confirme l'e-mail.
  const v = await call("POST", "/auth/verify", { token: t, body: { via: "email", code: e.body.test_code } });
  assert.equal(v.status, 200);
  assert.equal(v.body.user.email_verified, true);
  assert.equal(v.body.user.phone_verified, false);

  const p = (await call("POST", "/projects", { token: t, body: { name: "Villa Léa", budget: 1000 } })).body.project;
  const inv = await realFetch(`${base}/api/v2/projects/${p.id}/invitations`, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json", "X-Forwarded-Host": "abc.run.pinggy-free.link" }, body: JSON.stringify({ first_name: "Koffi" }) });
  assert.match((await inv.json()).link, /^https:\/\/abc\.run\.pinggy-free\.link\/i\//);
});
