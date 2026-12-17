import { useState } from "react";
import { IonModal, useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { useSession } from "../session";
import { DOC_STATUS, dayFr, money, timeFr } from "../format";
import { Back, Btn, Icon, Screen, Spinner, useToast } from "../ui";

// Un devis ou une facture. Propriétaire : approuver ou contester. Auteur : retirer, ou refaire un devis contesté.
export default function Document() {
  const { id, docId } = useParams();
  const router = useIonRouter();
  const toast = useToast();
  const { user } = useSession();
  const [contest, setContest] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, setData, error } = useLoad(async () => {
    const [p, d] = await Promise.all([api(`/projects/${id}`), api(`/projects/${id}/documents`)]);
    return { project: p.project, doc: d.documents.find((x) => x.id === docId), all: d.documents };
  }, [id, docId]);

  async function decide(decision) {
    setBusy(true);
    try {
      const r = await api(`/projects/${id}/documents/${docId}/decision`, { method: "POST", body: { decision, note: decision === "contest" ? why : "" } });
      setData((x) => ({ ...x, doc: r.document })); setContest(false);
      toast(decision === "approve" ? "Approuvé. La personne sur place le voit dans l'application." : "Contesté. La personne sur place peut corriger.");
    } catch (e) { toast(e.message); }
    finally { setBusy(false); }
  }
  async function withdraw() {
    if (!window.confirm("Retirer ce document ?")) return;
    try { await api(`/projects/${id}/documents/${docId}/withdraw`, { method: "POST" }); toast("Document retiré."); router.push(`/chantier/${id}/couts`, "back", "replace"); }
    catch (e) { toast(e.message); }
  }

  if (!data && !error) return <Screen><Spinner /></Screen>;
  const d = data?.doc;
  if (!d) return <Screen><Back fallback={`/chantier/${id}/couts`} /><h1 className="af-title sm">Document introuvable</h1><p className="af-lead">{error}</p></Screen>;
  const owner = data.project.my_role === "owner";
  const mine = d.author?.id === user.id;
  const replacedBy = data.all.find((x) => x.replaces_id === d.id);
  const replaces = data.all.find((x) => x.id === d.replaces_id);
  const isPdf = d.file && /application\/pdf/.test(d.file.type || "");

  return (
    <Screen>
      <Back fallback={`/chantier/${id}/couts`}><span className="af-eyebrow">{data.project.name} · {d.kind === "devis" ? "Devis" : "Facture"}</span></Back>
      <h1 className="af-title sm">{d.title}</h1>
      <div className="af-big" style={{ fontSize: 44 }}>{money(d.amount, d.currency)}</div>
      <p className="af-small" style={{ margin: 0 }}>
        Envoyé par {d.author?.name || "compte supprimé"} {dayFr(d.created_at)} à {timeFr(d.created_at)}{d.supplier ? ` · ${d.supplier}` : ""}
      </p>
      {replaces && <p className="af-small" style={{ margin: 0 }}>Remplace le devis contesté de {money(replaces.amount, replaces.currency)}.</p>}
      {d.note && <div className="af-card"><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{d.note}</p></div>}
      {d.file && (
        <a className="af-doc-view" href={d.file.url} target="_blank" rel="noopener">
          {isPdf ? <div className="af-li"><Icon name="file" size={22} /><div><b>Ouvrir le PDF</b></div></div> : <img src={d.file.url} alt={`Pièce jointe : ${d.title}`} onError={(e) => { e.currentTarget.replaceWith(Object.assign(document.createElement("div"), { className: "af-li", textContent: "Ouvrir la pièce jointe" })); }} />}
        </a>
      )}

      <div className="af-card">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className={d.status === "approved" ? "af-tag green" : d.status === "withdrawn" ? "af-tag grey" : "af-tag"} style={d.status === "contested" ? { background: "rgba(255,138,101,0.16)", color: "var(--af-red)" } : null}>
            {d.status === "approved" && d.kind === "facture" ? "Confirmée" : DOC_STATUS[d.status]}
          </span>
          {d.decided_at && <span className="af-small">par {d.decided_by} {dayFr(d.decided_at)}</span>}
        </div>
        {d.decision_note && <p style={{ margin: 0 }}>« {d.decision_note} »</p>}
        {replacedBy && <button className="af-link" style={{ alignSelf: "flex-start", padding: 0 }} onClick={() => router.push(`/chantier/${id}/document/${replacedBy.id}`, "forward", "replace")}>Voir le nouveau devis ({money(replacedBy.amount, replacedBy.currency)})</button>}
      </div>

      <div className="af-spacer" />
      {owner && d.status === "pending" && (
        <>
          <Btn type="button" busy={busy} onClick={() => decide("approve")}><Icon name="check" size={20} /> {d.kind === "devis" ? "Approuver le devis" : "Confirmer la facture"}</Btn>
          <button className="af-btn ghost" onClick={() => setContest(true)}>Contester</button>
        </>
      )}
      {!owner && mine && d.status === "pending" && <button className="af-btn ghost" onClick={withdraw}>Retirer ce document</button>}
      {!owner && d.status === "contested" && !replacedBy && data.project.my_role === "onsite" && (
        <Btn type="button" onClick={() => router.push(`/chantier/${id}/nouveau-document?type=${d.kind}&remplace=${d.id}`)}>Envoyer un nouveau {d.kind === "devis" ? "devis" : "document"}</Btn>
      )}

      <IonModal isOpen={contest} onDidDismiss={() => setContest(false)} initialBreakpoint={1} breakpoints={[0, 1]} className="af-sheet">
        <form className="af-sheet-body" onSubmit={(e) => { e.preventDefault(); decide("contest"); }}>
          <h2>Qu'est-ce qui ne va pas ?</h2>
          <p className="af-small" style={{ margin: 0 }}>La personne sur place verra votre message et pourra envoyer un nouveau devis.</p>
          <label className="af-field" style={{ paddingBottom: 10 }}>
            <span>Votre raison</span>
            <textarea className="af-textarea" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={2000} placeholder="Trop cher : 6 000 F le sac ailleurs." autoFocus />
          </label>
          <button className="af-btn" disabled={busy || !why.trim()}>Contester</button>
          <button type="button" className="af-btn ghost" onClick={() => setContest(false)}>Annuler</button>
        </form>
      </IonModal>
    </Screen>
  );
}
