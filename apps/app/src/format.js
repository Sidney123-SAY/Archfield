export const initials = (first = "", last = "") => ((first[0] || "") + (last[0] || "")).toUpperCase() || "?";
export const money = (n, currency = "XOF") =>
  n == null ? "" : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n) + (currency === "XOF" || currency === "XAF" ? " F" : " " + currency);
export const dateFr = (d) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(new Date(d));
export const dayFr = (d) => {
  const x = new Date(d), today = new Date();
  if (x.toDateString() === today.toDateString()) return "aujourd'hui";
  const y = new Date(today); y.setDate(today.getDate() - 1);
  if (x.toDateString() === y.toDateString()) return "hier";
  return "le " + new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(x);
};
export const KIND = { neuf: "maison neuve", renovation: "rénovation", extension: "extension" };
export const LABEL = { chef: "Chef de chantier", proche: "Un proche" };
// Force du mot de passe : 0 à 3 barres (mêmes règles que le serveur pour le minimum).
export function strength(pw) {
  if (!pw) return { n: 0, text: "" };
  const okMin = pw.length >= 10 && /[A-Za-zÀ-ÿ]/.test(pw) && /\d/.test(pw);
  if (!okMin) return { n: 1, text: "10 caractères, une lettre et un chiffre" };
  const extra = (pw.length >= 14) + /[^A-Za-z0-9]/.test(pw) + (/[a-z]/.test(pw) && /[A-Z]/.test(pw));
  return extra >= 2 ? { n: 3, text: "Solide" } : { n: 2, text: "Correct" };
}
export const timeFr = (d) => new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit" }).format(new Date(d)).replace(":", " h ");
export function ago(d) {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 90) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400 && new Date(d).toDateString() === new Date().toDateString()) return `il y a ${Math.round(s / 3600)} h`;
  return dayFr(d);
}
export const DOC_STATUS = { pending: "En attente", approved: "Approuvé", contested: "Contesté", withdrawn: "Retiré" };
export const SPECIALTY = {
  maison: "Maisons", immeuble: "Immeubles", renovation: "Rénovation", extension: "Extension", "gros-oeuvre": "Gros œuvre",
  "second-oeuvre": "Second œuvre", plomberie: "Plomberie", electricite: "Électricité", finitions: "Finitions", voirie: "Terrassement, voirie"
};
