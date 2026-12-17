// Toutes les icônes et écrans de démarrage d'Archfield, générés à partir du signe (une seule source : MARK ci-dessous).
// Usage : node tools/icons.js   (nécessite Playwright)
//
// Le signe : une arche brisée (deux arcs de rayon 48, centres sur les pieds opposés) et une brique ambrée posée au
// milieu, qui ne touche pas les pieds. Grille de 100 unités. Couleurs : noir chantier, ambre, chaux.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const NOIR = "#0B0B0C", AMBRE = "#F2B544", CHAUX = "#F4F1EA";
const ARCH = "M26 86V56A48 48 0 0 1 50 14.4 48 48 0 0 1 74 56V86";
// Le signe centré sur (50, 50), à l'échelle voulue (1 = toute la grille).
const MARK = (scale = 1, ink = CHAUX, brick = AMBRE) => `<g transform="translate(50 50) scale(${scale}) translate(-50 -50)">
  <path d="${ARCH}" fill="none" stroke="${ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="36" y="56" width="28" height="10" rx="2" fill="${brick}"/></g>`;
const svg = (inner, bg, w = 100, h = 100) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ""}${inner}</svg>`;

// Tailles : icône pleine (iPhone, web) 0.72 ; zone sûre des icônes rondes et adaptatives d'Android 0.62.
const FULL = svg(MARK(0.72), NOIR);
const SAFE = svg(MARK(0.62), NOIR);
const FOREGROUND = svg(MARK(0.62));
const splash = (w, h) => { const s = Math.min(w, h) * 0.24; return svg(`<g transform="translate(${(w - s) / 2} ${(h - s) / 2}) scale(${s / 100})">${MARK(1)}</g>`, NOIR, w, h); };

const RES = path.join(ROOT, "apps/mobile/android/app/src/main/res");
const DENS = { ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const jobs = [
  ["apps/web/icons/icon-192.png", FULL, 192], ["apps/web/icons/icon-512.png", FULL, 512],
  ["apps/web/icons/maskable-512.png", SAFE, 512], ["apps/web/icons/apple-touch-icon.png", FULL, 180],
  ["apps/app/public/apple-touch-icon.png", FULL, 180], ["apps/app/public/icon-512.png", FULL, 512],
  ["apps/mobile/assets/icon-only.png", FULL, 1024], ["apps/mobile/assets/icon-foreground.png", FOREGROUND, 1024, 1024, true],
  ["apps/mobile/assets/icon-background.png", svg("", NOIR), 1024],
  ["apps/mobile/assets/splash.png", splash(2732, 2732), 2732], ["apps/mobile/assets/splash-dark.png", splash(2732, 2732), 2732]
];
for (const [d, px] of Object.entries(DENS)) {
  const dir = `apps/mobile/android/app/src/main/res/mipmap-${d}/`;
  jobs.push([dir + "ic_launcher.png", FULL, px], [dir + "ic_launcher_round.png", SAFE, px, px, false, true],
    [dir + "ic_launcher_foreground.png", FOREGROUND, px, px, true], [dir + "ic_launcher_background.png", svg("", NOIR), px]);
}
// Écrans de démarrage d'Android : on garde les tailles déjà présentes dans le projet.
for (const dir of fs.readdirSync(RES).filter((d) => d.startsWith("drawable"))) {
  const f = path.join(RES, dir, "splash.png");
  if (!fs.existsSync(f)) continue;
  const b = fs.readFileSync(f), w = b.readUInt32BE(16), h = b.readUInt32BE(20); // largeur et hauteur de l'en-tête PNG
  jobs.push([path.relative(ROOT, f), splash(w, h), w, h]);
}

// Fichiers vectoriels : favicons et logo.
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="${NOIR}"/>${MARK(0.8)}</svg>\n`;
const vectors = {
  "apps/web/favicon.svg": FAVICON,
  "apps/app/public/favicon.svg": FAVICON,
  "apps/app/public/img/logo.svg": svg(MARK(1)) + "\n",
  "apps/app/public/img/logo-sombre.svg": svg(MARK(1, NOIR, "#D9921A")) + "\n"
};
// Icône de notification d'Android : une seule couleur (blanc), Android la teinte lui-même.
vectors["apps/mobile/android/app/src/main/res/drawable/ic_stat_archfield.xml"] = `<?xml version="1.0" encoding="utf-8"?>
<!-- Icône de notification (barre d'état) : le signe Archfield en blanc. Généré par tools/icons.js. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="100" android:viewportHeight="100">
    <path android:pathData="M26,86V56A48,48 0,0 1,50 14.4A48,48 0,0 1,74 56V86" android:fillColor="#00000000"
        android:strokeColor="#FFFFFFFF" android:strokeWidth="10" android:strokeLineCap="round" android:strokeLineJoin="round" />
    <path android:pathData="M38,56h24a2,2 0,0 1,2 2v6a2,2 0,0 1,-2 2h-24a2,2 0,0 1,-2 -2v-6a2,2 0,0 1,2 -2z" android:fillColor="#FFFFFFFF" />
</vector>
`;
vectors["apps/mobile/android/app/src/main/res/drawable/ic_launcher_background.xml"] = `<?xml version="1.0" encoding="utf-8"?>
<!-- Fond des icônes adaptatives d'Android : noir chantier. Généré par tools/icons.js. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="${NOIR}" android:pathData="M0,0h108v108h-108z" />
</vector>
`;

(async () => {
  for (const [file, content] of Object.entries(vectors)) { fs.writeFileSync(path.join(ROOT, file), content); console.log(file); }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [file, content, w, h = w, transparent = false, round = false] of jobs) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px${round ? ";border-radius:50%" : ""}}</style>${content}`);
    await page.screenshot({ path: path.join(ROOT, file), omitBackground: transparent || round });
  }
  console.log(`${jobs.length} images PNG`);
  await browser.close();
})();
