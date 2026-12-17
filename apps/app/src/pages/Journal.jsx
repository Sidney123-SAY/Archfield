import { useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { useSession } from "../session";
import TabScreen from "../components/TabScreen";
import ReportCard from "../components/ReportCard";
import { Icon, Spinner, useToast } from "../ui";

export default function Journal() {
  const { id } = useParams();
  const router = useIonRouter();
  const toast = useToast();
  const { user } = useSession();
  const { data, reload } = useLoad(() => api(`/projects/${id}/reports`), [id]);
  async function del(r) {
    if (!window.confirm("Supprimer ce rapport et ses photos ?")) return;
    try { await api(`/projects/${id}/reports/${r.id}`, { method: "DELETE" }); toast("Rapport supprimé."); reload(); } catch (e) { toast(e.message); }
  }
  return (
    <TabScreen tab="journal" title="Journal" action={(p) => p.my_role !== "viewer" && <button className="af-round" aria-label="Nouveau rapport" onClick={() => router.push(`/chantier/${id}/nouveau-rapport`)}><Icon name="plus" /></button>}>
      {(p) => !data ? <Spinner /> : data.reports.length === 0 ? (
        <div className="af-empty"><b>Pas encore de rapport</b>{p.my_role === "viewer" ? "Les rapports du chantier arriveront ici." : "Le rapport du jour : quelques photos, l'avancement, une phrase. Une minute."}</div>
      ) : data.reports.map((r) => (
        <ReportCard key={r.id} report={r} onDelete={r.author?.id === user.id && Date.now() - new Date(r.created_at) < 24 * 3600e3 ? () => del(r) : null} />
      ))}
    </TabScreen>
  );
}
