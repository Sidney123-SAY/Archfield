import { useEffect, useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";
import { KIND, initials } from "../format";
import Poster from "../components/Poster";
import { Btn, Field, Logo, Spinner, Screen, Back } from "../ui";

const DOES = [
  ["Le rapport du jour", "Photos, avancement, ouvriers : une minute"],
  ["Devis et factures", "{who} les approuve depuis son téléphone"],
  ["Échanges avec {who}", "Questions, demandes de vidéo, tout au même endroit"]
];

// Sans jeton : la personne colle le lien reçu.
function PasteLink() {
  const router = useIonRouter();
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  function go(e) {
    e.preventDefault();
    const m = link.trim().match(/(?:\/i\/|\/invitation\/)?([A-Za-z0-9_-]{30,})\s*$/);
    if (!m) return setError("Ce lien ne ressemble pas à une invitation Archfield.");
    router.push(`/invitation/${m[1]}`, "forward", "replace");
  }
  return (
    <Screen auth>
      <Back fallback="/bienvenue" />
      <h1 className="af-title">Votre invitation</h1>
      <p className="af-lead">Ouvrez le lien reçu par WhatsApp ou SMS : il vous amène directement ici. Vous pouvez aussi le coller ci-dessous.</p>
      <form onSubmit={go} style={{ display: "contents" }}>
        <Field label="Lien d'invitation" value={link} onChange={(e) => setLink(e.target.value)} autoCapitalize="off" inputMode="url" />
        {error && <p className="af-error" role="alert">{error}</p>}
        <Btn disabled={!link.trim()}>Continuer</Btn>
      </form>
    </Screen>
  );
}

export default function Invitation() {
  const { token } = useParams();
  if (!token) return <PasteLink />;
  return <InvitationToken token={token} />;
}

function InvitationToken({ token }) {
  const router = useIonRouter();
  const { user } = useSession();
  const [inv, setInv] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(`/invitations/${token}`).then(setInv, (e) => setError(e.message)); }, [token]);

  const here = `/invitation/${token}`;
  async function accept() {
    if (!user) return router.push(`/inscription?suite=${encodeURIComponent(here)}`);
    setBusy(true); setError("");
    try {
      const r = await api(`/invitations/${token}/accept`, { method: "POST" });
      router.push(`/chantier/${r.project_id}`, "root", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (!inv && !error) return <Screen auth><Spinner /></Screen>;
  if (!inv || inv.status !== "pending") {
    const why = inv?.status === "accepted" ? "Cette invitation a déjà été utilisée." : inv?.status === "revoked" ? "Cette invitation a été annulée." : inv?.status === "expired" ? "Cette invitation a expiré." : error;
    return (
      <Screen auth>
        <div className="af-top" />
        <h1 className="af-title">Invitation indisponible</h1>
        <p className="af-lead">{why} Demandez à la personne qui vous a invité de vous renvoyer un lien.</p>
        <div className="af-spacer" />
        <button className="af-btn ghost" onClick={() => router.push(user ? "/accueil" : "/bienvenue", "root", "replace")}>{user ? "Mes chantiers" : "Retour à l'accueil"}</button>
      </Screen>
    );
  }
  const who = inv.inviter.split(" ")[0];
  const [first, last] = inv.inviter.split(" ");
  return (
    <Screen auth>
      <div className="af-eyebrow" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}><Logo size={24} /><span style={{ color: "var(--af-text)", fontWeight: 800, fontSize: 17, letterSpacing: "-.02em" }}>Archfield</span></div>
      <Poster style={{ minHeight: 300 }}>
        <span className="af-avatar lg" style={{ marginBottom: 12 }}>{initials(first, last)}</span>
        <div className="af-eyebrow" style={{ color: "#E5E5EA" }}>{inv.inviter} vous invite</div>
        <h2 style={{ margin: "4px 0", fontSize: 38, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>{inv.project.name}</h2>
        <p style={{ margin: 0, color: "#D1D1D6" }}>{[inv.project.city, KIND[inv.project.kind]].filter(Boolean).join(" · ")} · pour suivre le chantier{inv.label === "proche" ? " en tant que proche" : ""}</p>
      </Poster>
      <div className="af-section">Ce que vous ferez pour {who}</div>
      <div className="af-list">
        {DOES.map(([t, s]) => <div className="af-li" key={t} style={{ cursor: "default" }}><div><b>{t.replace("{who}", who)}</b><small>{s.replace("{who}", who)}</small></div></div>)}
      </div>
      <p className="af-small">Vous avez déjà des chantiers sur Archfield ? Celui-ci s'ajoute à votre liste.</p>
      {error && <p className="af-error" role="alert">{error}</p>}
      <div className="af-spacer" />
      <Btn type="button" busy={busy} onClick={accept}>{user ? "Accepter l'invitation" : "Accepter et créer mon compte"}</Btn>
      {!user && <button className="af-btn ghost" onClick={() => router.push(`/connexion?suite=${encodeURIComponent(here)}`)}>J'ai déjà un compte</button>}
      {user && <p className="af-small af-center">Connecté en tant que {user.first_name} {user.last_name}.</p>}
    </Screen>
  );
}
