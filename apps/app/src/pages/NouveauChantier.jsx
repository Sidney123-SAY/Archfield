import { useState } from "react";
import { useIonRouter } from "@ionic/react";
import { api } from "../api";
import { useSession } from "../session";
import { Back, Btn, Field, Screen } from "../ui";

const KINDS = [["neuf", "Maison neuve"], ["renovation", "Rénovation"], ["extension", "Extension"]];
const PLACES = [["BJ", "Bénin", "XOF"], ["TG", "Togo", "XOF"], ["CI", "Côte d'Ivoire", "XOF"], ["SN", "Sénégal", "XOF"], ["BF", "Burkina Faso", "XOF"],
  ["ML", "Mali", "XOF"], ["NE", "Niger", "XOF"], ["CM", "Cameroun", "XAF"], ["GA", "Gabon", "XAF"], ["CG", "Congo", "XAF"], ["CD", "RD Congo", "USD"],
  ["GN", "Guinée", "GNF"], ["GH", "Ghana", "GHS"], ["NG", "Nigeria", "NGN"], ["FR", "France", "EUR"]];

export default function NouveauChantier() {
  const router = useIonRouter();
  const { user } = useSession();
  const [f, setF] = useState({ name: "", city: "", country: "BJ", kind: "neuf", budget: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const currency = PLACES.find((p) => p[0] === f.country)?.[2] || "XOF";

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const budget = f.budget.replace(/\D/g, "");
      const r = await api("/projects", { method: "POST", body: { ...f, budget: budget ? Number(budget) : null, currency } });
      router.push(`/chantier/${r.project.id}/inviter?premier=1`, "forward", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const budgetShown = f.budget ? new Intl.NumberFormat("fr-FR").format(Number(f.budget.replace(/\D/g, "")) || 0) : "";

  return (
    <Screen>
      <Back fallback="/accueil" />
      {user && <div className="af-eyebrow">Bienvenue {user.first_name}</div>}
      <h1 className="af-title">Votre chantier</h1>
      <form onSubmit={submit} style={{ display: "contents" }}>
        <Field label="Nom du chantier" placeholder="Villa Awa" value={f.name} onChange={set("name")} maxLength={80} required />
        <div className="af-grid2">
          <Field label="Ville" placeholder="Cotonou" value={f.city} onChange={set("city")} maxLength={80} />
          <Field label="Pays">
            <select value={f.country} onChange={set("country")}>{PLACES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          </Field>
        </div>
        <div className="af-small" style={{ fontWeight: 700, marginTop: 6 }}>Type de travaux</div>
        <div className="af-chips" role="radiogroup">
          {KINDS.map(([k, label]) => (
            <button type="button" key={k} role="radio" aria-checked={f.kind === k} className={"af-chip" + (f.kind === k ? " on" : "")} onClick={() => setF({ ...f, kind: k })}>{label}</button>
          ))}
        </div>
        <Field label={`Budget prévu · facultatif (${currency === "XOF" || currency === "XAF" ? "FCFA" : currency})`} inputMode="numeric" value={budgetShown}
          onChange={(e) => setF({ ...f, budget: e.target.value.replace(/\D/g, "").slice(0, 13) })} placeholder="45 000 000" />
        <p className="af-small" style={{ margin: 0 }}>Le budget sert à vous prévenir si les devis approuvés le dépassent. Vous pourrez le changer.</p>
        {error && <p className="af-error" role="alert">{error}</p>}
        <div className="af-spacer" />
        <Btn busy={busy} disabled={!f.name.trim()}>Continuer</Btn>
      </form>
    </Screen>
  );
}
