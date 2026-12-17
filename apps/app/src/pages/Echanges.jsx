import { useEffect, useRef, useState } from "react";
import { IonFooter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { useSession } from "../session";
import { dayFr, timeFr } from "../format";
import TabScreen from "../components/TabScreen";
import { Icon, Spinner, useToast } from "../ui";

// Échanges du chantier : messages et demandes de vidéo. Rafraîchi toutes les 8 secondes tant que l'écran est ouvert.
// Pas de barre d'onglets ici : la zone de saisie prend sa place, comme dans la maquette.
export default function Echanges() {
  const { id } = useParams();
  const { user } = useSession();
  const toast = useToast();
  const content = useRef(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, setData } = useLoad(async () => {
    const r = await api(`/projects/${id}/messages`);
    api(`/projects/${id}/messages/read`, { method: "POST" }).catch(() => {});
    return r;
  }, [id], { every: 8000 });
  const count = data?.messages.length || 0;
  useEffect(() => { content.current?.scrollToBottom(count ? 200 : 0); }, [count]);

  async function send(kind = "text") {
    if (kind === "text" && !text.trim()) return;
    setBusy(true);
    try {
      const r = await api(`/projects/${id}/messages`, { method: "POST", body: { kind, body: kind === "text" ? text : undefined } });
      setData((d) => ({ messages: [...(d?.messages || []), r.message] }));
      if (kind === "text") setText("");
    } catch (e) { toast(e.message); }
    finally { setBusy(false); }
  }

  const composer = (
    <IonFooter className="ion-no-border"><div className="af-composer">
      <button className="af-round ghost" aria-label="Demander une vidéo du chantier" title="Demander une vidéo" disabled={busy} onClick={() => send("video_request")}><Icon name="video" /></button>
      <textarea rows={1} value={text} placeholder="Écrire un message" aria-label="Message" maxLength={4000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }} />
      <button className="af-round" aria-label="Envoyer" disabled={busy || !text.trim()} onClick={() => send()}><Icon name="send" /></button>
    </div></IonFooter>
  );

  let lastDay = "";
  return (
    <TabScreen tab="echanges" title="Échanges" after={composer} contentRef={content}>
      {() => !data ? <Spinner /> : data.messages.length === 0 ? (
        <div className="af-empty"><b>Aucun message</b>Questions, demandes de vidéo, précisions sur un devis : tout se dit ici, et reste avec le chantier.</div>
      ) : (
        <div className="af-chat">
          {data.messages.map((m) => {
            const day = new Date(m.created_at).toDateString();
            const sep = day !== lastDay ? (lastDay = day, <div key={"d" + m.id} className="af-day">{dayFr(m.created_at).replace(/^le /, "")}</div>) : null;
            const me = m.author?.id === user.id;
            return [sep, (
              <div key={m.id} className={"af-bubble" + (me ? " me" : "") + (m.kind === "video_request" ? " video" : "")}>
                {!me && <span className="who">{m.author?.name.split(" ")[0] || "Compte supprimé"}</span>}
                {m.kind === "video_request" && <b style={{ display: "flex", alignItems: "center", gap: 6 }}><Icon name="video" size={16} /> Demande de vidéo</b>}
                {m.body}
                <small>{timeFr(m.created_at)}</small>
              </div>
            )];
          })}
        </div>
      )}
    </TabScreen>
  );
}
