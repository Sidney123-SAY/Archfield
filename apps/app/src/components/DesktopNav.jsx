import { useEffect, useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";
import { initials } from "../format";
import { Icon, Logo } from "../ui";

// Menu latéral de l'ordinateur (écrans de 1024 px et plus, voir theme.css) : toujours visible quand on est connecté,
// pour aller d'un clic à l'accueil, à un chantier ou au compte, sans enchaîner les retours.
// Sur téléphone il est caché : la navigation reste celle de l'application (retour, onglets du chantier).
export default function DesktopNav() {
  const { user } = useSession();
  const router = useIonRouter();
  const { pathname } = useLocation();
  const [projects, setProjects] = useState([]);

  // Le contenu se décale pour laisser la place au menu (theme.css, body.af-has-nav).
  useEffect(() => {
    document.body.classList.toggle("af-has-nav", !!user);
    return () => document.body.classList.remove("af-has-nav");
  }, [user]);

  // Rechargés à chaque changement d'écran : un chantier créé ou quitté apparaît ou disparaît tout de suite.
  useEffect(() => {
    if (!user) return;
    let on = true;
    api("/projects").then((r) => on && setProjects(r.projects || []), () => {});
    return () => { on = false; };
  }, [user, pathname]);

  if (!user) return null;
  const go = (path) => router.push(path, "root", "replace");
  const current = pathname.replace(/^\/v1/, "");
  const at = (path) => current === path;
  const inProject = (id) => current === `/chantier/${id}` || current.startsWith(`/chantier/${id}/`);

  return (
    <nav className="af-nav" aria-label="Navigation principale">
      <button className="af-nav-brand" onClick={() => go("/accueil")} aria-label="Archfield, accueil">
        <Logo size={28} /> <span>Archfield</span>
      </button>

      <button className={"af-nav-item" + (at("/accueil") ? " on" : "")} aria-current={at("/accueil") ? "page" : undefined} onClick={() => go("/accueil")}>
        <Icon name="house" size={20} /> Accueil
      </button>

      <div className="af-nav-group">
        <span className="af-nav-label">Mes chantiers</span>
        {projects.map((p) => (
          <button key={p.id} className={"af-nav-item sub" + (inProject(p.id) ? " on" : "")} aria-current={inProject(p.id) ? "page" : undefined} onClick={() => go(`/chantier/${p.id}`)}>
            <span className="af-nav-dot" aria-hidden="true" />
            <span className="af-nav-text">{p.name}</span>
          </button>
        ))}
        <button className={"af-nav-item sub muted" + (at("/chantier/nouveau") ? " on" : "")} onClick={() => go("/chantier/nouveau")}>
          <Icon name="plus" size={18} /> Nouveau chantier
        </button>
      </div>

      <div className="af-nav-spacer" />

      <button className={"af-nav-me" + (at("/compte") ? " on" : "")} aria-current={at("/compte") ? "page" : undefined} onClick={() => go("/compte")}>
        <span className="af-avatar sm">{initials(user.first_name, user.last_name)}</span>
        <span className="af-nav-text"><b>{user.first_name} {user.last_name}</b><small>Mon compte</small></span>
      </button>
    </nav>
  );
}
