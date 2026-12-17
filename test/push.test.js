// Notifications push : enregistrement des téléphones, et aucun envoi tant que Firebase n'est pas configuré.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "archfield-push-"));
delete process.env.FCM_SERVICE_ACCOUNT_FILE;
delete process.env.FCM_SERVICE_ACCOUNT_JSON;
const push = require("../services/api/push");

const TOKEN = "fcm_" + "x".repeat(140);

test("un téléphone s'enregistre, change de compte, puis se retire", async () => {
  assert.equal(push.register(push.ownerOfArtisan(1), TOKEN), true);
  assert.deepEqual(push.devicesOf("a:1"), [TOKEN]);
  push.register(push.ownerOfSiteClient(7), TOKEN); // même téléphone, autre personne connectée
  assert.deepEqual(push.devicesOf("a:1"), []);
  assert.deepEqual(push.devicesOf("s:7"), [TOKEN]);
  push.unregister(TOKEN);
  assert.deepEqual(push.devicesOf("s:7"), []);
});

test("jeton invalide refusé ; sans Firebase, rien n'est envoyé", async () => {
  assert.equal(push.register("a:1", "court"), false);
  assert.equal(push.register("a:1", "<script>" + "x".repeat(40)), false);
  push.register("a:2", TOKEN);
  assert.equal(push.pushEnabled(), false);
  assert.equal(await push.sendTo("a:2", { title: "Villa Awa", body: "Nouveau rapport", url: "/c/x" }), 0);
});
