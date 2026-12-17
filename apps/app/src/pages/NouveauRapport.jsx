import { useEffect, useRef, useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { position, shrink } from "../image";
import { Back, Btn, Field, Icon, Note, Screen, Spinner, useToast } from "../ui";

const MAX = 12;

function Stepper({ label, value, set, step = 1, min = 0, max = 100, unit = "" }) {
  return (
    <div className="af-stepper">
      <div><b>{label}</b><strong>{value}{unit}</strong></div>
      <div className="af-row">
        <button type="button" className="af-round" aria-label={`Moins (${label})`} onClick={() => set(Math.max(min, value - step))}><Icon name="minus" /></button>
        <button type="button" className="af-round" aria-label={`Plus (${label})`} onClick={() => set(Math.min(max, value + step))}><Icon name="plus" /></button>
      </div>
    </div>
  );
}

// Le rapport du jour : photos, avancement, ouvriers, étape, un mot. Une minute.
export default function NouveauRapport() {
  const { id } = useParams();
  const router = useIonRouter();
  const toast = useToast();
  const [ctx, setCtx] = useState(null);
  const [shots, setShots] = useState([]); // { blob, url, meta }
  const [progress, setProgress] = useState(0);
  const [workers, setWorkers] = useState(0);
  const [stepId, setStepId] = useState("");
  const [stepDone, setStepDone] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const where = useRef(null);

  useEffect(() => {
    Promise.all([api(`/projects/${id}`), api(`/projects/${id}/steps`), api(`/projects/${id}/summary`), api(`/projects/${id}/reports`)]).then(([p, st, s, r]) => {
      setCtx({ project: p.project, steps: st.steps });
      setProgress(s.progress || 0);
      const lastW = r.reports.find((x) => x.workers !== null);
      if (lastW) setWorkers(lastW.workers);
      const cur = st.steps.find((x) => x.status === "doing") || st.steps.find((x) => x.status === "todo");
      if (cur) setStepId(cur.id);
    }, (e) => setError(e.message));
    return () => shots.forEach((s) => URL.revokeObjectURL(s.url));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(e) {
    const files = [...(e.target.files || [])].slice(0, MAX - shots.length);
    e.target.value = "";
    if (!files.length) return;
    if (!where.current) where.current = position(); // demandée une fois, à la première photo
    const pos = await where.current;
    const next = [];
    for (const f of files) {
      const blob = await shrink(f);
      next.push({ blob, url: URL.createObjectURL(blob), meta: { ...(pos || {}), taken_at: new Date(f.lastModified || Date.now()).toISOString() } });
    }
    setShots((s) => [...s, ...next]);
  }
  const remove = (i) => setShots((s) => { URL.revokeObjectURL(s[i].url); return s.filter((_, j) => j !== i); });

  async function submit(e) {
    e.preventDefault();
    if (!shots.length && !note.trim()) return setError("Ajoutez au moins une photo ou un mot.");
    setBusy(true); setError("");
    const form = new FormData();
    form.append("progress", String(progress));
    form.append("workers", String(workers));
    form.append("note", note);
    if (stepId) { form.append("step_id", stepId); if (stepDone) form.append("step_done", "1"); }
    form.append("meta", JSON.stringify(shots.map((s) => s.meta)));
    shots.forEach((s, i) => form.append("photos", s.blob, `photo-${i + 1}.jpg`));
    try {
      await api(`/projects/${id}/reports`, { method: "POST", form });
      toast("Rapport envoyé.");
      router.push(`/chantier/${id}/journal`, "back", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (!ctx && !error) return <Screen><Spinner /></Screen>;
  const onSite = shots.some((s) => s.meta.lat !== undefined);
  return (
    <Screen>
      <Back fallback={`/chantier/${id}`}><span className="af-eyebrow">{ctx?.project.name}</span></Back>
      <h1 className="af-title sm">Le rapport du jour</h1>
      <form onSubmit={submit} style={{ display: "contents" }}>
        <div className="af-shots">
          {shots.map((s, i) => (
            <div className="af-shot" key={s.url}><img src={s.url} alt="" /><button type="button" aria-label="Retirer cette photo" onClick={() => remove(i)}><Icon name="close" size={16} /></button></div>
          ))}
          {shots.length < MAX && (
            <label className="af-shot af-shot-add">
              <Icon name="camera" size={28} /><span>{shots.length ? "Ajouter" : "Photos"}</span>
              <input type="file" accept="image/*" capture="environment" multiple onChange={add} aria-label="Prendre ou choisir des photos" />
            </label>
          )}
        </div>
        {shots.length > 0 && <Note icon="pin">{onSite ? "Position enregistrée : les photos sont marquées « prises sur le chantier »." : "Position non disponible : les photos seront envoyées sans la mention « prise sur le chantier »."}</Note>}
        <Stepper label="Avancement global" value={progress} set={setProgress} step={5} unit=" %" />
        <Stepper label="Ouvriers aujourd'hui" value={workers} set={setWorkers} max={500} />
        {ctx.steps.length > 0 && (
          <>
            <Field label="Étape du jour">
              <select value={stepId} onChange={(e) => { setStepId(e.target.value); setStepDone(false); }}>
                <option value="">Aucune</option>
                {ctx.steps.map((s) => <option key={s.id} value={s.id}>{s.title}{s.status === "done" ? " (terminée)" : ""}</option>)}
              </select>
            </Field>
            {stepId && (
              <button type="button" className={"af-check" + (stepDone ? " on" : "")} onClick={() => setStepDone(!stepDone)} aria-pressed={stepDone}>
                <span className="box"><Icon name="check" /></span><span>Cette étape est terminée</span>
              </button>
            )}
          </>
        )}
        <label className="af-field" style={{ paddingBottom: 10 }}>
          <span>Un mot pour {ctx.project.my_role === "owner" ? "le journal" : "le client"} · facultatif</span>
          <textarea className="af-textarea" value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} placeholder="Fouilles terminées, béton de propreté demain." />
        </label>
        {error && <p className="af-error" role="alert">{error}</p>}
        <Btn busy={busy} disabled={!shots.length && !note.trim()}>Envoyer le rapport</Btn>
      </form>
    </Screen>
  );
}
