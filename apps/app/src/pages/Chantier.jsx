import { useCallback, useEffect, useState } from "react";
import { useIonRouter, useIonViewWillEnter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { KIND, LABEL, dayFr, initials, money } from "../format";
import { Back, Btn, Icon, Spinner, Screen, useToast } from "../ui";

export default function Chantier() {
  const { id } = useParams();
  const router = useIonRouter();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [members, setMembers] = useState([]);
  const [pending, setPending] = useState([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api(`/projects/${id}`);
      setData(d); setError("");
      if (d.status !== "removed") {
        setMembers((await api(`/projects/${id}/members`)).members);
        if (d.project.my_role === "owner") setPending((await api(`/projects/${id}/invitations`)).invitations);
      }
    } catch (e) { setError(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useIonViewWillEnter(() => { load(); });

  if (!data && !error) return <Screen><Spinner /></Screen>;
  if (!data) return <Screen><Back fallback="/accueil" /><h1 className="af-title sm">Chantier introuvable</h1><p className="af-lead">{error}</p></Screen>;

  // Retiré : qui, quand, et rien d'autre.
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
        <p className="af-small">Ce que vous aviez envoyé jusque-là restera visible ici.</p>
        <div className="af-spacer" />
        <button className="af-btn ghost" onClick={hide}>Masquer de ma liste</button>
        <button className="af-btn" onClick={() => router.push("/accueil", "root", "replace")}>Mes autres chantiers</button>
      </Screen>
    );
  }

  const p = data.project;
  const owner = p.my_role === "owner";
  const others = members.filter((m) => !m.me && m.role !== "owner");
  const ownerM = members.find((m) => m.role === "owner");
  const onsite = others[0];
  return (
    <Screen>
      <Back fallback="/accueil">
        <span className="af-eyebrow">{owner ? "Mon chantier" : LABEL[p.my_label] || "Suivi"}</span>
        {owner && <button className="af-round" aria-label="Qui suit le chantier" onClick={() => router.push(`/chantier/${id}/acces`)}><Icon name="people" /></button>}
      </Back>
      <div className="af-poster" style={{ minHeight: 260 }}>
        <svg className="af-poster-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><path d="M3 11 12 3.5 21 11" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-6h4v6" /></svg>
        <div className="af-eyebrow" style={{ color: "#D1D1D6" }}>{[p.city, KIND[p.kind]].filter(Boolean).join(" · ")}</div>
        <h2>{p.name}</h2>
        <p>{owner && p.budget ? `Budget prévu ${money(p.budget, p.currency)}` : !owner && ownerM ? `Pour ${ownerM.first_name} ${ownerM.last_name}` : "Le chantier démarre"}</p>
      </div>

      <div className="af-section">Journal</div>
      <div className="af-card af-empty" style={{ padding: "22px 16px" }}>
        <b>Pas encore de rapport</b>
        {owner
          ? onsite ? `Dès que ${onsite.first_name} publie le rapport du jour, vous le verrez ici.` : "Invitez la personne qui suit le chantier sur place : ses rapports arriveront ici."
          : `Vos rapports, devis et factures pour ${ownerM?.first_name || "le client"} arriveront ici.`}
      </div>

      <div className="af-section">
        <span>Qui suit le chantier</span>
        {owner && <button className="af-link" onClick={() => router.push(`/chantier/${id}/acces`)}>Gérer</button>}
      </div>
      <div className="af-list">
        {members.map((m) => (
          <div key={m.user_id} className="af-li" style={{ cursor: "default" }}>
            <span className={"af-avatar" + (m.role === "owner" ? "" : " grey")}>{initials(m.first_name, m.last_name)}</span>
            <div><b>{m.first_name} {m.last_name}{m.me ? " (vous)" : ""}</b><small>{m.role === "owner" ? "Propriétaire · valide les devis" : LABEL[m.label] || "Suit le chantier"}</small></div>
          </div>
        ))}
        {pending.map((i) => (
          <div key={i.id} className="af-li" style={{ cursor: "default" }}>
            <span className="af-avatar grey">{initials(i.first_name)}</span>
            <div><b>{i.first_name}</b><small>{LABEL[i.label] || "Invité"} · invitation en attente</small></div>
            <span className="af-tag grey">En attente</span>
          </div>
        ))}
      </div>
      {owner && !others.length && !pending.length && (
        <Btn type="button" onClick={() => router.push(`/chantier/${id}/inviter`)}><Icon name="plus" size={20} /> Inviter qui suit sur place</Btn>
      )}
    </Screen>
  );
}
