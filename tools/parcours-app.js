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
    const ctx = await browser.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 1, permissions: ["clipboard-read", "clipboard-write", "geolocation"], geolocation: { latitude: 6.37, longitude: 2.39 } });
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push("pageerror " + e.message));
    return page;
  };
  const shot = (p, n) => (OUT ? p.waitForTimeout(500).then(() => p.screenshot({ path: OUT + n + ".png" })) : Promise.resolve());
  const visible = (p) => p.locator(".ion-page:not(.ion-page-hidden)").last();
  const fill = async (p, label, v) => visible(p).locator("label.af-field").filter({ has: p.locator("span", { hasText: new RegExp("^" + label) }) }).first().locator("input").first().fill(v);
  const click = (p, text) => visible(p).getByRole("button", { name: text }).first().click();
  // Le tutoriel du premier passage : on le regarde, puis on le passe.
  async function tuto(p, name, first) {
    await p.waitForSelector(`.af-tuto-main >> text=${first}`); await shot(p, name + "-1");
    await p.locator(".af-tuto-actions").getByRole("button", { name: "Suivant" }).click();
    await p.waitForTimeout(400); await shot(p, name + "-2");
    await p.locator(".af-tuto-skip").click();
    await p.waitForSelector(".af-tuto-main", { state: "detached" });
  }

  // 1. Le client
  const a = await mk();
  global.__pages = [a];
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
  await a.waitForSelector("text=Le code reçu par e-mail"); await shot(a, "03-code");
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
  await tuto(a, "07a-tuto-client", "Bienvenue sur Archfield");
  await a.waitForSelector(".af-poster >> text=Villa Awa"); await shot(a, "07-chantier-client");

  // 2. Le chef ouvre le lien
  const k = await mk();
  global.__pages.push(k);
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
  await k.waitForSelector("text=Le code reçu par e-mail");
  await click(k, "Plus tard");
  await k.waitForSelector("text=Accepter l'invitation"); 
  await click(k, "Accepter l'invitation");
  await tuto(k, "09a-tuto-chef", "Votre client suit le chantier");
  await k.waitForSelector(".af-poster >> text=Villa Awa"); await shot(k, "09-chantier-chef");
  await k.goto(B + "/v1/accueil"); await k.waitForSelector("text=Bonjour Koffi"); await shot(k, "10-accueil-chef");

  // 2 bis. Le chef : étapes, rapport du jour avec photos, devis
  const id = new URL(k.url()).pathname.split("/").filter(Boolean)[2] || (await k.evaluate(() => fetch("/api/v2/projects").then((r) => r.json()))).projects[0].id;
  await k.goto(B + `/v1/chantier/${id}/etapes`); await k.waitForSelector("text=Partir des étapes habituelles");
  await click(k, "Partir des étapes habituelles"); await k.waitForSelector("input[value='Fondations']"); await shot(k, "10a-etapes");
  await k.goto(B + `/v1/chantier/${id}/nouveau-rapport`); await k.waitForSelector("text=Le rapport du jour");
  const photoPath = path.join(DATA, "photo.jpg");
  await k.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 1200; c.height = 900; const g = c.getContext("2d");
    const grd = g.createLinearGradient(0, 0, 0, 900); grd.addColorStop(0, "#7aa7d6"); grd.addColorStop(1, "#b98b5e"); g.fillStyle = grd; g.fillRect(0, 0, 1200, 900);
    g.fillStyle = "#8d8d8d"; g.fillRect(150, 420, 900, 380); g.fillStyle = "#5c5c5c"; for (let i = 0; i < 9; i++) g.fillRect(170 + i * 100, 440, 70, 340);
    window.__photo = c.toDataURL("image/jpeg", 0.85);
  });
  fs.writeFileSync(photoPath, Buffer.from((await k.evaluate(() => window.__photo)).split(",")[1], "base64"));
  await visible(k).locator("input[type=file]").setInputFiles([photoPath, photoPath]);
  await k.waitForSelector("text=prises sur le chantier");
  for (let i = 0; i < 3; i++) await visible(k).getByRole("button", { name: "Plus (Avancement global)" }).click();
  await visible(k).locator("textarea").fill("Fouilles terminées, béton de propreté demain.");
  await shot(k, "10b-rapport");
  await click(k, "Envoyer le rapport");
  await k.waitForSelector("text=Fouilles terminées"); await shot(k, "10c-journal");
  await k.goto(B + `/v1/chantier/${id}/nouveau-document?type=devis`); await k.waitForSelector("text=Nouveau devis");
  await fill(k, "Quoi", "Ciment, 48 sacs"); await fill(k, "Montant", "312000"); await fill(k, "Fournisseur", "Quincaillerie Dossou");
  await visible(k).locator("input[type=file]").setInputFiles(photoPath);
  await click(k, "Envoyer le devis"); await k.waitForSelector("text=En attente"); await shot(k, "10d-devis");

  // 2 ter. Le client : accueil avec la photo, conteste le devis ; le chef en renvoie un ; le client approuve. Échanges.
  await a.goto(B + `/v1/chantier/${id}`); await a.waitForSelector("text=À valider (1)"); await shot(a, "10e-accueil-client");
  await visible(a).locator(".af-li", { hasText: "Ciment" }).click();
  await a.waitForSelector("text=Approuver le devis"); await shot(a, "10f-devis-client");
  await click(a, "Contester"); await a.waitForSelector("text=Qu'est-ce qui ne va pas");
  await a.locator("ion-modal textarea").fill("Trop cher : 6 000 F le sac ailleurs.");
  await a.locator("ion-modal").getByRole("button", { name: "Contester" }).click();
  await a.waitForSelector("text=« Trop cher");
  await k.goto(B + `/v1/chantier/${id}`); await k.waitForSelector("text=À reprendre"); await shot(k, "10g-chef-a-reprendre");
  await visible(k).locator(".af-li", { hasText: "Ciment" }).click();
  await click(k, "Envoyer un nouveau devis"); await visible(k).locator(".af-note", { hasText: "Contesté" }).waitFor();
  await fill(k, "Montant", "288000"); await click(k, "Envoyer le devis"); await visible(k).getByText("Remplace le devis contesté").waitFor();
  await a.goto(B + `/v1/chantier/${id}/couts`); await a.waitForSelector("text=288 000 F");
  await visible(a).locator(".af-li", { hasText: "En attente" }).click();
  await click(a, "Approuver le devis"); await a.waitForSelector(".af-tag >> text=Approuvé");
  await a.goto(B + `/v1/chantier/${id}/couts`); await a.waitForSelector("text=Reste sur le budget"); await shot(a, "10h-couts");
  await a.goto(B + `/v1/chantier/${id}/echanges`); await visible(a).locator(".af-conv", { hasText: "Koffi" }).click(); await a.waitForSelector("text=Aucun message");
  await visible(a).getByRole("button", { name: "Demander une vidéo du chantier" }).click();
  await a.locator(".af-composer textarea").fill("Merci pour les photos !"); await a.locator(".af-composer").getByRole("button", { name: "Envoyer" }).click();
  await a.waitForSelector(".af-bubble >> text=Merci pour les photos");
  await k.goto(B + `/v1/chantier/${id}/echanges`); await visible(k).locator(".af-conv").filter({ hasNotText: "Tout le chantier" }).first().click(); await k.waitForSelector(".af-bubble >> text=Demande de vidéo");
  await k.locator(".af-composer textarea").fill("Je vous envoie la vidéo ce soir."); await k.locator(".af-composer").getByRole("button", { name: "Envoyer" }).click();
  await a.waitForSelector(".af-bubble >> text=vidéo ce soir", { timeout: 15000 }); await shot(a, "10i-echanges");
  await a.goto(B + `/v1/chantier/${id}`); await a.waitForSelector(".af-big"); await shot(a, "10j-accueil-client-photo");

  // 2 ter. Le chef complète son profil ; le client le voit en touchant son nom.
  const chefId = (await k.evaluate(() => fetch("/api/v2/me").then((r) => r.json()))).user.id;
  await k.goto(B + "/v1/compte"); await k.waitForSelector("text=Mon profil de chef de chantier");
  await k.goto(B + "/v1/compte/profil-chef"); await k.waitForSelector("text=Mon profil de chef");
  await fill(k, "Années d'expérience", "12"); await fill(k, "Zone où vous travaillez", "Cotonou et environs");
  await click(k, "Maisons"); await click(k, "Gros œuvre");
  await visible(k).locator("textarea").fill("Maisons R+1 depuis 2012, équipe de 8 maçons.");
  await shot(k, "10k-profil-chef-modifier");
  await click(k, "Enregistrer");
  await k.goto(B + `/v1/profil/${chefId}`); await k.waitForSelector("text=Cotonou et environs"); await shot(k, "10l-profil-chef");
  await a.goto(B + `/v1/chantier/${id}`); await visible(a).locator(".af-li", { hasText: "Koffi Dossou" }).click();
  await a.waitForSelector("text=photos prises sur place"); await a.waitForSelector("text=12 ans"); await shot(a, "10m-profil-vu-par-client");

  // 3. Le client retire le chef
  await a.goto(B + `/v1/chantier/${id}`); await a.waitForSelector("text=Koffi Dossou");
  await visible(a).getByRole("button", { name: "Gérer" }).click();
  await a.waitForSelector("text=Retirer l'accès"); await shot(a, "11-acces");
  await click(a, "Retirer l'accès");
  await a.waitForSelector("text=Retirer Koffi du suivi"); await shot(a, "12-confirmer");
  await a.getByRole("button", { name: "Retirer Koffi" }).click();
  await a.waitForSelector("text=n'a plus accès"); await shot(a, "13-retire");
  await a.waitForSelector("text=Comment s'est passé le chantier avec Koffi"); await shot(a, "13a-avis");
  await a.getByRole("radio", { name: "5 étoiles" }).click();
  await a.locator("ion-modal textarea").fill("Très sérieux, un rapport chaque jour.");
  await a.getByRole("button", { name: "Publier mon avis" }).click();
  await a.waitForSelector("text=Modifier mon avis"); await shot(a, "13b-avis-donne");

  await k.goto(B + "/v1/accueil"); await k.waitForSelector("text=Bonjour Koffi");
  await k.goto(B + "/v1/chantiers"); await k.waitForSelector("text=Retiré"); await shot(k, "14-chantiers-chef");
  await visible(k).locator(".af-li").first().click();
  await k.waitForSelector("text=vous a retiré"); await k.waitForSelector("text=Vos derniers rapports"); await shot(k, "15-chef-retire");
  await k.goto(B + `/v1/profil/${chefId}`); await k.waitForSelector("text=Très sérieux, un rapport chaque jour"); await shot(k, "15b-profil-avec-avis");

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
})().then(stop, async (e) => {
  if (OUT) for (const [i, p] of (global.__pages || []).entries()) await p.screenshot({ path: OUT + `echec-${i}.png` }).catch(() => {});
  console.error("ÉCHEC :", e.message.split("\n").slice(0, 6).join("\n")); stop(); process.exit(1); });
