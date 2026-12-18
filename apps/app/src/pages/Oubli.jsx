import { useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";
import { nextPath } from "../nav";
import { strength } from "../format";
import CodeInput from "../components/CodeInput";
import { Back, Btn, Field, PasswordField, Screen } from "../ui";

export default function Oubli() {
  const router = useIonRouter();
  const { search } = useLocation();
  const next = nextPath(search);
  const { setUser } = useSession();
  const [login, setLogin] = useState("");
  const [sent, setSent] = useState(false);
  const [testCode, setTestCode] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const r = await api("/auth/code/send", { method: "POST", body: { login, purpose: "reset" } });
      setSent(true); setTestCode(r.test_code || "");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function reset(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const r = await api("/auth/password/reset", { method: "POST", body: { login, code, password } });
      setUser(r.user);
      router.push(next, "root", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Screen auth>
      <Back fallback="/connexion" />
      <h1 className="af-title">Mot de passe oublié</h1>
      {!sent ? (
        <form onSubmit={send} style={{ display: "contents" }}>
          <p className="af-lead">Nous vous envoyons un code pour choisir un nouveau mot de passe.</p>
          <Field label="E-mail ou téléphone" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="off" required />
          {error && <p className="af-error" role="alert">{error}</p>}
          <Btn busy={busy}>Recevoir un code</Btn>
        </form>
      ) : (
        <form onSubmit={reset} style={{ display: "contents" }}>
          <p className="af-lead">Si un compte existe pour « {login} », un code vient de partir. Il est valable 10 minutes.</p>
          <CodeInput value={code} onChange={setCode} autoFocus />
          {testCode && <p className="af-small">Code de test : <b style={{ color: "var(--af-amber)" }}>{testCode}</b></p>}
          <PasswordField label="Nouveau mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
          {password && <p className="af-small" style={{ margin: 0 }}>{strength(password).text}</p>}
          {error && <p className="af-error" role="alert">{error}</p>}
          <Btn busy={busy} disabled={code.length !== 6 || strength(password).n < 2}>Changer le mot de passe</Btn>
          <p className="af-small">Vos autres appareils seront déconnectés.</p>
        </form>
      )}
    </Screen>
  );
}
