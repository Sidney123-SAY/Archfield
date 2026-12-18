// Pont avec l'application Android et iPhone (Capacitor, dossier apps/mobile). Dans un navigateur, rien ne se passe.
//
// - Retour d'Android (bouton triangle ou geste depuis le bord) : ferme d'abord ce qui est ouvert (Ionic s'en charge),
//   puis revient à l'écran précédent ; sur un écran sans précédent, l'application passe en arrière-plan sans se fermer.
// - iPhone : le glisser depuis le bord gauche est géré par Ionic (swipeBackEnabled).
// - Retour dans l'application après plus d'une minute : les écrans se mettent à jour (événement « af:resume »).
// - Notifications : demandées une fois connecté, avec une explication d'abord ; toucher une notification ouvre l'écran.
import { useEffect, useRef } from "react";
import { useIonAlert, useIonRouter } from "@ionic/react";
import { useSession } from "./session";
import { api } from "./api";
import { useToast } from "./ui";
import * as web from "./webpush";

const C = typeof window !== "undefined" ? window.Capacitor : null;
export const isNative = !!(C && typeof C.isNativePlatform === "function" && C.isNativePlatform());
const plugin = (name) => (isNative ? C.Plugins?.[name] : null);
export const platform = () => (isNative ? C.getPlatform() : "web");

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* stockage indisponible */ } }
};
const TOKEN = "af-push-token", ASKED = "af-push-asked";
export const deviceToken = () => store.get(TOKEN);

// Dernier chantier ouvert : sert aux raccourcis de l'icône (« Nouveau rapport », « Échanges »).
export const rememberChantier = (id, role) => store.set("af-last-chantier", JSON.stringify({ id, role }));
const lastChantier = () => { try { return JSON.parse(store.get("af-last-chantier") || "null"); } catch { return null; } };

// Récapitulatif PDF. Navigateur : un nouvel onglet avec la session. Téléphone : un lien signé (10 minutes), ouvert dans
// le navigateur du téléphone, qui sait afficher, enregistrer et partager un PDF (WhatsApp, e-mail).
export async function openPdf(projectId) {
  const Browser = plugin("Browser");
  if (!Browser) { window.open(`/api/v2/projects/${projectId}/export.pdf`, "_blank", "noopener"); return; }
  const { url } = await api(`/projects/${projectId}/export-link`, { method: "POST" });
  await Browser.open({ url: location.origin + url });
}

// Raccourcis de l'icône (appui long, Android) : archfield://raccourci/nouveau-rapport ou archfield://raccourci/echanges.
function shortcutPath(url) {
  const m = String(url || "").match(/^archfield:\/\/raccourci\/(nouveau-rapport|echanges)$/);
  if (!m) return null;
  const last = lastChantier();
  if (!last?.id || !/^[0-9a-f-]{36}$/i.test(last.id)) return "/chantiers";
  if (m[1] === "nouveau-rapport") return last.role === "viewer" ? `/chantier/${last.id}` : `/chantier/${last.id}/nouveau-rapport`;
  return `/chantier/${last.id}/echanges`;
}

