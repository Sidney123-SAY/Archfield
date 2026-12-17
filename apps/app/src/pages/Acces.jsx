import { useCallback, useEffect, useState } from "react";
import { IonModal, useIonRouter, useIonViewWillEnter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { LABEL, dateFr, dayFr, initials } from "../format";
import { prettyPhone } from "../phone";
import { Back, Icon, Spinner, Note, Screen, useToast } from "../ui";

// « Qui suit le chantier » : réservé au propriétaire. Retirer, changer de chef ou de rôle, annuler une invitation.
export default function Acces() {
  const { id } = useParams();
  const router = useIonRouter();
  const toast = useToast();
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState(null);
  const [pending, setPending] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [p, m, i] = await Promise.all([api(`/projects/${id}`), api(`/projects/${id}/members`), api(`/projects/${id}/invitations`)]);
      setProject(p.project); setMembers(m.members); setPending(i.invitations); setError("");
    } catch (e) { setError(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useIonViewWillEnter(() => { load(); });

  async function remove(m) {
    setBusy(true);
    try { await api(`/projects/${id}/members/${m.user_id}`, { method: "DELETE" }); setConfirm(null); toast(`${m.first_name} n'a plus accès au chantier.`); await load(); }
    catch (e) { toast(e.message); }
    finally { setBusy(false); }
  }
  async function switchLabel(m) {
    const label = m.label === "proche" ? "chef" : "proche";
    try { await api(`/projects/${id}/members/${m.user_id}`, { method: "PATCH", body: { label } }); await load(); }
    catch (e) { toast(e.message); }
  }
  async function cancel(i) {
    try { await api(`/projects/${id}/invitations/${i.id}`, { method: "DELETE" }); toast("Invitation annulée : le lien ne marche plus."); await load(); }
    catch (e) { toast(e.message); }
  }

  if (!members && !error) return <Screen><Spinner /></Screen>;
  if (!members) return <Screen><Back fallback={`/chantier/${id}`} /><p className="af-error">{error}</p></Screen>;
  const active = members.filter((m) => m.role !== "owner" && !m.removed_at);
  const removed = members.filter((m) => m.removed_at);
  const invite = () => router.push(`/chantier/${id}/inviter`);

  return (
    <Screen>
      <Back fallback={`/chantier/${id}`}><span className="af-eyebrow">{project?.name}</span></Back>
      <h1 className="af-title sm">Qui suit le chantier</h1>

      {active.map((m) => (
        <div className="af-card" key={m.user_id}>
          <div className="af-person">
            <span className="af-avatar">{initials(m.first_name, m.last_name)}</span>
            <div><b>{m.first_name} {m.last_name}</b><small>{LABEL[m.label] || "Suit le chantier"} · depuis le {dateFr(m.joined_at)}{m.phone ? " · " + prettyPhone(m.phone) : ""}</small></div>
          </div>
          <p className="af-small" style={{ margin: 0 }}>
            {m.label === "proche" ? "Mêmes possibilités que le chef : rapports, devis, factures." : "Publie les rapports, devis et factures."} C'est vous qui les validez.
          </p>
          <div className="af-actions">
            {m.label === "chef"
              ? <button className="af-btn ghost sm" onClick={invite}>Changer de chef</button>
              : <button className="af-btn ghost sm" onClick={() => switchLabel(m)}>C'est le chef</button>}
            <button className="af-btn ghost sm" style={{ color: "var(--af-red)" }} onClick={() => setConfirm(m)}>Retirer l'accès</button>
          </div>
        </div>
      ))}

      {pending.map((i) => (
        <div className="af-card" key={i.id}>
          <div className="af-person">
            <span className="af-avatar grey">{initials(i.first_name)}</span>
            <div><b>{i.first_name}</b><small>{LABEL[i.label] || "Invité"} · invité le {dateFr(i.created_at)}</small></div>
            <span className="af-tag grey">En attente</span>
          </div>
          <button className="af-btn ghost sm" onClick={() => cancel(i)}>Annuler l'invitation</button>
        </div>
      ))}

      {removed.map((m) => (
        <div className="af-card" key={m.user_id} style={{ opacity: 0.75 }}>
          <div className="af-person">
            <span className="af-avatar grey">{initials(m.first_name, m.last_name)}</span>
            <div><b>{m.first_name} {m.last_name}</b><small>Retiré {dayFr(m.removed_at)} · n'a plus accès</small></div>
            <button className="af-link" onClick={invite}>Réinviter</button>
          </div>
        </div>
      ))}

      {!active.length && !pending.length && <div className="af-empty"><b>Personne ne suit le chantier sur place</b>Invitez un chef de chantier ou un proche de confiance.</div>}
      <button className="af-btn" onClick={invite}><Icon name="plus" size={20} /> {active.some((m) => m.label === "chef") ? "Inviter quelqu'un" : "Inviter un chef ou un proche"}</button>
      <Note>Vous restez propriétaire des photos, rapports et devis. Une personne retirée perd l'accès tout de suite, sur tous ses appareils.</Note>

      <IonModal isOpen={!!confirm} onDidDismiss={() => setConfirm(null)} initialBreakpoint={1} breakpoints={[0, 1]} className="af-sheet">
        {confirm && (
          <div className="af-sheet-body">
            <h2>Retirer {confirm.first_name} du suivi ?</h2>
            <ul>
              <li>{confirm.first_name} ne voit plus l'avancement, les photos ni les échanges, dès maintenant.</li>
              <li>{confirm.first_name} voit seulement que vous avez retiré son accès, et ce qui avait été envoyé jusqu'à aujourd'hui.</li>
              <li>Ses rapports et devis restent dans votre journal.</li>
            </ul>
            <button className="af-btn danger" disabled={busy} onClick={() => remove(confirm)}>Retirer {confirm.first_name}</button>
            <button className="af-btn ghost" onClick={() => setConfirm(null)}>Annuler</button>
          </div>
        )}
      </IonModal>
    </Screen>
  );
}
