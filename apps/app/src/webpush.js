// Notifications web : iPhone (Archfield ajouté à l'écran d'accueil, iOS 16.4 ou plus), Android dans Chrome, ordinateurs.
// L'application Android installée (Capacitor) utilise Firebase à la place (native.jsx).
import { api } from "./api";

const ENDPOINT = "af-web-push", KEY = "af-web-push-key";
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* stockage indisponible */ } }
};
export const webEndpoint = () => store.get(ENDPOINT);

const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

// "ok" : possible ; "ios-home" : iPhone dans Safari, il faut d'abord l'ajouter à l'écran d'accueil ; "no" : impossible.
export function support() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !window.isSecureContext) return "no";
  if ("PushManager" in window && "Notification" in window) return "ok";
  return ios() && !standalone() ? "ios-home" : "no";
}
export const permission = () => (support() === "ok" ? Notification.permission : "default");

const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const registration = () => navigator.serviceWorker.register("/v1/sw.js", { scope: "/v1/" });

// Abonne ce navigateur (permission déjà donnée) et l'enregistre sur le serveur. Se réabonne si la clé du serveur a changé.
export async function subscribe() {
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const { key } = await api("/push/web/key");
  let sub = await reg.pushManager.getSubscription();
  if (sub && store.get(KEY) !== key) { await sub.unsubscribe().catch(() => {}); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  await api("/push/web", { method: "POST", body: { subscription: sub.toJSON() } });
  store.set(ENDPOINT, sub.endpoint);
  store.set(KEY, key);
  return true;
}

// À appeler directement dans le geste (clic) : Safari refuse la demande sinon.
export async function enable() {
  const p = await Notification.requestPermission();
  if (p !== "granted") return false;
  return subscribe();
}

// Au démarrage, connecté : réenregistre l'abonnement si la permission est déjà donnée. Le service worker relaie aussi
// les clics sur les notifications (af:open) et leur arrivée (af:push).
export function start(onOpen) {
  if (support() !== "ok") return () => {};
  const onMsg = (e) => {
    if (e.data?.type === "af:open") onOpen(e.data.url);
    if (e.data?.type === "af:push") window.dispatchEvent(new Event("af:resume"));
  };
  navigator.serviceWorker.addEventListener("message", onMsg);
  if (Notification.permission === "granted") subscribe().catch(() => {});
  return () => navigator.serviceWorker.removeEventListener("message", onMsg);
}