export default function NativeBridge() {
  const router = useIonRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const { user } = useSession();
  const [alert] = useIonAlert();
  const toast = useToast();

  // Retour d'Android et retour dans l'application.
  useEffect(() => {
    const App = plugin("App");
    if (!App) return;
    document.documentElement.classList.add("native", `native-${platform()}`);
    // Un écouteur sur backButton dit à Capacitor de laisser Ionic gérer le retour (événement ionBackButton).
    const subs = [App.addListener("backButton", () => {})];
    const onBack = (ev) => ev.detail.register(5, (next) => {
      if (routerRef.current.canGoBack()) next();
      else App.minimizeApp();
    });
    document.addEventListener("ionBackButton", onBack);
    // Raccourci touché : application déjà ouverte (appUrlOpen) ou lancée par le raccourci (getLaunchUrl).
    const go = (url) => { const to = shortcutPath(url); if (to) routerRef.current.push(to, "forward"); };
    subs.push(App.addListener("appUrlOpen", ({ url }) => go(url)));
    App.getLaunchUrl?.().then((r) => r?.url && go(r.url)).catch(() => {});
    let leftAt = 0;
    subs.push(App.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) { leftAt = Date.now(); return; }
      if (leftAt && Date.now() - leftAt > 60e3) window.dispatchEvent(new Event("af:resume"));
    }));
    return () => { document.removeEventListener("ionBackButton", onBack); subs.forEach((s) => Promise.resolve(s).then((h) => h?.remove?.())); };
  }, []);

  // Notifications web (navigateur, iPhone avec Archfield sur l'écran d'accueil), une fois la personne connectée.
  useEffect(() => {
    if (isNative || !user || web.support() !== "ok") return;
    const stop = web.start((url) => { if (/^\/v1\/[A-Za-z0-9/_-]*$/.test(url)) routerRef.current.push(url.slice(3) || "/", "forward"); });
    let timer;
    if (Notification.permission === "default" && Date.now() - Number(store.get(ASKED) || 0) >= 7 * 864e5) {
      timer = setTimeout(() => {
        store.set(ASKED, String(Date.now()));
        alert({
          header: "Être prévenu tout de suite\u00a0?",
          message: "Une alerte quand un rapport arrive, qu'un devis attend une réponse ou qu'on vous écrit. Sans montant ni détail sur l'écran verrouillé.",
          buttons: [
            { text: "Plus tard", role: "cancel" },
            // La demande part dans le geste lui-même : Safari la refuse sinon.
            { text: "Activer", handler: () => { web.enable().then((ok) => toast(ok ? "Notifications activées." : "Notifications refusées. Vous pourrez les activer depuis Compte.")).catch(() => toast("Impossible d'activer les notifications sur ce navigateur.")); } }
          ]
        });
      }, 3000);
    }
    return () => { clearTimeout(timer); stop(); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notifications de l'application installée (Firebase), une fois la personne connectée.
  useEffect(() => {
    const Push = plugin("PushNotifications");
    if (!Push || !user) return;
    let cancelled = false, timer;
    const subs = [
      Push.addListener("registration", ({ value }) => {
        store.set(TOKEN, value);
        api("/devices", { method: "POST", body: { token: value, platform: platform() } }).catch(() => {});
      }),
      Push.addListener("registrationError", () => {}),
      // Application ouverte : pas de bandeau système, un message dans l'application.
      Push.addListener("pushNotificationReceived", (n) => {
        toast([n.title, n.body].filter(Boolean).join(" · "));
        window.dispatchEvent(new Event("af:resume"));
      }),
      // Toucher la notification ouvre l'écran concerné (adresses de l'application seulement).
      Push.addListener("pushNotificationActionPerformed", ({ notification }) => {
        const url = notification?.data?.url;
        if (typeof url === "string" && /^\/v1\/[A-Za-z0-9/_-]*$/.test(url)) routerRef.current.push(url.slice(3), "forward");
      })
    ];
    async function register() {
      // Canal « importance haute » (bandeau par-dessus l'écran, avec le son) ; écran verrouillé : titre seulement.
      try { await Push.createChannel({ id: "chantier", name: "Suivi du chantier", description: "Rapports, devis à valider, messages", importance: 5, visibility: 0, vibration: true }); } catch { /* iPhone : pas de canal */ }
      await Push.register();
    }
    Push.checkPermissions().then((p) => {
      if (cancelled) return;
      if (p.receive === "granted") return register();
      // Android et iPhone ne laissent demander que peu de fois : on explique d'abord, au plus une fois par semaine.
      if (p.receive === "denied" || Date.now() - Number(store.get(ASKED) || 0) < 7 * 864e5) return;
      timer = setTimeout(() => {
        store.set(ASKED, String(Date.now()));
        alert({
          header: "Être prévenu tout de suite\u00a0?",
          message: "Une alerte quand un rapport arrive, qu'un devis attend une réponse ou qu'on vous écrit. Sans montant ni détail sur l'écran verrouillé.",
          buttons: [
            { text: "Plus tard", role: "cancel" },
            { text: "Activer", handler: async () => {
              const r = await Push.requestPermissions();
              if (r.receive === "granted") register();
              else toast("Notifications refusées. Pour les activer : Réglages › Applications › Archfield › Notifications.");
            } }
          ]
        });
      }, 3000);
    }).catch(() => {});
    return () => { cancelled = true; clearTimeout(timer); subs.forEach((s) => Promise.resolve(s).then((h) => h?.remove?.())); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
