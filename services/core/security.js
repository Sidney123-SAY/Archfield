// Outils de sécurité partagés : jetons, mots de passe, codes, limites de débit, numéros de téléphone.
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("base64url");
const newCode = () => String(crypto.randomInt(0, 1e6)).padStart(6, "0");
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Mot de passe : 10 caractères au moins, avec au moins une lettre et un chiffre.
function passwordProblem(pw) {
  pw = String(pw || "");
  if (pw.length < 10) return "Le mot de passe doit faire au moins 10 caractères.";
  if (pw.length > 200) return "Le mot de passe est trop long.";
  if (!/[A-Za-zÀ-ÿ]/.test(pw) || !/\d/.test(pw)) return "Le mot de passe doit contenir au moins une lettre et un chiffre.";
  return null;
}
const COST = process.env.NODE_ENV === "test" ? 4 : 12;
const hashPassword = (pw) => bcrypt.hash(String(pw), COST);
const checkPassword = (pw, hash) => (hash ? bcrypt.compare(String(pw || ""), hash) : Promise.resolve(false));
// Comparaison factice quand le compte n'existe pas : même durée, on ne révèle pas qui est inscrit.
const DUMMY = bcrypt.hashSync("archfield-pas-de-compte-1", COST);

// Téléphone au format international : +22997000000. Accepte espaces, points, tirets, et 00 au début.
function normalizePhone(input) {
  let p = String(input || "").replace(/[\s.\-()]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;
}
function normalizeEmail(input) {
  const e = String(input || "").trim().toLowerCase();
  return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/.test(e) ? e : null;
}

// Limite de débit en mémoire (une seule instance du serveur en V1).
const buckets = new Map();
const FACTOR = Number(process.env.LIMIT_FACTOR) || 1;
function limit(name, max, windowMs, key = (req) => req.ip) {
  return (req, res, next) => {
    const k = name + "|" + key(req), now = Date.now();
    let b = buckets.get(k);
    if (!b || b.reset < now) { b = { n: 0, reset: now + windowMs }; buckets.set(k, b); }
    if (++b.n > max * FACTOR) {
      res.setHeader("Retry-After", Math.ceil((b.reset - now) / 1000));
      return res.status(429).json({ error: "Trop de demandes. Patientez quelques minutes puis réessayez." });
    }
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k); }, 10 * 60e3).unref();

module.exports = { sha, newToken, newCode, sameHash, passwordProblem, hashPassword, checkPassword, DUMMY, normalizePhone, normalizeEmail, limit };
