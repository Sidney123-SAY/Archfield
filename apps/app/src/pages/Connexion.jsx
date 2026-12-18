import { useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";
import { nextPath, withNext } from "../nav";
import { Back, Btn, Field, PasswordField, Screen } from "../ui";

export default function Connexion() {
  const router = useIonRouter();
  const { search } = useLocation();
  const { setUser } = useSession();
  const next = nextPath(search);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const r = await api("/auth/login", { method: "POST", body: { login, password } });
      setUser(r.user);
      router.push(next, "root", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  // Connexion par code : le code part sur le téléphone (ou l'e-mail) du compte.
  async function byCode() {
    if (!login.trim()) return setError("Indiquez d'abord votre e-mail ou votre téléphone.");
    setBusy(true); setError("");
    try {
      const r = await api("/auth/code/send", { method: "POST", body: { login, purpose: "login" } });
      router.push(`/code?mode=login&login=${encodeURIComponent(login)}${r.test_code ? "&t=" + r.test_code : ""}&suite=${encodeURIComponent(next)}`);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Screen auth>
      <Back fallback="/bienvenue" />
      <h1 className="af-title">Bon retour</h1>
      <p className="af-lead">Connectez-vous pour retrouver vos chantiers.</p>
      <form onSubmit={submit} style={{ display: "contents" }}>
        <Field label="E-mail ou téléphone" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" inputMode="email" autoCapitalize="off" required />
        <PasswordField value={password} onChange={(e) => setPassword(e.target.value)} required />
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: -4 }}>
          <button type="button" className="af-link" onClick={() => router.push(withNext("/oubli", next === "/accueil" ? "" : next))}>Mot de passe oublié ?</button>
        </div>
        {error && <p className="af-error" role="alert">{error}</p>}
        <Btn busy={busy}>Se connecter</Btn>
      </form>
      <div className="af-or">ou</div>
      <button type="button" className="af-btn ghost" onClick={byCode} disabled={busy}>Recevoir un code par SMS à la place</button>
      <div className="af-spacer" />
      <p className="af-small af-center">Pas encore de compte ? <button className="af-link" onClick={() => router.push(withNext("/inscription", next === "/accueil" ? "" : next))}>Créer un compte</button></p>
    </Screen>
  );
}
