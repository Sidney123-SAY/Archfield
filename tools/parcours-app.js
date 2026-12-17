// Parcours complet de la nouvelle application (apps/app) dans un vrai navigateur, contre le vrai serveur :
// le client s'inscrit, crée son chantier, invite son chef ; le chef ouvre le lien, crée son compte, accepte ;
// le client le retire ; le chef voit qu'il a été retiré. Puis déconnexion et reconnexion.
//   npm run app:build && npm run app:parcours        (CAPTURES=dossier pour garder les captures d'écran)
const { chromium, devices } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 6000 + Math.floor(Math.random() * 1000);
const B = `http://localhost:${PORT}`;
const OUT = process.env.CAPTURES ? path.resolve(process.env.CAPTURES) + "/" : null;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(path.join(__dirname, "..", "apps", "app", "dist", "index.html"))) { console.error("Construisez d'abord l'application : npm run app:build"); process.exit(1); }
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "archfield-parcours-app-"));
const server = spawn(process.execPath, ["--no-warnings", path.join(__dirname, "..", "services", "api", "server.js")], {
  env: { ...process.env, DATA_DIR: DATA, PORT: String(PORT), BASE_URL: B, REPORTS: "off", NODE_ENV: "development", DATABASE_URL: "" }, stdio: "ignore"
});
const stop = () => { server.kill(); fs.rmSync(DATA, { recursive: true, force: true }); };
const waitServer = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(B + "/healthz")).ok) return; } catch {} await new Promise((r) => setTimeout(r, 200)); } throw new Error("Le serveur ne démarre pas"); };
(async () => {
  await waitServer();
  const browser = await chromium.launch();
  const errors = [];
  const mk = async () => {
    const ctx = await browser.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 1, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push("pageerror " + e.message));
    return page;
  };
  const shot = (p, n) => (OUT ? p.waitForTimeout(500).then(() => p.screenshot({ path: OUT + n + ".png" })) : Promise.resolve());
  const visible = (p) => p.locator(".ion-page:not(.ion-page-hidden)").last();
  const fill = async (p, label, v) => visible(p).locator("label.af-field").filter({ has: p.locator("span", { hasText: new RegExp("^" + label) }) }).first().locator("input").first().fill(v);
  const click = (p, text) => visible(p).getByRole("button", { name: text }).first().click();

  // 1. Le client
  const a = await mk();
  await a.goto(B + "/v1/");
  await a.waitForSelector("text=Je fais construire"); await shot(a, "01-bienvenue");
  await click(a, "Je fais construire");
  await a.waitForSelector("text=Créer votre compte");
  await fill(a, "Prénom", "Awa"); await fill(a, "Nom", "Kossi"); await fill(a, "E-mail", "awa@exemple.fr");
  await fill(a, "Téléphone", "6 12 34 56 78");
  await fill(a, "Mot de passe", "Chantier2026!"); await fill(a, "Confirmer", "Chantier2026!");
  await visible(a).locator(".af-check").click();
  await shot(a, "02-inscription");
  await click(a, "Créer mon compte");
  await a.waitForSelector("text=Le code reçu par SMS"); await shot(a, "03-code");
  const code = await visible(a).locator(".af-small b").textContent();
  await visible(a).locator(".af-code input").fill(code);
  await a.waitForSelector("text=Votre chantier"); 
  await fill(a, "Nom du chantier", "Villa Awa"); await fill(a, "Ville", "Cotonou"); await fill(a, "Budget", "45000000");
  await shot(a, "04-chantier");
  await click(a, "Continuer");
  await a.waitForSelector("text=Qui suit le chantier sur place");
  await fill(a, "Son prénom", "Koffi"); await fill(a, "Son téléphone", "97 00 00 02");
  await shot(a, "05-inviter");
  const respP = a.waitForResponse((r) => r.url().includes("/invitations") && r.request().method() === "POST");
  await click(a, "Copier le lien");
  const inv = await (await respP).json();
  await a.waitForSelector("text=Invitation envoyée à Koffi"); await shot(a, "06-envoyee");
  await click(a, "Aller à mon chantier");
  await a.waitForSelector(".af-poster >> text=Villa Awa"); await shot(a, "07-chantier-client");

  // 2. Le chef ouvre le lien
  const k = await mk();
  await k.goto(inv.link);
  await k.waitForSelector("text=Awa Kossi vous invite"); await shot(k, "08-invitation");
  await click(k, "Accepter et créer mon compte");
  await k.waitForSelector("text=Créer votre compte");
  await fill(k, "Prénom", "Koffi"); await fill(k, "Nom", "Dossou"); await fill(k, "E-mail", "koffi@exemple.fr");
  await visible(k).locator("select").first().selectOption("BJ");
  await fill(k, "Téléphone", "97 00 00 02");
  await fill(k, "Mot de passe", "Fondations2026"); await fill(k, "Confirmer", "Fondations2026");
  await visible(k).locator(".af-check").click();
  await click(k, "Créer mon compte");
  await k.waitForSelector("text=Le code reçu par SMS");
  await click(k, "Plus tard");
  await k.waitForSelector("text=Accepter l'invitation"); 
  await click(k, "Accepter l'invitation");
  await k.waitForSelector(".af-poster >> text=Villa Awa"); await shot(k, "09-chantier-chef");
  await k.goto(B + "/v1/accueil"); await k.waitForSelector("text=Bonjour Koffi"); await shot(k, "10-accueil-chef");

  // 3. Le client retire le chef
  await a.reload(); await a.waitForSelector("text=Koffi Dossou");
  await visible(a).getByRole("button", { name: "Gérer" }).click();
  await a.waitForSelector("text=Retirer l'accès"); await shot(a, "11-acces");
  await click(a, "Retirer l'accès");
  await a.waitForSelector("text=Retirer Koffi du suivi"); await shot(a, "12-confirmer");
  await a.getByRole("button", { name: "Retirer Koffi" }).click();
  await a.waitForSelector("text=n'a plus accès"); await shot(a, "13-retire");

  await k.goto(B + "/v1/accueil"); await k.waitForSelector("text=Bonjour Koffi");
  await k.goto(B + "/v1/chantiers"); await k.waitForSelector("text=Retiré"); await shot(k, "14-chantiers-chef");
  await visible(k).locator(".af-li").first().click();
  await k.waitForSelector("text=vous a retiré"); await shot(k, "15-chef-retire");

  // 4. Compte, connexion
  await a.goto(B + "/v1/compte"); await a.waitForSelector("text=Supprimer mon compte"); await shot(a, "16-compte");
  await click(a, "Se déconnecter"); await a.waitForSelector("text=Je fais construire");
  await click(a, "Se connecter"); await a.waitForSelector("text=Bon retour");
  await fill(a, "E-mail ou téléphone", "+33612345678"); await fill(a, "Mot de passe", "Chantier2026!");
  await shot(a, "17-connexion");
  await click(a, "Se connecter"); await a.waitForSelector("text=Bonjour Awa"); await shot(a, "18-accueil-client");
  const real = errors.filter((e) => !/status of 401/.test(e)); // 401 : « pas encore connecté », attendu
  if (real.length) throw new Error("Erreurs dans la page : " + real.join(" | "));
  console.log("Parcours de l'application : OK");
  await browser.close();
})().then(stop, (e) => { console.error("ÉCHEC :", e.message.split("\n").slice(0, 6).join("\n")); stop(); process.exit(1); });
