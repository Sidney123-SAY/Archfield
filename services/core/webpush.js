// Notifications web (iPhone avec Archfield sur l'écran d'accueil, Android dans Chrome, ordinateurs) : protocole
// « Web Push » standard, sans Firebase ni compte Apple, sans dépendance (chiffrement RFC 8291, signature VAPID RFC 8292).
//
// Clé du serveur (VAPID) : VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY si elles sont fournies, sinon créée au premier besoin
// et gardée dans DATA_DIR/web-push.json (droits 600, jamais dans le dépôt). Si elle change, les navigateurs se
// réabonnent seuls à la prochaine ouverture de l'application.
// Le contenu est chiffré pour le navigateur : Apple, Google ou Mozilla, qui le transportent, ne peuvent pas le lire.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const b64u = (b) => Buffer.from(b).toString("base64url");
const unb64u = (s) => Buffer.from(String(s || ""), "base64url");

// Seuls les services de notification des navigateurs sont acceptés : le serveur n'appelle jamais une autre adresse.
const PUSH_HOST = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

function valid(sub) {
  try {
    const u = new URL(String(sub?.endpoint || ""));
    if (u.protocol !== "https:" || u.port || u.username || u.password || !PUSH_HOST.test(u.hostname) || sub.endpoint.length > 1024) return null;
    const p256dh = unb64u(sub.keys?.p256dh), auth = unb64u(sub.keys?.auth);
    if (p256dh.length !== 65 || p256dh[0] !== 4 || auth.length !== 16) return null;
    return { endpoint: u.href, p256dh: b64u(p256dh), auth: b64u(auth) };
  } catch { return null; }
}

function privateKey(pub, priv) {
  const p = unb64u(pub);
  return crypto.createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: b64u(unb64u(priv)), x: b64u(p.subarray(1, 33)), y: b64u(p.subarray(33, 65)) } });
}

let keys = null;
function vapid() {
  if (keys) return keys;
  let k;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    k = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else {
    const file = process.env.VAPID_FILE || path.join(process.env.DATA_DIR || path.join(__dirname, "..", "..", "data"), "web-push.json");
    try { k = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* première fois */ }
    if (!k?.publicKey || !k?.privateKey) {
      const ecdh = crypto.createECDH("prime256v1");
      ecdh.generateKeys();
      k = { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(k), { mode: 0o600 });
      } catch (e) { console.error("notifications web : clé non enregistrée (" + e.message + "), elle changera au prochain démarrage"); }
    }
  }
  keys = { publicKey: k.publicKey, key: privateKey(k.publicKey, k.privateKey) };
  return keys;
}

// Contact demandé par les services de notification (Apple refuse une adresse locale).
function subject() {
  const s = process.env.VAPID_SUBJECT || "";
  if (/^(mailto:|https:\/\/)/.test(s)) return s;
  const base = process.env.BASE_URL || "";
  return /^https:\/\/[^/]+/.test(base) && !/localhost|127\.0\.0\.1/.test(base) ? base.match(/^https:\/\/[^/]+/)[0] : "https://archfield.app";
}

// Jeton VAPID (ES256), un par service de notification, gardé une heure (valable douze).
const jwts = new Map();
function jwt(audience) {
  const c = jwts.get(audience);
  if (c && c.exp > Date.now()) return c.token;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${b64u(JSON.stringify({ aud: audience, exp: now + 12 * 3600, sub: subject() }))}`;
  const sig = crypto.sign("sha256", Buffer.from(unsigned), { key: vapid().key, dsaEncoding: "ieee-p1363" });
  const token = `${unsigned}.${b64u(sig)}`;
  jwts.set(audience, { token, exp: Date.now() + 3600e3 });
  return token;
}

const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

// Chiffrement « aes128gcm » (RFC 8291). `fixed` ne sert qu'au test avec les valeurs de la RFC.
function encrypt(p256dh, authSecret, plaintext, fixed = {}) {
  const uaPublic = unb64u(p256dh), auth = unb64u(authSecret);
  const ecdh = crypto.createECDH("prime256v1");
  if (fixed.privateKey) ecdh.setPrivateKey(unb64u(fixed.privateKey)); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(uaPublic);
  const salt = fixed.salt ? unb64u(fixed.salt) : crypto.randomBytes(16);
  const ikm = hmac(hmac(auth, secret), Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01")).subarray(0, 12);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(plaintext), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header[20] = asPublic.length;
  return Buffer.concat([header, asPublic, body]);
}

// Envoie { title, body, url } aux abonnements ; onDead reçoit les adresses à oublier (navigateur désabonné).
async function deliver(subs, { title, body, url }, onDead = () => {}) {
  const payload = JSON.stringify({ title: String(title).slice(0, 80), body: String(body || "").slice(0, 160), url: String(url || "/v1/") });
  let sent = 0;
  for (const s of subs) {
    try {
      const res = await fetch(s.endpoint, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10e3),
        headers: {
          TTL: "86400",
          Urgency: "high",
          "Content-Type": "application/octet-stream",
          "Content-Encoding": "aes128gcm",
          Authorization: `vapid t=${jwt(new URL(s.endpoint).origin)}, k=${vapid().publicKey}`
        },
        body: encrypt(s.p256dh, s.auth, payload)
      });
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 410) await onDead(s.endpoint);
      else console.error(`notifications web : refus de ${new URL(s.endpoint).hostname} (${res.status})`);
    } catch (e) {
      console.error("notifications web :", e.message);
    }
  }
  return sent;
}

module.exports = { valid, deliver, encrypt, publicKey: () => vapid().publicKey };
