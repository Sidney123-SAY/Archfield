import { useIonRouter } from "@ionic/react";
import { Icon } from "../ui";

// Barre d'onglets flottante d'un chantier. Client : Accueil, Journal, Échanges, Coûts, Étapes.
// Sur place (chef ou proche) : Accueil, Journal, + Rapport au centre, Échanges, Devis.
// Chantiers dont l'onglet affiché a été ouvert depuis Suivi (Suivi est donc juste en dessous). Oublié quand l'écran
// Suivi quitte la pile (suiviClosed, appelé par Chantier.jsx).
const overSuivi = new Set();
export const suiviClosed = (id) => overSuivi.delete(id);

export default function ChantierTabs({ id, active, onsite, unread = 0, pending = 0 }) {
  const router = useIonRouter();
  // Navigation : Suivi (l'accueil du chantier) reste en dessous des autres onglets. Depuis Suivi, un onglet s'ouvre
  // par-dessus ; d'un onglet à l'autre, il remplace le précédent ; revenir à Suivi (onglet, bouton ou glisser retour)
  // ramène à l'écran qui était dessous. Ainsi le retour va toujours à l'écran d'avant, sans s'empiler sans fin.
  const go = (path) => {
    if (path === active) return;
    const to = `/chantier/${id}${path ? "/" + path : ""}`;
    if (active === "") { overSuivi.add(id); router.push(to, "none", "push"); }
    else if (path === "" && overSuivi.has(id) && router.canGoBack()) { overSuivi.delete(id); router.goBack(); }
    else router.push(to, "none", "replace");
  };
  const tabs = onsite
    ? [["", "Accueil", "house"], ["journal", "Journal", "book"], ["+", "Rapport", "plus"], ["echanges", "Échanges", "chat", unread], ["couts", "Devis", "receipt", pending]]
    : [["", "Accueil", "house"], ["journal", "Journal", "book"], ["echanges", "Échanges", "chat", unread], ["couts", "Coûts", "receipt", pending], ["etapes", "Étapes", "steps"]];
  return (
    <nav className="af-tabs" aria-label="Chantier">
      {tabs.map(([path, label, icon, badge]) => path === "+" ? (
        <button key="+" className="af-tab-plus" aria-label="Nouveau rapport" onClick={() => router.push(`/chantier/${id}/nouveau-rapport`)}><Icon name="plus" size={26} /></button>
      ) : (
        <button key={path} className={"af-tab" + (active === path ? " on" : "")} aria-current={active === path ? "page" : undefined} onClick={() => go(path)}>
          <span className="af-tab-icon"><Icon name={icon} size={22} />{badge > 0 && <i>{badge > 9 ? "9+" : badge}</i>}</span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
