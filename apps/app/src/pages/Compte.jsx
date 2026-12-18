import { useState } from "react";
import { IonModal, useIonRouter } from "@ionic/react";
import { api } from "../api";
import { useSession } from "../session";
import { initials } from "../format";
import { prettyPhone } from "../phone";
import { Back, Icon, PasswordField, Screen, useToast } from "../ui";

export default function Compte() {
  const router = useIonRouter();
  const toast = useToast();
  const { user, logout, setUser } = useSession();
  const [del, setDel] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function out() { await logout(); router.push("/bienvenue", "root", "replace"); }
  async function verify() {
    try {
      const r = await api("/auth/verify/send", { method: "POST" });
      const q = new URLSearchParams({ mode: "verify", to: user.phone || user.email, suite: "/compte" });
      if (r.test_code) q.set("t", r.test_code);
      router.push("/code?" + q);
    } catch (e) { toast(e.message); }
  }
  async function testPush() {
    try { await api("/devices/test", { method: "POST" }); toast("Notification envoyée : elle doit arriver dans quelques secondes."); }
    catch (e) { toast(e.message); }
  }
  async function destroy(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api("/me", { method: "DELETE", body: { password } });
      setDel(false); setUser(null);
      router.push("/bienvenue", "root", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Screen>
      <Back fallback="/accueil" />
      <div className="af-person" style={{ margin: "8px 0 12px" }}>
        <span className="af-avatar lg">{initials(user.first_name, user.last_name)}</span>
        <div><b style={{ fontSize: 24 }}>{user.first_name} {user.last_name}</b><small>Compte créé le {new Date(user.created_at).toLocaleDateString("fr-FR")}</small></div>
      </div>
      <div className="af-list">
        <div className="af-li" style={{ cursor: "default" }}><div><b>E-mail</b><small>{user.email || "—"}</small></div></div>
        <div className="af-li" style={{ cursor: "default" }}>
          <div><b>Téléphone</b><small>{user.phone ? prettyPhone(user.phone) : "—"}</small></div>
          {user.phone && (user.phone_verified ? <span className="af-tag green">Confirmé</span> : <button className="af-link" onClick={verify}>Confirmer</button>)}
        </div>
      </div>
      <div className="af-list" style={{ marginTop: 10 }}>
        <button className="af-li" onClick={testPush}><div><b>Tester les notifications</b><small>Envoie une notification à vos téléphones</small></div><Icon name="chev" className="chev" /></button>
        <button className="af-li" onClick={() => router.push("/confidentialite")}><div><b>Confidentialité</b></div><Icon name="chev" className="chev" /></button>
        <button className="af-li" onClick={() => router.push("/conditions")}><div><b>Conditions d'utilisation</b></div><Icon name="chev" className="chev" /></button>
      </div>
      <div className="af-spacer" />
      <button className="af-btn ghost" onClick={out}><Icon name="logout" size={20} /> Se déconnecter</button>
      <p className="af-small af-center">
        <button className="af-link" onClick={() => router.push("/conditions")}>Conditions d'utilisation</button> · <button className="af-link" onClick={() => router.push("/confidentialite")}>Confidentialité</button>
      </p>
      <button className="af-link muted" style={{ color: "var(--af-red)" }} onClick={() => setDel(true)}>Supprimer mon compte</button>

      <IonModal isOpen={del} onDidDismiss={() => { setDel(false); setPassword(""); setError(""); }} initialBreakpoint={1} breakpoints={[0, 1]} className="af-sheet">
        <form className="af-sheet-body" onSubmit={destroy}>
          <h2>Supprimer votre compte ?</h2>
          <ul>
            <li>Vos chantiers et tout ce qu'ils contiennent sont supprimés définitivement.</li>
            <li>Les personnes qui les suivaient perdent l'accès.</li>
            <li>Les chantiers que vous suiviez pour d'autres restent à leurs propriétaires.</li>
          </ul>
          <PasswordField label="Votre mot de passe, pour confirmer" value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="af-error" role="alert">{error}</p>}
          <button className="af-btn danger" disabled={busy || !password}>Supprimer définitivement</button>
          <button type="button" className="af-btn ghost" onClick={() => setDel(false)}>Annuler</button>
        </form>
      </IonModal>
    </Screen>
  );
}
