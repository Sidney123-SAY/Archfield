// Écrit capacitor.config.json selon l'usage, puis synchronise le projet Android (et iPhone s'il existe).
//   node configurer.js local                      émulateur Android : le site qui tourne sur ce PC (npm start)
//   node configurer.js local 192.168.1.42         vrai téléphone sur le même Wi-Fi que ce PC
//   node configurer.js https://archfield.example  publication : l'adresse du site en ligne (HTTPS)
const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");

const [mode, ip] = process.argv.slice(2);
const file = path.join(__dirname, "capacitor.config.json");
const config = JSON.parse(fs.readFileSync(file, "utf8"));

let url, cleartext;
if (mode === "local") {
  // 10.0.2.2 = l'adresse de ce PC vue depuis l'émulateur Android ; un vrai téléphone a besoin de l'adresse Wi-Fi du PC.
  url = `http://${ip || "10.0.2.2"}:${process.env.PORT || 3000}`;
  cleartext = true;
} else if (/^https:\/\/[^/\s]+/.test(mode || "")) {
  url = mode.replace(/\/$/, "");
  cleartext = false;
} else {
  console.error("Usage : node configurer.js local [adresse-wifi-du-pc]   ou   node configurer.js https://votre-domaine");
  process.exit(1);
}

// L'application mobile ouvre directement la nouvelle application (apps/app, servie sous /v1/).
url += "/v1/";
config.server = { ...config.server, url, cleartext };
fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
console.log(`capacitor.config.json : ${url}${cleartext ? " (test local, sans HTTPS)" : ""}`);
execSync("npx cap sync", { cwd: __dirname, stdio: "inherit" });
if (mode === "local") console.log("\nLancez le site (npm start), puis ▶ dans Android Studio.");
else console.log("\nPrêt pour la publication : Android Studio › Build › Generate Signed App Bundle.");
