// Indicatifs proposés en premier : diaspora (Europe, Amérique du Nord) et Afrique de l'Ouest et centrale.
export const COUNTRIES = [
  ["FR", "+33", "France"], ["BJ", "+229", "Bénin"], ["TG", "+228", "Togo"], ["CI", "+225", "Côte d'Ivoire"],
  ["SN", "+221", "Sénégal"], ["CM", "+237", "Cameroun"], ["BF", "+226", "Burkina Faso"], ["ML", "+223", "Mali"],
  ["NE", "+227", "Niger"], ["GA", "+241", "Gabon"], ["CG", "+242", "Congo"], ["CD", "+243", "RD Congo"],
  ["GN", "+224", "Guinée"], ["GH", "+233", "Ghana"], ["NG", "+234", "Nigeria"], ["BE", "+32", "Belgique"],
  ["CH", "+41", "Suisse"], ["LU", "+352", "Luxembourg"], ["DE", "+49", "Allemagne"], ["IT", "+39", "Italie"],
  ["ES", "+34", "Espagne"], ["GB", "+44", "Royaume-Uni"], ["CA", "+1", "Canada"], ["US", "+1", "États-Unis"]
];
// « 06 12 34 56 78 » avec +33 → +33612345678. Un numéro qui commence déjà par + ou 00 est gardé tel quel.
export function fullPhone(dial, local) {
  const raw = String(local || "").replace(/[\s.\-()]/g, "");
  if (!raw) return "";
  if (raw.startsWith("+")) return raw;
  if (raw.startsWith("00")) return "+" + raw.slice(2);
  return dial + raw.replace(/^0+/, "");
}
// +33612345678 → « +33 6 12 34 56 78 » ; +22997000002 → « +229 97 00 00 02 ».
export function prettyPhone(p) {
  if (!p) return "";
  const dial = COUNTRIES.map((c) => c[1]).filter((d) => p.startsWith(d)).sort((a, b) => b.length - a.length)[0];
  if (!dial) return p;
  const rest = p.slice(dial.length);
  const pairs = rest.length % 2 ? [rest[0], ...(rest.slice(1).match(/\d{2}/g) || [])] : rest.match(/\d{2}/g) || [];
  return dial + " " + pairs.join(" ");
}
