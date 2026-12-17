import { useState } from "react";
import { IonModal } from "@ionic/react";
import { ago, initials, timeFr } from "../format";
import { Icon } from "../ui";

export function Photos({ photos }) {
  const [open, setOpen] = useState(null);
  if (!photos?.length) return null;
  return (
    <>
      <div className={"af-photos" + (photos.length === 1 ? " one" : "")}>
        {photos.map((p, i) => (
          <button key={p.url} className="af-photo" onClick={() => setOpen(i)} aria-label={`Photo ${i + 1} sur ${photos.length}`}>
            <img src={p.url} alt="" loading="lazy" />
            {p.on_site && <span className="af-onsite"><Icon name="pin" />Prise sur le chantier</span>}
          </button>
        ))}
      </div>
      <IonModal isOpen={open !== null} onDidDismiss={() => setOpen(null)}>
        {open !== null && (
          <div style={{ height: "100%", background: "#000", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "calc(env(safe-area-inset-top) + 10px) 14px 10px", color: "#fff" }}>
              <span className="af-small">{open + 1} / {photos.length}</span>
              <button className="af-round" aria-label="Fermer" onClick={() => setOpen(null)}><Icon name="close" /></button>
            </div>
            <div style={{ flex: 1, display: "flex", overflowX: "auto", scrollSnapType: "x mandatory" }} ref={(el) => el && el.scrollTo({ left: el.clientWidth * open })}>
              {photos.map((p) => <img key={p.url} src={p.url} alt="" style={{ flex: "0 0 100%", width: "100%", objectFit: "contain", scrollSnapAlign: "center" }} />)}
            </div>
          </div>
        )}
      </IonModal>
    </>
  );
}

export default function ReportCard({ report, onDelete }) {
  const r = report;
  const [first, last] = (r.author?.name || "? ?").split(" ");
  return (
    <article className="af-card af-report">
      <div className="af-report-head">
        <span className="af-avatar">{initials(first, last)}</span>
        <div><b>{r.author?.name || "Compte supprimé"}</b><small>{ago(r.created_at)} · {timeFr(r.created_at)}</small></div>
        {onDelete && <button className="af-link muted" onClick={onDelete} aria-label="Supprimer ce rapport"><Icon name="trash" size={18} /></button>}
      </div>
      <Photos photos={r.photos} />
      <div className="af-report-body">
        <div className="af-facts">
          {r.step && <span className="af-tag">{r.step.title}</span>}
          {r.progress !== null && <span className="af-tag grey">Avancement {r.progress} %</span>}
          {r.workers > 0 && <span className="af-tag grey">{r.workers} ouvrier{r.workers > 1 ? "s" : ""}</span>}
        </div>
        {r.note && <p>{r.note}</p>}
      </div>
    </article>
  );
}
