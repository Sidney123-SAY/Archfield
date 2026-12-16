// Le chiffrement des données sensibles chiffre vraiment, se déchiffre, et refuse une valeur modifiée.
const test = require("node:test");
const assert = require("node:assert/strict");
process.env.ARCHFIELD_DATA_KEY = require("node:crypto").randomBytes(32).toString("base64");
const { chiffrer, dechiffrer, index, estChiffre } = require("../services/api/chiffre");

test("chiffrement : la valeur stockée ne contient plus le texte, et se relit", () => {
  const tel = "+229 97 12 34 56";
  const a = chiffrer(tel), b = chiffrer(tel);
  assert.ok(estChiffre(a));
  assert.ok(!a.includes("97 12"), "le texte n'apparaît plus");
  assert.notEqual(a, b, "un IV neuf à chaque fois");
  assert.equal(dechiffrer(a), tel);
  assert.equal(dechiffrer("ancienne valeur en clair"), "ancienne valeur en clair");
  assert.equal(index(" Moussa@Example.com"), index("moussa@example.com"));
  const abime = a.slice(0, -3) + (a.endsWith("A") ? "B" : "A") + a.slice(-2);
  assert.throws(() => dechiffrer(abime));
});
