import { useEffect, useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useLocation, useParams } from "react-router-dom";
import { api } from "../api";
import { COUNTRIES, fullPhone, prettyPhone } from "../phone";
import { initials } from "../format";
import PhoneField from "../components/PhoneField";
import { Back, Btn, Field, Icon, Note, Screen, useToast } from "../ui";

export default function Inviter() {
  const { id } = useParams();
  const { search } = useLocation();
  const first = new URLSearchParams(search).get("premier") === "1";
  const router = useIonRouter();
  const toast = useToast();
  const [project, setProject] = useState(null);
  const [f, setF] = useState({ first_name: "", phone: "", label: "chef" });
  const [country, setCountry] = useState("BJ");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(null);

  useEffect(() => { api(`/projects/${id}`).then((r) => setProject(r.project)).catch((e) => setError(e.message)); }, [id]);

  async function create(channel) {
    if (!f.first_name.trim()) return setError("Indiquez son prénom.");
    setBusy(true); setError("");
    try {
      const dial = COUNTRIES.find((c) => c[0] === country)[1];
      const r = await api(`/projects/${id}/invitations`, { method: "POST", body: { first_name: f.first_name, phone: fullPhone(dial, f.phone) || null, label: f.label } });
      setSent(r);
      share(r, channel);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  function share(r, channel) {
    if (channel === "whatsapp") {
      const w = window.open(r.share.whatsapp, "_blank");
      if (w) w.opener = null; else window.location.href = r.share.whatsapp; // fenêtre bloquée : on ouvre WhatsApp ici
    }
    else if (channel === "sms") window.location.href = r.share.sms;
    else navigator.clipboard?.writeText(r.link).then(() => toast("Lien copié. Collez-le dans un message."), () => toast(r.link));
  }
  const home = () => router.push(`/chantier/${id}`, "root", "replace");

  if (sent) {
    const inv = sent.invitation;
    return (
      <Screen>
        <div className="af-top" />
        <h1 className="af-title">Invitation envoyée à {inv.first_name}</h1>
        <p className="af-lead">Son lien ouvre l'application et l'amène droit sur {project?.name || "votre chantier"}. Le lien reste valable 14 jours.</p>
        <div className="af-card">
          <div className="af-person">
            <span className="af-avatar">{initials(inv.first_name)}</span>
            <div><b>{inv.first_name} · {inv.label === "proche" ? "un proche" : "chef de chantier"}</b><small>{inv.phone ? prettyPhone(inv.phone) : "Sans numéro"}</small></div>
            <span className="af-tag grey">En attente</span>
          </div>
          <div className="af-actions">
            <button className="af-btn ghost sm" onClick={() => share(sent, "whatsapp")}><Icon name="whatsapp" size={18} /> Renvoyer</button>
            <button className="af-btn ghost sm" onClick={() => share(sent, "copy")}><Icon name="link" size={18} /> Copier le lien</button>
          </div>
        </div>
        <div className="af-spacer" />
        <button className="af-btn" onClick={home}>Aller à mon chantier</button>
        <button className="af-btn ghost" onClick={() => { setSent(null); setF({ first_name: "", phone: "", label: "chef" }); }}>Inviter quelqu'un d'autre</button>
      </Screen>
    );
  }

  return (
    <Screen>
      <Back fallback={`/chantier/${id}`}>{project && <span className="af-eyebrow">{project.name}</span>}</Back>
      <h1 className="af-title">Qui suit le chantier sur place ?</h1>
      <p className="af-lead">Un chef de chantier, ou un proche de confiance qui suit les travaux pour vous. Il publiera rapports, devis et factures.</p>
      <Field label="Son prénom" value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} autoCapitalize="words" maxLength={60} />
      <PhoneField label="Son téléphone · pour WhatsApp ou SMS" country={country} setCountry={setCountry} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      <div className="af-small" style={{ fontWeight: 700, marginTop: 6 }}>C'est</div>
      <div className="af-chips" role="radiogroup">
        <button type="button" role="radio" aria-checked={f.label === "chef"} className={"af-chip" + (f.label === "chef" ? " on" : "")} onClick={() => setF({ ...f, label: "chef" })}>Chef de chantier</button>
        <button type="button" role="radio" aria-checked={f.label === "proche"} className={"af-chip" + (f.label === "proche" ? " on" : "")} onClick={() => setF({ ...f, label: "proche" })}>Un proche (famille, ami)</button>
      </div>
      <Note>Vous gardez la main : vous approuvez les devis, et pouvez changer de personne ou retirer l'accès à tout moment.</Note>
      {error && <p className="af-error" role="alert">{error}</p>}
      <div className="af-spacer" />
      <Btn type="button" busy={busy} onClick={() => create("whatsapp")}><Icon name="whatsapp" size={20} /> Inviter par WhatsApp</Btn>
      <div className="af-actions">
        <button className="af-btn ghost sm" disabled={busy} onClick={() => create("sms")}><Icon name="sms" size={18} /> Par SMS</button>
        <button className="af-btn ghost sm" disabled={busy} onClick={() => create("copy")}><Icon name="link" size={18} /> Copier le lien</button>
      </div>
      {first && <button className="af-link muted" onClick={home}>Plus tard</button>}
    </Screen>
  );
}
