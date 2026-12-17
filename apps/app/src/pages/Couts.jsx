import { useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { DOC_STATUS, dayFr, money } from "../format";
import TabScreen from "../components/TabScreen";
import { Btn, Icon, Spinner } from "../ui";

const tagClass = { approved: "af-tag green", pending: "af-tag", contested: "af-tag", withdrawn: "af-tag grey" };

// Coûts (client) ou Devis (sur place) : totaux, budget, et la liste des devis et factures.
export default function Couts() {
  const { id } = useParams();
  const router = useIonRouter();
  const { data } = useLoad(async () => {
    const [d, s] = await Promise.all([api(`/projects/${id}/documents`), api(`/projects/${id}/summary`)]);
    return { docs: d.documents, s };
  }, [id]);
  return (
    <TabScreen tab="couts" title={null}>
      {(p) => {
        const owner = p.my_role === "owner", canAdd = p.my_role === "onsite"; // les devis viennent du chantier
        if (!data) return <Spinner />;
        const { docs, s } = data;
        const left = s.budget !== null ? s.budget - s.approved_total : null;
        const visible = docs.filter((d) => d.status !== "withdrawn");
        return (
          <>
            <h1 className="af-title sm">{owner ? "Coûts" : "Devis et factures"}</h1>
            <div className="af-totals">
              <div className="af-total"><small>Devis approuvés</small><b>{money(s.approved_total, s.currency)}</b></div>
              <div className="af-total"><small>{s.budget !== null ? (left >= 0 ? "Reste sur le budget" : "Dépassement") : "Factures confirmées"}</small>
                <b style={left !== null && left < 0 ? { color: "var(--af-red)" } : null}>{s.budget !== null ? money(Math.abs(left), s.currency) : money(s.invoiced_total, s.currency)}</b></div>
            </div>
            {s.over_budget && owner && <div className="af-alert">Les devis approuvés dépassent le budget prévu de {money(-left, s.currency)}.</div>}
            {canAdd && (
              <div className="af-actions">
                <Btn type="button" variant="sm" onClick={() => router.push(`/chantier/${id}/nouveau-document?type=devis`)}><Icon name="plus" size={18} /> Devis</Btn>
                <button className="af-btn ghost sm" onClick={() => router.push(`/chantier/${id}/nouveau-document?type=facture`)}><Icon name="plus" size={18} /> Facture</button>
              </div>
            )}
            {visible.length === 0 ? (
              <div className="af-empty"><b>Aucun devis pour l'instant</b>{owner ? "Les devis et factures envoyés par la personne sur place arrivent ici. Vous les approuvez ou les contestez." : "Photographiez la pro forma ou la facture : le client l'approuve depuis son téléphone."}</div>
            ) : (
              <div className="af-list">
                {visible.map((d) => (
                  <button key={d.id} className="af-li" onClick={() => router.push(`/chantier/${id}/document/${d.id}`)}>
                    <div><b>{d.title}</b><small>{d.kind === "devis" ? "Devis" : "Facture"} · {dayFr(d.created_at)}{d.supplier ? " · " + d.supplier : ""}</small></div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                      <span className="af-amount">{money(d.amount, d.currency)}</span>
                      <span className={tagClass[d.status]} style={d.status === "contested" ? { background: "rgba(255,138,101,0.16)", color: "var(--af-red)" } : null}>{d.status === "approved" && d.kind === "facture" ? "Confirmée" : DOC_STATUS[d.status]}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        );
      }}
    </TabScreen>
  );
}
