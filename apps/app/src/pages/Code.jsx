import { useEffect, useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";
import { nextPath } from "../nav";
import { prettyPhone } from "../phone";
import CodeInput from "../components/CodeInput";
import { Back, Btn, Screen, useToast } from "../ui";

// mode=verify : confirmer son téléphone après l'inscription. mode=login : se connecter avec un code.
export default function Code() {
  const router = useIonRouter();
  const { search } = useLocation();
  const q = new URLSearchParams(search);
  const mode = q.get("mode") === "login" ? "login" : "verify";
  const to = q.get("to") || q.get("login") || "";
  const next = nextPath(search);
  const { setUser } = useSession();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [testCode, setTestCode] = useState(q.get("t") || "");
  const [wait, setWait] = useState(45);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { const t = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000); return () => clearInterval(t); }, []);

  async function submit(e) {
    e?.preventDefault();
    if (code.length !== 6) return;
    setBusy(true); setError("");
    try {
      const r = mode === "login"
        ? await api("/auth/code/login", { method: "POST", body: { login: to, code } })
        : await api("/auth/verify", { method: "POST", body: { code } });
      setUser(r.user);
      router.push(next, "root", "replace");
    } catch (err) { setError(err.message); setCode(""); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (code.length === 6) submit(); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  async function resend() {
    setError("");
    try {
      const r = mode === "login"
        ? await api("/auth/code/send", { method: "POST", body: { login: to, purpose: "login" } })
        : await api("/auth/verify/send", { method: "POST" });
      setWait(r.wait || 45);
      if (r.test_code) setTestCode(r.test_code);
      toast("Nouveau code envoyé.");
    } catch (err) { setError(err.message); }
  }

  const sms = to.startsWith("+");
  return (
    <Screen auth>
      <Back fallback={mode === "login" ? "/connexion" : "/accueil"} />
      <h1 className="af-title">{sms ? "Le code reçu par SMS" : "Le code reçu par e-mail"}</h1>
      <p className="af-lead">Envoyé {sms ? "au " + prettyPhone(to) : "à " + to}.</p>
      <form onSubmit={submit} style={{ display: "contents" }}>
        <CodeInput value={code} onChange={setCode} autoFocus />
        {testCode && <p className="af-small">Code de test : <b style={{ color: "var(--af-amber)" }}>{testCode}</b> (aucun SMS n'est envoyé en développement).</p>}
        {error && <p className="af-error" role="alert">{error}</p>}
        <Btn busy={busy} disabled={code.length !== 6}>Continuer</Btn>
      </form>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button type="button" className="af-link muted" disabled={wait > 0} onClick={resend}>
          {wait > 0 ? `Renvoyer dans 0:${String(wait).padStart(2, "0")}` : "Renvoyer le code"}
        </button>
        {mode === "verify" && <button type="button" className="af-link muted" onClick={() => router.push(next, "root", "replace")}>Plus tard</button>}
      </div>
    </Screen>
  );
}
