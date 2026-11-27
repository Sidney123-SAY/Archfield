// Chiffrement des données sensibles en base (AES-256-GCM, module crypto de Node, sans dépendance).
//
// Clé : ARCHFIELD_DATA_KEY dans .env = 32 octets en base64. Pour en créer une :
//   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
// Gardez-la hors du dépôt et sauvegardez-la : sans elle, les données chiffrées sont perdues.
//
// Pièges fréquents (« l'algo ne chiffre pas ») :
// - crypto.createCipher (sans « iv ») n'existe plus dans Node 22 : il faut createCipheriv, avec un IV neuf à chaque fois ;
// - oublier cipher.final() ou getAuthTag() : le texte est incomplet, ou indéchiffrable ;
// - une clé qui ne fait pas 32 octets (un mot de passe tapé tel quel) : erreur « Invalid key length » ;
// - chiffrer après l'INSERT, ou relire avec une fonction qui déchiffre déjà : en base, tout semble « en clair ».
// Les mots de passe, eux, ne se chiffrent pas : ils se hachent (bcrypt, déjà en place), et c'est voulu.
//
// Un champ chiffré ne peut plus être cherché avec WHERE email = ? : on cherche alors par son empreinte (index()).
const crypto = require("node:crypto");

const PREFIX = "enc1:";
let cached = null;
function key() {
  if (cached) return cached;
  const raw = process.env.ARCHFIELD_DATA_KEY;
  if (!raw) throw new Error("ARCHFIELD_DATA_KEY manquante dans .env (32 octets en base64)");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error(`ARCHFIELD_DATA_KEY doit faire 32 octets, elle en fait ${k.length}`);
  return (cached = k);
}

// Texte → "enc1:<iv>.<tag>.<données>" (base64url). Un IV neuf à chaque appel : le même texte donne un résultat différent.
function chiffrer(texte) {
  if (texte == null || texte === "") return texte;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(String(texte), "utf8"), c.final()]);
  return PREFIX + [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

// L'inverse ; une valeur non chiffrée (anciennes lignes) est rendue telle quelle. Une valeur modifiée lève une erreur.
function dechiffrer(valeur) {
  if (typeof valeur !== "string" || !valeur.startsWith(PREFIX)) return valeur;
  const [iv, tag, data] = valeur.slice(PREFIX.length).split(".").map((s) => Buffer.from(s, "base64url"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

// Empreinte stable (HMAC) pour retrouver une ligne par un champ chiffré : WHERE email_index = index(email).
const index = (texte) => crypto.createHmac("sha256", key()).update(String(texte).trim().toLowerCase()).digest("hex");

const estChiffre = (v) => typeof v === "string" && v.startsWith(PREFIX);

module.exports = { chiffrer, dechiffrer, index, estChiffre };
