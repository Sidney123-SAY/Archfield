import { useState } from "react";
import { useIonRouter } from "@ionic/react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";
import { nextPath, withNext } from "../nav";
import { COUNTRIES, fullPhone } from "../phone";
import { strength } from "../format";
import PhoneField from "../components/PhoneField";
import { Back, Btn, Field, Icon, PasswordField, Screen } from "../ui";

export default function Inscription() {
  const router = useIonRouter();
  const { search } = useLocation();
  const { setUser } = useSession();
  const next = nextPath(search);
  const [f, setF] = useState({ first_name: "", last_name: "", email: "", phone: "", password: "", password2: "" });
  const [country, setCountry] = useState("FR");
  const [ok, setOk] = useState(false);
  const [via, setVia] = useState("email"); // où recevoir le code de confirmation
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const s = strength(f.password);
  const same = f.password2 && f.password === f.password2;
  const canGo = f.first_name.trim() && f.last_name.trim() && f.email.trim() && f.phone.trim() && s.n >= 2 && same && ok;

  async function submit(e) {
    e.preventDefault();
    if (!canGo) return;
    setBusy(true); setError("");
    const dial = COUNTRIES.find((c) => c[0] === country)[1];
    try {
      const r = await api("/auth/register", {
        method: "POST",
        body: { first_name: f.first_name, last_name: f.last_name, email: f.email, phone: fullPhone(dial, f.phone), password: f.password, password_confirm: f.password2, verify_via: via }
      });
      setUser(r.user);
      const q = new URLSearchParams({ mode: "verify", to: r.verify?.to || r.user.phone || r.user.email, suite: next });
      if (r.verify?.test_code) q.set("t", r.verify.test_code);
      router.push("/code?" + q, "forward", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Screen auth>
      <Back fallback="/bienvenue" />
      <h1 className="af-title">Créer votre compte</h1>
      <form onSubmit={submit} style={{ display: "contents" }}>
        <div className="af-grid2">
          <Field label="Prénom" value={f.first_name} onChange={set("first_name")} autoComplete="given-name" autoCapitalize="words" required />
          <Field label="Nom" value={f.last_name} onChange={set("last_name")} autoComplete="family-name" autoCapitalize="words" required />
        </div>
        <Field label="E-mail" type="email" value={f.email} onChange={set("email")} autoComplete="email" autoCapitalize="off" required />
        <PhoneField country={country} setCountry={setCountry} value={f.phone} onChange={set("phone")} required />
        <PasswordField value={f.password} onChange={set("password")} autoComplete="new-password" required />
        {f.password && (
          <div className="af-bars" aria-live="polite">
            {[1, 2, 3].map((i) => <i key={i} className={i <= s.n ? "on" + s.n : ""} />)}
            <span>{s.text}</span>
          </div>
        )}
        <PasswordField label="Confirmer le mot de passe" value={f.password2} onChange={set("password2")} autoComplete="new-password" required
          after={f.password2 ? <span className={same ? "af-ok" : "af-error"} style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", margin: 0, marginRight: 34 }}>{same ? "✓ Identiques" : "Différents"}</span> : null} />
        <div>
          <p className="af-small" style={{ margin: "4px 0 6px" }}>Recevoir le code de confirmation par</p>
          <div className="af-seg" role="radiogroup" aria-label="Recevoir le code de confirmation par">
            {[["email", "E-mail"], ["sms", "SMS"]].map(([k, t]) => (
              <button key={k} type="button" role="radio" aria-checked={via === k} className={via === k ? "on" : ""} onClick={() => setVia(k)}>{t}</button>
            ))}
          </div>
        </div>
        <button type="button" className={"af-check" + (ok ? " on" : "")} onClick={() => setOk(!ok)} aria-pressed={ok}>
          <span className="box"><Icon name="check" /></span>
          <span>J'accepte les <a href={import.meta.env.BASE_URL + "conditions"} onClick={(e) => { e.preventDefault(); e.stopPropagation(); router.push("/conditions"); }}>conditions d'utilisation</a> et la <a href={import.meta.env.BASE_URL + "confidentialite"} onClick={(e) => { e.preventDefault(); e.stopPropagation(); router.push("/confidentialite"); }}>politique de confidentialité</a>.</span>
        </button>
        {error && <p className="af-error" role="alert">{error}</p>}
        <Btn busy={busy} disabled={!canGo}>Créer mon compte</Btn>
      </form>
      <p className="af-small af-center">Déjà un compte ? <button className="af-link" onClick={() => router.push(withNext("/connexion", next === "/accueil" ? "" : next))}>Se connecter</button></p>
    </Screen>
  );
}
