// La vérification de la configuration de production : refuse les réglages dangereux, sans jamais afficher les clés.
const test = require("node:test");
const assert = require("node:assert");
const { problems } = require("../services/core/config");

const ok = { NODE_ENV: "production", DATABASE_URL: "postgres://u:p@db:5432/archfield", FILE_SECRET: "a".repeat(64), BASE_URL: "https://archfield.example", TRUST_PROXY: "1", SMTP_URL: "smtp://x", TWILIO_ACCOUNT_SID: "x", TWILIO_AUTH_TOKEN: "x", TWILIO_FROM: "+1", FCM_SERVICE_ACCOUNT_FILE: "/data/f.json" };

test("configuration de production complète : aucun problème", () => {
  assert.deepStrictEqual(problems(ok), { errors: [], warnings: [] });
});

test("hors production : rien n'est exigé", () => {
  assert.deepStrictEqual(problems({ NODE_ENV: "development" }), { errors: [], warnings: [] });
});

test("production sans base, clé ou https : démarrage refusé", () => {
  const { errors } = problems({ ...ok, DATABASE_URL: "", FILE_SECRET: "court", BASE_URL: "http://site", SHOW_TEST_CODES: "on" });
  assert.strictEqual(errors.length, 4);
  assert.ok(!errors.join(" ").includes("court"), "la valeur d'une clé n'apparaît jamais");
});

test("services optionnels absents : simple avertissement", () => {
  const { errors, warnings } = problems({ ...ok, SMTP_URL: "", FCM_SERVICE_ACCOUNT_FILE: "" });
  assert.strictEqual(errors.length, 0);
  assert.strictEqual(warnings.length, 2);
});
