import { useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import TabScreen from "../components/TabScreen";
import { Btn, Field, Icon, Spinner, useToast } from "../ui";

const SUGGEST = {
  neuf: ["Terrassement", "Fondations", "Soubassement", "Élévation des murs", "Dalle et chaînage", "Toiture", "Menuiseries", "Électricité et plomberie", "Enduits et finitions"],
  renovation: ["Démolition", "Maçonnerie", "Électricité", "Plomberie", "Plâtrerie", "Carrelage", "Peinture"],
  extension: ["Terrassement", "Fondations", "Élévation des murs", "Toiture", "Ouvertures", "Finitions"]
};
const NEXT = { todo: "doing", doing: "done", done: "todo" };
const LABEL = { todo: "À faire", doing: "En cours", done: "Terminée" };

// Étapes libres : on les nomme, on les réordonne, on les coche. Le propriétaire et la personne sur place peuvent modifier.
export default function Etapes() {
  const { id } = useParams();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const { data, setData, reload } = useLoad(() => api(`/projects/${id}/steps`), [id]);
  const steps = data?.steps || [];
  const call = async (fn) => { try { await fn(); } catch (e) { toast(e.message); reload(); } };

  const add = (titles) => call(async () => {
    const r = await api(`/projects/${id}/steps`, { method: "POST", body: { titles } });
    setData({ steps: [...steps, ...r.steps] }); setTitle("");
  });
  const patch = (s, body) => call(async () => {
    setData({ steps: steps.map((x) => (x.id === s.id ? { ...x, ...body } : x)) });
    await api(`/projects/${id}/steps/${s.id}`, { method: "PATCH", body });
  });
  const remove = (s) => call(async () => {
    if (!window.confirm(`Supprimer l'étape « ${s.title} » ?`)) return;
    setData({ steps: steps.filter((x) => x.id !== s.id) });
    await api(`/projects/${id}/steps/${s.id}`, { method: "DELETE" });
  });
  const move = (i, d) => call(async () => {
    const next = [...steps]; const [x] = next.splice(i, 1); next.splice(i + d, 0, x);
    setData({ steps: next });
    await api(`/projects/${id}/steps/order`, { method: "PUT", body: { ids: next.map((s) => s.id) } });
  });

  return (
    <TabScreen tab="etapes" title="Étapes">
      {(p) => {
        const edit = p.my_role !== "viewer";
        if (!data) return <Spinner />;
        const done = steps.filter((s) => s.status === "done").length;
        return (
          <>
            {steps.length > 0 && <p className="af-small" style={{ margin: 0 }}>{done} sur {steps.length} terminée{done > 1 ? "s" : ""}. {edit ? "Touchez le rond pour changer l'état." : ""}</p>}
            {steps.length > 0 && (
              <div className="af-list">
                {steps.map((s, i) => (
                  <div key={s.id} className="af-step">
                    <button className={"af-step-dot " + s.status} disabled={!edit} aria-label={`${s.title} : ${LABEL[s.status]}${edit ? ", toucher pour passer à " + LABEL[NEXT[s.status]] : ""}`} onClick={() => patch(s, { status: NEXT[s.status] })}>
                      <Icon name={s.status === "done" ? "check" : "minus"} />
                    </button>
                    {edit
                      ? <input defaultValue={s.title} aria-label="Nom de l'étape" maxLength={80} onBlur={(e) => { const t = e.target.value.trim(); if (t && t !== s.title) patch(s, { title: t }); else e.target.value = s.title; }} />
                      : <b style={{ flex: 1 }}>{s.title}</b>}
                    {edit && i > 0 && <button className="af-mini" aria-label="Monter" onClick={() => move(i, -1)}><span style={{ display: "flex", transform: "rotate(90deg)" }}><Icon name="back" /></span></button>}
                    {edit && <button className="af-mini" aria-label="Supprimer" onClick={() => remove(s)}><Icon name="trash" /></button>}
                  </div>
                ))}
              </div>
            )}
            {steps.length === 0 && (
              <div className="af-empty"><b>Aucune étape</b>{edit ? "Ajoutez vos étapes, ou partez des étapes habituelles et modifiez-les." : "Les étapes du chantier apparaîtront ici."}</div>
            )}
            {edit && steps.length === 0 && <Btn type="button" onClick={() => add(SUGGEST[p.kind] || SUGGEST.neuf)}>Partir des étapes habituelles</Btn>}
            {edit && (
              <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) add([title]); }} style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
                <div style={{ flex: 1 }}><Field label="Nouvelle étape" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Clôture" /></div>
                <button className="af-round" style={{ width: 60, height: 60, borderRadius: 16, background: "var(--af-amber)", color: "var(--af-on-amber)" }} aria-label="Ajouter l'étape" disabled={!title.trim()}><Icon name="plus" /></button>
              </form>
            )}
          </>
        );
      }}
    </TabScreen>
  );
}
