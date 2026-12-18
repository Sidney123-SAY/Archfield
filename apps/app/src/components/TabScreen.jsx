import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import ChantierTabs from "./ChantierTabs";
import MeButton from "./MeButton";
import { Back, Screen, Spinner } from "../ui";

// Écran d'un onglet du chantier : en-tête (retour, nom du chantier), barre d'onglets, et le rôle de la personne.
export default function TabScreen({ tab, title, action, children, after, contentRef }) {
  const { id } = useParams();
  const { data } = useLoad(async () => {
    const [d, s, docs] = await Promise.all([api(`/projects/${id}`), api(`/projects/${id}/summary`).catch(() => null), api(`/projects/${id}/documents`).catch(() => ({ documents: [] }))]);
    return { ...d, summary: s, contested: docs.documents.filter((x) => x.status === "contested" && !docs.documents.some((y) => y.replaces_id === x.id)).length };
  }, [id]);
  const p = data?.project;
  const owner = p?.my_role === "owner";
  const tabs = p && <ChantierTabs id={id} active={tab} onsite={!owner && p.my_role === "onsite"} unread={tab === "echanges" ? 0 : data.summary?.unread_messages} pending={owner ? data.summary?.pending_documents : data.contested} />;
  return (
    <Screen className={after ? "" : "af-with-tabs"} after={after || tabs} contentRef={contentRef}>
      <Back fallback={`/chantier/${id}`}><span className="af-eyebrow">{p?.name || " "}</span>{typeof action === "function" ? (p ? action(p) : null) : action}<MeButton /></Back>
      {title && <h1 className="af-title sm">{title}</h1>}
      {!p ? <Spinner /> : children(p, data)}
    </Screen>
  );
}
