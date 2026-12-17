import { useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useProjects } from "../useProjects";
import { KIND, LABEL, dayFr } from "../format";
import { Back, Icon, Spinner, Screen } from "../ui";

// Tous les chantiers suivis (pour un chef ou un proche qui en a plusieurs).
export default function Chantiers() {
  const router = useIonRouter();
  const { projects, error } = useProjects();
  const [tab, setTab] = useState("all");
  if (!projects && !error) return <Screen><Spinner /></Screen>;
  const list = projects || [];
  const active = list.filter((p) => p.status === "active");
  const other = list.filter((p) => p.status !== "active");
  const shown = tab === "active" ? active : tab === "other" ? other : list;

  return (
    <Screen>
      <Back fallback="/accueil"><span className="af-eyebrow">Mes chantiers</span></Back>
      <h1 className="af-title sm">Tous mes chantiers</h1>
      <div className="af-seg" role="tablist">
        {[["all", `Tous ${list.length}`], ["active", `En cours ${active.length}`], ["other", `Archivés ${other.length}`]].map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>
      {error && <p className="af-error">{error}</p>}
      {shown.length ? (
        <div className="af-list">
          {shown.map((p) => (
            <button key={p.id} className="af-li" onClick={() => router.push(`/chantier/${p.id}`)} style={p.status === "removed" ? { opacity: 0.7 } : null}>
              <div>
                <b>{p.name}</b>
                <small>{p.status === "removed" ? `Retiré ${dayFr(p.removed_at)}${p.removed_by ? " par " + p.removed_by : ""}` : [p.my_role === "owner" ? "Mon chantier" : LABEL[p.my_label], p.city, KIND[p.kind]].filter(Boolean).join(" · ")}</small>
              </div>
              {p.status === "finished" && <span className="af-tag green">Terminé</span>}
              {p.status === "removed" && <span className="af-tag grey">Retiré</span>}
              <Icon name="chev" className="chev" />
            </button>
          ))}
        </div>
      ) : <div className="af-empty">Rien ici pour l'instant.</div>}
    </Screen>
  );
}
