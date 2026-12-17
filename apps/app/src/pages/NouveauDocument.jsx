import { useEffect, useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useLocation, useParams } from "react-router-dom";
import { api } from "../api";
import { shrink } from "../image";
import { money } from "../format";
import { Back, Btn, Field, Icon, Note, Screen, Spinner } from "../ui";

// Nouveau devis ou nouvelle facture : titre, montant, fournisseur, photo de la pro forma (ou PDF).
export default function NouveauDocument() {
  const { id } = useParams();
  const { search } = useLocation();
  const q = new URLSearchParams(search);
  const router = useIonRouter();
  const [kind, setKind] = useState(q.get("type") === "facture" ? "facture" : "devis");
  const replacesId = q.get("remplace") || "";
  const [ctx, setCtx] = useState(null);
  const [f, setF] = useState({ title: "", amount: "", supplier: "", note: "" });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api(`/projects/${id}`), replacesId ? api(`/projects/${id}/documents`) : Promise.resolve(null)]).then(([p, d]) => {
      const old = d?.documents.find((x) => x.id === replacesId);
      setCtx({ project: p.project, old });
      if (old) setF((x) => ({ ...x, title: old.title, supplier: old.supplier }));
    }, (e) => setError(e.message));
  }, [id, replacesId]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  async function pick(e) {
    const x = e.target.files?.[0];
    e.target.value = "";
    if (!x) return;
    const out = x.type === "application/pdf" ? x : await shrink(x);
    setFile(out);
    setPreview(out.type === "application/pdf" ? "" : URL.createObjectURL(out));
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    const form = new FormData();
    form.append("kind", kind);
    Object.entries(f).forEach(([k, v]) => form.append(k, k === "amount" ? v.replace(/\D/g, "") : v));
    if (replacesId) form.append("replaces_id", replacesId);
    if (file) form.append("file", file, file.type === "application/pdf" ? "document.pdf" : "document.jpg");
    try {
      const r = await api(`/projects/${id}/documents`, { method: "POST", form });
      router.push(`/chantier/${id}/document/${r.document.id}`, "forward", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (!ctx && !error) return <Screen><Spinner /></Screen>;
  const amountShown = f.amount ? new Intl.NumberFormat("fr-FR").format(Number(f.amount.replace(/\D/g, "")) || 0) : "";
  const cur = ctx?.project.currency || "XOF";
  return (
    <Screen>
      <Back fallback={`/chantier/${id}/couts`}><span className="af-eyebrow">{ctx?.project.name}</span></Back>
      <h1 className="af-title sm">{replacesId ? "Nouveau devis" : kind === "devis" ? "Nouveau devis" : "Nouvelle facture"}</h1>
      {ctx?.old && <Note>Contesté : « {ctx.old.decision_note} » ({money(ctx.old.amount, ctx.old.currency)})</Note>}
      {!replacesId && (
        <div className="af-chips" role="radiogroup">
          {[["devis", "Devis"], ["facture", "Facture"]].map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={kind === k} className={"af-chip" + (kind === k ? " on" : "")} onClick={() => setKind(k)}>{l}</button>)}
        </div>
      )}
      <form onSubmit={submit} style={{ display: "contents" }}>
        <Field label="Quoi ?" placeholder="Ciment, 48 sacs" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} required />
        <Field label={`Montant (${cur === "XOF" || cur === "XAF" ? "FCFA" : cur})`} inputMode="numeric" placeholder="312 000" value={amountShown} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, "").slice(0, 13) })} required />
        <Field label="Fournisseur · facultatif" placeholder="Quincaillerie Dossou" value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} maxLength={120} />
        <label className="af-field" style={{ paddingBottom: 10 }}>
          <span>Précisions · facultatif</span>
          <textarea className="af-textarea" style={{ minHeight: 64 }} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={2000} />
        </label>
        <label className="af-btn ghost" style={{ position: "relative" }}>
          <Icon name={file ? "check" : "camera"} size={20} /> {file ? (file.type === "application/pdf" ? "PDF joint · changer" : "Photo jointe · changer") : `Photographier ${kind === "devis" ? "la pro forma" : "la facture"}`}
          <input type="file" accept="image/*,application/pdf" onChange={pick} style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }} aria-label="Joindre une photo ou un PDF" />
        </label>
        {preview && <div className="af-doc-view"><img src={preview} alt="Aperçu de la pièce jointe" /></div>}
        {error && <p className="af-error" role="alert">{error}</p>}
        <Btn busy={busy} disabled={!f.title.trim() || !f.amount}>Envoyer {kind === "devis" ? "le devis" : "la facture"}</Btn>
        <p className="af-small af-center" style={{ margin: 0 }}>{kind === "devis" ? "Le client l'approuve ou le conteste depuis son téléphone." : "Le client confirme la facture depuis son téléphone."}</p>
      </form>
    </Screen>
  );
}
