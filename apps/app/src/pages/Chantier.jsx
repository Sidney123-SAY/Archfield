import { useEffect } from "react";
import { useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { KIND, LABEL, ago, dayFr, initials, money, timeFr } from "../format";
import Poster from "../components/Poster";
import ChantierTabs, { suiviClosed } from "../components/ChantierTabs";
import ReportCard from "../components/ReportCard";
import MeButton from "../components/MeButton";
import { Back, Btn, Icon, Screen, Spinner, useToast } from "../ui";
import { openPdf, rememberChantier } from "../native";

// Accueil d'un chantier. Propriétaire : l'affiche, l'avancement, ce qu'il faut valider.
// Sur place : le rapport du jour, ce qui a été contesté. Retiré : qui, quand, et ses propres envois.
export default function Chantier() {
  const { id } = useParams();
  const router = useIonRouter();
  const toast = useToast();
  useEffect(() => () => suiviClosed(id), [id]);
  const { data, error } = useLoad(async () => {
    const d = await api(`/projects/${id}`);
    if (d.status === "removed") return { ...d, mine: await api(`/projects/${id}/mine`).catch(() => ({ reports: [], documents: [] })) };
    const owner = d.project.my_role === "owner";
    const [summary, members, docs, inv] = await Promise.all([
      api(`/projects/${id}/summary`), api(`/projects/${id}/members`), api(`/projects/${id}/documents`),
      owner ? api(`/projects/${id}/invitations`) : Promise.resolve({ invitations: [] })
    ]);
    return { ...d, summary, members: members.members, documents: docs.documents, pending: inv.invitations };
  }, [id]);

  if (!data && !error) return <Screen><Spinner /></Screen>;
  if (!data) return <Screen><Back fallback="/accueil" /><h1 className="af-title sm">Chantier introuvable</h1><p className="af-lead">{error}</p></Screen>;

  if (data.status === "removed") {
    async function hide() {
      try { await api(`/projects/${id}/hide`, { method: "POST" }); toast("Chantier retiré de votre liste."); router.push("/accueil", "root", "replace"); }
      catch (e) { toast(e.message); }
    }
    return (
      <Screen>
        <Back fallback="/accueil"><span className="af-eyebrow">{data.project.name}</span></Back>
        <span className="af-avatar lg grey" style={{ marginTop: 20 }}><Icon name="user" size={28} /></span>
        <h1 className="af-title sm">{data.removed_by ? `${data.removed_by} vous a retiré de ce chantier` : "Vous avez été retiré de ce chantier"}</h1>
        <p className="af-lead">Retiré {dayFr(data.removed_at)}. Vous n'avez plus accès à l'avancement, aux photos ni aux échanges de {data.project.name}.</p>
        {data.mine.reports.length > 0 && <div className="af-section">Vos derniers rapports</div>}
        {data.mine.reports.map((r) => <ReportCard key={r.id} report={r} />)}
        {data.mine.documents.length > 0 && <div className="af-section">Vos derniers devis et factures</div>}
        {data.mine.documents.length > 0 && (
          <div className="af-list">
            {data.mine.documents.map((d) => <div key={d.id} className="af-li" style={{ cursor: "default" }}><div><b>{d.title}</b><small>{d.kind === "devis" ? "Devis" : "Facture"} · {dayFr(d.created_at)}</small></div><span className="af-amount">{money(d.amount, d.currency)}</span></div>)}
          </div>
        )}
        <div className="af-spacer" />
        <button className="af-btn ghost" onClick={hide}>Masquer de ma liste</button>
        <button className="af-btn" onClick={() => router.push("/accueil", "root", "replace")}>Mes autres chantiers</button>
      </Screen>
    );
  }

  const p = data.project, s = data.summary;
  const owner = p.my_role === "owner", onsite = p.my_role === "onsite";
  rememberChantier(id, p.my_role);
  const pdf = () => openPdf(id).catch((e) => toast(e.message));
  const others = data.members.filter((m) => m.role !== "owner" && !m.me);
  const ownerM = data.members.find((m) => m.role === "owner");
  const last = s.last_report;
  const toValidate = data.documents.filter((d) => d.status === "pending");
  const contested = data.documents.filter((d) => d.status === "contested" && !data.documents.some((x) => x.replaces_id === d.id));
  const tabs = <ChantierTabs id={id} active="" onsite={!owner && onsite} unread={s.unread_messages} pending={owner ? s.pending_documents : contested.length} />;

  return (
    <Screen className="af-with-tabs" after={tabs}>
      <Back fallback="/accueil">
        <span className="af-eyebrow">{data.status === "finished" ? "Chantier terminé" : owner ? "Mon chantier" : LABEL[p.my_label] || "Suivi"}</span>
        {owner && <button className="af-round" aria-label="Qui suit le chantier" onClick={() => router.push(`/chantier/${id}/acces`)}><Icon name="people" /></button>}
        <MeButton />
      </Back>

      <Poster photo={last?.photos?.[0]?.url} tall>
        <div className="af-eyebrow" style={{ color: "#E5E5EA" }}>
          {last ? `Rapport ${ago(last.created_at)}` : "Pas encore de rapport"}{p.city ? ` · ${p.city}` : ""}
        </div>
        <h2 style={{ margin: "2px 0 6px", fontSize: 34, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>{p.name}</h2>
        <div className="af-big">{s.progress}<small>%</small></div>
        <div className="af-small" style={{ color: "#D1D1D6" }}>
          Avancement global{s.steps.current ? ` · étape ${s.steps.current.index} sur ${s.steps.total} : ${s.steps.current.title}` : s.steps.total ? ` · ${s.steps.done} étapes sur ${s.steps.total}` : ""}
        </div>
        <div className="af-progress"><i style={{ width: `${s.progress}%` }} /></div>
        {last && <button className="af-btn sm" style={{ marginTop: 14 }} onClick={() => router.push(`/chantier/${id}/journal`, "none", "replace")}>Voir le rapport</button>}
      </Poster>

      {!owner && (
        <button className="af-li af-card" style={{ flexDirection: "row", padding: "14px 16px" }} onClick={() => router.push(`/chantier/${id}/etapes`)}>
          <div><b>Étapes</b><small>{s.steps.total ? `${s.steps.done} sur ${s.steps.total} terminées${s.steps.current ? " · en cours : " + s.steps.current.title : ""}` : "Aucune étape pour l'instant"}</small></div>
          <Icon name="chev" className="chev" />
        </button>
      )}

      {owner && s.over_budget && (
        <div className="af-alert" role="status">Les devis approuvés ({money(s.approved_total, s.currency)}) dépassent le budget prévu ({money(s.budget, s.currency)}).</div>
      )}

      {!owner && onsite && (
        s.reports_today > 0
          ? <div className="af-card" style={{ flexDirection: "row", alignItems: "center" }}><span className="af-tag green">Envoyé</span><span className="af-small" style={{ flex: 1 }}>Rapport du jour envoyé à {timeFr(last.created_at)}{ownerM ? `, ${ownerM.first_name} peut le voir` : ""}.</span></div>
          : <Btn type="button" onClick={() => router.push(`/chantier/${id}/nouveau-rapport`)}><Icon name="camera" size={20} /> Faire le rapport du jour · 1 minute</Btn>
      )}

      {owner && toValidate.length > 0 && (
        <>
          <div className="af-section"><span>À valider ({toValidate.length})</span><button className="af-link" onClick={() => router.push(`/chantier/${id}/couts`, "none", "replace")}>Tout voir</button></div>
          <div className="af-list">
            {toValidate.slice(0, 3).map((d) => (
              <button key={d.id} className="af-li" onClick={() => router.push(`/chantier/${id}/document/${d.id}`)}>
                <div><b>{d.kind === "devis" ? "Devis" : "Facture"} · {d.title}</b><small>{d.author?.name.split(" ")[0]}{d.file ? " · pièce jointe" : ""}</small></div>
                <span className="af-amount">{money(d.amount, d.currency)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {!owner && contested.length > 0 && (
        <>
          <div className="af-section">À reprendre</div>
          <div className="af-list">
            {contested.map((d) => (
              <button key={d.id} className="af-li" onClick={() => router.push(`/chantier/${id}/document/${d.id}`)}>
                <div><b>{d.title}</b><small>{d.decided_by} a contesté : « {d.decision_note} »</small></div>
                <span className="af-tag" style={{ background: "rgba(255,138,101,0.16)", color: "var(--af-red)" }}>Contesté</span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="af-section">
        <span>Qui suit le chantier</span>
        {owner && <button className="af-link" onClick={() => router.push(`/chantier/${id}/acces`)}>Gérer</button>}
      </div>
      <div className="af-list">
        {data.members.map((m) => (
          <button key={m.user_id} className="af-li" onClick={() => router.push(`/profil/${m.user_id}`)}>
            <span className={"af-avatar" + (m.role === "owner" ? "" : " grey")}>{initials(m.first_name, m.last_name)}</span>
            <div><b>{m.first_name} {m.last_name}{m.me ? " (vous)" : ""}</b><small>{m.role === "owner" ? "Propriétaire · valide les devis" : LABEL[m.label] || "Suit le chantier"}</small></div>
            <Icon name="chev" className="chev" />
          </button>
        ))}
        {data.pending.map((i) => (
          <div key={i.id} className="af-li" style={{ cursor: "default" }}>
            <span className="af-avatar grey">{initials(i.first_name)}</span>
            <div><b>{i.first_name}</b><small>{LABEL[i.label] || "Invité"} · invitation en attente</small></div>
            <span className="af-tag grey">En attente</span>
          </div>
        ))}
      </div>
      {owner && !others.length && !data.pending.length && (
        <Btn type="button" onClick={() => router.push(`/chantier/${id}/inviter`)}><Icon name="plus" size={20} /> Inviter qui suit sur place</Btn>
      )}
      <button className="af-btn ghost" onClick={pdf}><Icon name="file" size={20} /> Récapitulatif en PDF</button>
      <p className="af-small af-center">{[KIND[p.kind], p.budget ? `budget ${money(p.budget, p.currency)}` : null].filter(Boolean).join(" · ")}</p>
    </Screen>
  );
}
