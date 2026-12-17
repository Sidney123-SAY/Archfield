// Où aller après la connexion : seulement une adresse de l'application (jamais un autre site).
export function nextPath(search, fallback = "/accueil") {
  const s = new URLSearchParams(search).get("suite") || "";
  return /^\/[A-Za-z0-9/_-]*$/.test(s) && !s.startsWith("//") ? s : fallback;
}
export const withNext = (path, next) => (next ? `${path}?suite=${encodeURIComponent(next)}` : path);
