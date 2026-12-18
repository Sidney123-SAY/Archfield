import { useEffect, useState } from "react";
import { IonModal } from "@ionic/react";
import { api } from "../api";
import { StarInput } from "./Stars";
import { useToast } from "../ui";

// Donner (ou modifier) son avis sur le chef de chantier : note de 1 à 5 et quelques mots.
// chef : { user_id, first_name, review } ; l'avis apparaît sur le profil du chef.
export default function AvisSheet({ projectId, chef, onClose, onSaved }) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setRating(chef?.review?.rating || 0); setComment(chef?.review?.comment || ""); setError(""); }, [chef]);

  async function save(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api(`/projects/${projectId}/reviews/${chef.user_id}`, { method: "PUT", body: { rating, comment } });
      toast(`Merci : votre avis apparaît sur le profil de ${chef.first_name}.`);
      onSaved?.(); onClose();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <IonModal isOpen={!!chef} onDidDismiss={onClose} initialBreakpoint={1} breakpoints={[0, 1]} className="af-sheet">
      {chef && (
        <form className="af-sheet-body" onSubmit={save}>
          <h2>{chef.review ? "Modifier votre avis" : `Comment s'est passé le chantier avec ${chef.first_name} ?`}</h2>
          <p className="af-small" style={{ margin: 0 }}>Votre avis aide les autres clients à choisir leur chef de chantier. Il est signé de votre prénom et de l'initiale de votre nom.</p>
          <StarInput value={rating} onChange={setRating} />
          <label className="af-field" style={{ paddingBottom: 10 }}>
            <span>Quelques mots · facultatif</span>
            <textarea className="af-textarea" style={{ minHeight: 72 }} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000}
              placeholder="Sérieux, rapports réguliers, délais tenus…" />
          </label>
          {error && <p className="af-error" role="alert">{error}</p>}
          <button className="af-btn" disabled={busy || !rating}>{chef.review ? "Enregistrer" : "Publier mon avis"}</button>
          <button type="button" className="af-btn ghost" onClick={onClose}>Plus tard</button>
        </form>
      )}
    </IonModal>
  );
}
