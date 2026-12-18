import { useEffect, useRef, useState } from "react";
import { IonActionSheet, IonFooter, useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { useSession } from "../session";
import { LABEL, dayFr, initials, timeFr } from "../format";
import { Back, Icon, Screen, Spinner, useToast } from "../ui";

// Une discussion (avec une personne, ou « Tout le chantier ») : messages, photos et vidéos du chantier, documents,
// notes vocales. Zone de saisie comme sur WhatsApp : « + » (Photo, Fichier), le texte, puis le micro ou Envoyer.
//   - Photo : la personne sur place envoie photos et vidéos du chantier ; les autres, une photo (d'un plan…) en document.
//   - Fichier : tout le monde (PDF, photo, Word, Excel) : plans, documents à signer.
// Rafraîchie toutes les 5 secondes tant qu'elle est ouverte.
const ROLE = { owner: "Propriétaire", viewer: "Suit le chantier" };
const MAX_REC_S = 300;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`);

function Attachment({ m, onLoad }) {
  const f = m.file;
  if (!f) return null;
  if (m.kind === "audio") return <audio className="af-audio" controls preload="metadata" src={f.url} />;
  if (m.kind === "video") return <video className="af-media" controls playsInline preload="metadata" src={f.url} onLoadedMetadata={onLoad} />;
  if (f.type.startsWith("image/") && f.type !== "image/heic") {
    return <a href={f.url} target="_blank" rel="noopener"><img className="af-media" src={f.url} alt={f.name || "Photo"} onLoad={onLoad} /></a>;
  }
  return (
    <a className="af-filecard" href={f.url} target="_blank" rel="noopener">
      <Icon name="file" size={26} />
      <span><b>{f.name || (f.type === "application/pdf" ? "Document PDF" : "Document")}</b><small>{f.type === "application/pdf" ? "PDF" : f.type.startsWith("image/") ? "Photo" : "Document"} · {size(f.size)}</small></span>
    </a>
  );
}

export default function Discussion() {
  const { id, peer } = useParams();
  const { user } = useSession();
  const router = useIonRouter();
  const toast = useToast();
  const content = useRef(null);
  const photoInput = useRef(null);
  const fileInput = useRef(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState("");
  const [menu, setMenu] = useState(false);
  const [rec, setRec] = useState(null); // { secs } pendant l'enregistrement d'une note vocale
  const recRef = useRef(null);

  const { data, setData, error } = useLoad(async () => {
    const [r, c] = await Promise.all([api(`/projects/${id}/messages?with=${peer}`), api(`/projects/${id}/conversations`)]);
    api(`/projects/${id}/messages/read`, { method: "POST", body: { with: peer } }).catch(() => {});
    return { ...r, role: c.my_role, group: c.conversations.find((x) => x.id === "groupe") };
  }, [id, peer], { every: 5000 });
  const count = data?.messages.length || 0;
  // Toujours sur le dernier message, y compris quand une photo finit de se charger (elle agrandit la discussion).
  const bottom = (ms = 0) => content.current?.scrollToBottom(ms);
  useEffect(() => { bottom(count ? 200 : 0); }, [count, sending]); // eslint-disable-line react-hooks/exhaustive-deps
  // Clavier qui s'ouvre : les derniers messages restent visibles juste au-dessus de la zone de saisie.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const keep = () => setTimeout(() => bottom(150), 50);
    vv.addEventListener("resize", keep);
    return () => vv.removeEventListener("resize", keep);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopRec(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  const onsite = data?.role === "onsite";
  const add = (m) => setData((d) => ({ ...d, messages: [...(d?.messages || []), m] }));

  async function send(kind = "text") {
    if (kind === "text" && !text.trim()) return;
    setBusy(true);
    try {
      const r = await api(`/projects/${id}/messages`, { method: "POST", body: { with: peer, kind, body: kind === "text" ? text : undefined } });
      add(r.message);
      if (kind === "text") setText("");
    } catch (e) { toast(e.message); }
    finally { setBusy(false); }
  }

  async function upload(kind, blob, name, duration) {
    const form = new FormData();
    form.append("kind", kind);
    form.append("with", peer);
    if (duration) form.append("duration", String(Math.round(duration)));
    form.append("file", blob, name);
    setSending({ photo: "Envoi de la photo…", video: "Envoi de la vidéo…", file: "Envoi du document…", audio: "Envoi de la note vocale…" }[kind]);
    try { add((await api(`/projects/${id}/messages/media`, { method: "POST", form })).message); }
    catch (e) { toast(e.message); }
    finally { setSending(""); }
  }
  function picked(e, how) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 100 * 1048576) return toast("Le fichier dépasse 100 Mo.");
    const kind = how === "file" ? "file" : !onsite ? "file" : f.type.startsWith("video/") ? "video" : "photo";
    upload(kind, f, f.name);
  }

  // Note vocale : on touche le micro, on parle, puis Envoyer (ou la corbeille pour annuler).
  async function startRec() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("Les notes vocales ne sont pas possibles sur ce navigateur.");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return toast("Autorisez le micro pour envoyer une note vocale (réglages du téléphone › Archfield › Micro)."); }
    const type = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t));
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    mr.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
    const started = Date.now();
    const timer = setInterval(() => {
      const secs = (Date.now() - started) / 1000;
      setRec({ secs });
      if (secs >= MAX_REC_S) stopRec(true);
    }, 250);
    recRef.current = { mr, stream, chunks, started, timer };
    mr.start(250);
    setRec({ secs: 0 });
  }
  function stopRec(keep) {
    const r = recRef.current;
    if (!r) return;
    recRef.current = null;
    clearInterval(r.timer);
    setRec(null);
    r.mr.onstop = () => {
      r.stream.getTracks().forEach((t) => t.stop());
      const secs = (Date.now() - r.started) / 1000;
      if (!keep) return;
      if (secs < 1) return toast("Note trop courte : touchez le micro, parlez, puis Envoyer.");
      const mime = r.mr.mimeType || "audio/webm";
      upload("audio", new Blob(r.chunks, { type: mime }), mime.includes("mp4") ? "note-vocale.m4a" : "note-vocale.webm", secs);
    };
    if (r.mr.state !== "inactive") r.mr.stop(); else r.mr.onstop();
  }

  const who = data?.peer;
  const [first, last] = (who?.name || "").split(" ");
  const title = who ? who.name : "Tout le chantier";
  const subtitle = who ? (LABEL[who.label] || ROLE[who.role] || "") : data?.group ? `${data.group.members} personnes` : "";
  // Demande de vidéo : à la personne sur place, depuis la discussion avec elle.
  const canAskVideo = data && !onsite && who?.role === "onsite";

  const composer = (
    <IonFooter className="ion-no-border"><div className="af-composer">
      {rec ? (
        <>
          <button className="af-round ghost" aria-label="Annuler la note vocale" onClick={() => stopRec(false)}><Icon name="trash" /></button>
          <div className="af-recording" role="status"><i /> Enregistrement… {fmt(rec.secs)}</div>
          <button className="af-round" aria-label="Envoyer la note vocale" onClick={() => stopRec(true)}><Icon name="send" /></button>
        </>
      ) : (
        <>
          <button className="af-round ghost" aria-label="Joindre une photo ou un fichier" disabled={!!sending} onClick={() => setMenu(true)}><Icon name="plus" /></button>
          <textarea rows={1} value={text} placeholder="Message" aria-label="Message" maxLength={4000}
            name="af-message" autoComplete="off" autoCorrect="on" spellCheck enterKeyHint="send"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }} />
          {text.trim()
            ? <button className="af-round" aria-label="Envoyer" disabled={busy} onClick={() => send()}><Icon name="send" /></button>
            : <button className="af-round" aria-label="Enregistrer une note vocale" disabled={!!sending} onClick={startRec}><Icon name="mic" /></button>}
        </>
      )}
      <input ref={photoInput} type="file" hidden accept={onsite ? "image/*,video/*" : "image/*"} onChange={(e) => picked(e, "photo")} />
      <input ref={fileInput} type="file" hidden accept="application/pdf,image/*,.pdf,.docx,.xlsx" onChange={(e) => picked(e, "file")} />
      <IonActionSheet isOpen={menu} onDidDismiss={() => setMenu(false)} header="Joindre"
        buttons={[
          { text: onsite ? "Photo ou vidéo" : "Photo (plan, document…)", handler: () => photoInput.current?.click() },
          { text: "Fichier (PDF, Word, Excel…)", handler: () => fileInput.current?.click() },
          { text: "Annuler", role: "cancel" }
        ]} />
    </div></IonFooter>
  );

  let lastDay = "";
  return (
    <Screen className="af-chat" after={composer} contentRef={content}>
      <Back fallback={`/chantier/${id}/echanges`}>
        <button type="button" className="af-chat-head" disabled={!who} aria-label={who ? `Profil de ${title}` : undefined} onClick={() => who && router.push(`/profil/${peer}`)}>
          <span className="af-avatar">{who ? initials(first, last) : <Icon name="people" size={22} />}</span>
          <span><b>{title}</b>{subtitle && <small>{subtitle}</small>}</span>
        </button>
      </Back>
      {canAskVideo && (
        <button className="af-chip" disabled={busy} onClick={() => send("video_request")}><Icon name="video" size={18} /> Demander une vidéo du chantier</button>
      )}
      {!data ? (error ? <p className="af-error">{error}</p> : <Spinner />) : (
        <div className="af-chat">
          {data.messages.length === 0 && !sending && (
            <div className="af-empty"><b>Aucun message</b>{who ? `Écrivez à ${first}, envoyez un plan, un document ou une note vocale.` : "Ce que vous écrivez ici, tout le chantier le voit."}</div>
          )}
          {data.messages.map((m) => {
            const day = new Date(m.created_at).toDateString();
            const sep = day !== lastDay ? (lastDay = day, <div key={"d" + m.id} className="af-day">{dayFr(m.created_at).replace(/^le /, "")}</div>) : null;
            const me = m.author?.id === user.id;
            const media = m.kind === "photo" || m.kind === "video" || (m.kind === "file" && m.file?.type.startsWith("image/"));
            return [sep, (
              <div key={m.id} className={"af-bubble" + (me ? " me" : "") + (m.kind === "video_request" ? " video" : "") + (media ? " media" : "")}>
                {!me && !who && <span className="who">{m.author?.name.split(" ")[0] || "Compte supprimé"}</span>}
                {m.kind === "video_request" && <b style={{ display: "flex", alignItems: "center", gap: 6 }}><Icon name="video" size={16} /> Demande de vidéo</b>}
                <Attachment m={m} onLoad={() => bottom(0)} />
                {m.body && m.kind !== "audio" && <span className="txt">{m.body}</span>}
                <small>{timeFr(m.created_at)}</small>
              </div>
            )];
          })}
          {sending && <div className="af-bubble me sending">{sending}</div>}
        </div>
      )}
    </Screen>
  );
}
