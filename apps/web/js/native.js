// Pont avec l'application Android (et plus tard iPhone), faite avec Capacitor. Dans un navigateur, ce fichier ne fait rien.
//
// - Bouton Retour d'Android (le triangle des 3 boutons, ou le geste depuis le bord) : ferme d'abord ce qui est ouvert,
//   puis revient à l'écran précédent ; sur un écran d'accueil, l'application passe en arrière-plan comme avec le bouton
//   Accueil (elle ne se ferme pas, et on la retrouve au même endroit depuis le bouton des applications récentes).
// - Retour dans l'application après un passage par Accueil ou les applications récentes : l'écran se met à jour.
// - Notifications : demandées au bon moment, avec une explication d'abord ; elles s'affichent en bandeau (pop-up).
(function () {
  const C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== "function" || !C.isNativePlatform()) return;
  const P = C.Plugins || {};
  const AF = () => window.AF || {};
  const t = (s, v) => (AF().t ? AF().t(s, v) : s);
  document.documentElement.classList.add("native", "native-" + C.getPlatform());

  /* ---------- Bouton Retour ---------- */
  // Écrans « d'accueil » : Retour y met l'application en arrière-plan au lieu de revenir à la page de connexion.
  const isHome = () => {
    const p = location.pathname, h = location.hash.replace(/^#/, "");
    if (/^\/app\/?$/.test(p) || /^\/espace\/?$/.test(p) || /^\/terrain\/?$/.test(p)) return !h || h === "accueil" || h === "chantiers";
    if (/^\/c\/[^/]+\/?$/.test(p)) return !h || h === "journal" || h === "accueil";
    return /^\/(connexion|inscription)?\/?$/.test(p);
  };
  function closeOpenLayer() {
    // Une page peut gérer Retour elle-même : window.addEventListener("archfield:back", (e) => { ...; e.preventDefault(); })
    if (!window.dispatchEvent(new CustomEvent("archfield:back", { cancelable: true }))) return true;
    const dialog = document.querySelector("dialog[open]");
    if (dialog) { dialog.close(); return true; }
    const layer = document.querySelector(".overlay:not([hidden]), .native-sheet");
    if (layer) {
      if (layer.classList.contains("native-sheet")) layer.remove();
      else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return true;
    }
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) { active.blur(); return true; } // referme le clavier
    return false;
  }
  P.App?.addListener("backButton", ({ canGoBack }) => {
    if (closeOpenLayer()) return;
    if (!isHome() && canGoBack) history.back();
    else P.App.minimizeApp();
  });

  /* ---------- Retour dans l'application ---------- */
  let leftAt = 0;
  P.App?.addListener("appStateChange", ({ isActive }) => {
    if (!isActive) { leftAt = Date.now(); return; }
    if (leftAt && Date.now() - leftAt > 60e3) window.dispatchEvent(new CustomEvent("archfield:resume"));
  });

  /* ---------- Notifications ---------- */
  const Push = P.PushNotifications;
  const KEY = "af-push", ASKED = "af-push-asked";
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const clientToken = () => (location.pathname.match(/^\/c\/([^/]+)/) || [])[1];
  const devicesUrl = () => (clientToken() ? `/api/c/${encodeURIComponent(clientToken())}/devices` : /^\/(app|espace|terrain)/.test(location.pathname) ? "/api/devices" : null);

  async function sendToken(token) {
    const url = devicesUrl();
    if (!url) return;
    store.set(KEY, token);
    try { await fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, platform: C.getPlatform() }) }); } catch {}
  }

  async function register() {
    // Canal « importance haute » : la notification s'affiche en bandeau par-dessus l'écran, avec le son.
    // Visibilité privée : sur l'écran verrouillé, on voit le titre mais pas le détail.
    try { await Push.createChannel({ id: "chantier", name: t("Suivi du chantier"), description: t("Rapports, devis à valider, messages"), importance: 5, visibility: 0, vibration: true }); } catch {}
    await Push.register();
  }

  // Explication avant la demande d'Android : on n'a droit qu'à deux refus, ensuite Android ne demande plus.
  function explain() {
    if (document.querySelector(".native-sheet")) return;
    const el = document.createElement("div");
    el.className = "native-sheet";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", t("Notifications"));
    el.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px) + var(--safe-area-inset-bottom,0px));z-index:50;background:var(--surface,#fff);color:var(--ink,#141414);border:1px solid var(--line,#e6e2d9);border-radius:18px;padding:16px;box-shadow:0 12px 32px rgba(0,0,0,.18);display:grid;gap:10px;font-size:15px";
    el.innerHTML = `<b style="font-size:17px">${t("Être prévenu tout de suite ?")}</b>
      <span>${clientToken() ? t("Une alerte quand un rapport arrive ou qu'un devis attend votre accord.") : t("Une alerte quand le client répond, valide une étape ou demande une vidéo.")}</span>
      <span style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn ghost" data-later>${t("Plus tard")}</button><button type="button" class="btn primary" data-yes>${t("Activer")}</button></span>`;
    el.querySelector("[data-later]").onclick = () => { store.set(ASKED, String(Date.now())); el.remove(); };
    el.querySelector("[data-yes]").onclick = async () => {
      el.remove(); store.set(ASKED, String(Date.now()));
      const r = await Push.requestPermissions();
      if (r.receive === "granted") register();
      else AF().toast?.(t("Notifications refusées. Pour les activer : Réglages › Applications › Archfield › Notifications."));
    };
    document.body.appendChild(el);
  }

  if (Push && devicesUrl()) {
    Push.addListener("registration", ({ value }) => sendToken(value));
    Push.addListener("registrationError", () => {});
    // Application ouverte : Android n'affiche pas le bandeau, on montre un message dans l'application.
    Push.addListener("pushNotificationReceived", (n) => {
      AF().toast?.([n.title, n.body].filter(Boolean).join(" · "));
      window.dispatchEvent(new CustomEvent("archfield:resume"));
    });
    // Toucher la notification ouvre l'écran concerné (adresses de ce site seulement).
    Push.addListener("pushNotificationActionPerformed", ({ notification }) => {
      const url = notification?.data?.url;
      if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) location.href = url;
    });
    Push.checkPermissions().then((p) => {
      if (p.receive === "granted") return register();
      const asked = Number(store.get(ASKED) || 0);
      // Pas dès l'ouverture : quelques secondes après, une fois l'écran affiché. Redemandé au plus une fois par semaine.
      if (p.receive !== "denied" && Date.now() - asked > 7 * 864e5) setTimeout(explain, 4000);
    }).catch(() => {});
  }

  // Déconnexion : ce téléphone ne reçoit plus les notifications du compte.
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.("[data-logout]")) return;
    const token = store.get(KEY);
    if (token) fetch("/api/devices/remove", { method: "POST", credentials: "same-origin", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => {});
  }, true);
})();
