import { useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { LABEL, initials, timeFr, dayFr } from "../format";
import TabScreen from "../components/TabScreen";
import { Icon, Spinner } from "../ui";

// Onglet Échanges : la liste des discussions, comme sur WhatsApp. « Tout le chantier » (le groupe), puis une
// discussion par personne qui suit le chantier. Sans personne invitée : rien à écrire, seulement « Inviter ».
const ROLE = { owner: "Propriétaire", viewer: "Suit le chantier" };
const PREVIEW = { photo: "📷 Photo", video: "🎬 Vidéo", file: "📄 Document", audio: "🎤 Note vocale", video_request: "🎬 Demande de vidéo" };
const sameDay = (d) => new Date(d).toDateString() === new Date().toDateString();

export default function Echanges() {
  const { id } = useParams();
  const router = useIonRouter();
  const { data } = useLoad(() => api(`/projects/${id}/conversations`), [id], { every: 10000 });

  return (
    <TabScreen tab="echanges" title="Échanges">
      {(p) => !data ? <Spinner /> : data.conversations.length === 0 ? (
        <div className="af-empty">
          <b>Personne à qui écrire pour l'instant</b>
          {p.my_role === "owner"
            ? "Invitez votre chef de chantier ou un proche : vous pourrez ensuite échanger avec chacun, ou avec tout le chantier."
            : "Les discussions apparaîtront ici dès que d'autres personnes suivront le chantier."}
          {p.my_role === "owner" && <button className="af-btn" style={{ marginTop: 16 }} onClick={() => router.push(`/chantier/${id}/inviter`)}>Inviter quelqu'un</button>}
        </div>
      ) : (
        <div className="af-list">
          {data.conversations.map((c) => {
            const [first, last] = c.name.split(" ");
            const preview = c.last ? `${c.last.mine ? "Vous : " : c.group && c.last.author ? c.last.author + " : " : ""}${PREVIEW[c.last.kind] || c.last.body}` : c.group ? `${c.members} personnes` : LABEL[c.label] || ROLE[c.role] || "";
            return (
              <button key={c.id} className="af-li af-conv" onClick={() => router.push(`/chantier/${id}/echanges/${c.id}`)}>
                <span className="af-avatar">{c.group ? <Icon name="people" size={22} /> : initials(first, last)}</span>
                <div>
                  <b>{c.name}{!c.group && (LABEL[c.label] || ROLE[c.role]) && <span className="af-conv-role"> · {LABEL[c.label] || ROLE[c.role]}</span>}</b>
                  <small className={c.unread ? "unread" : ""}>{preview}</small>
                </div>
                <span className="af-conv-side">
                  {c.last && <small>{sameDay(c.last.created_at) ? timeFr(c.last.created_at) : dayFr(c.last.created_at).replace(/^le /, "")}</small>}
                  {c.unread > 0 && <i>{c.unread > 9 ? "9+" : c.unread}</i>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </TabScreen>
  );
}
