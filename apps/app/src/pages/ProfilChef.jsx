import { useEffect, useState } from "react";
import { useIonRouter } from "@ionic/react";
import { api } from "../api";
import { useSession } from "../session";
import { SPECIALTY } from "../format";
import { Back, Btn, Field, Note, Screen, Spinner, useToast } from "../ui";

// Mon profil de chef de chantier : ce que je déclare. Les chiffres (chantiers, rapports, photos, avis) sont
// ajoutés par l'application.
export default function ProfilChef() {
  const router = useIonRouter();
  const toast = useToast();
  const { user } = useSession();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/me/profile").then((r) => setF({
      experience_years: r.profile?.experience_years ?? "", specialties: r.profile?.specialties || [], zone: r.profile?.zone || "", bio: r.profile?.bio || ""
    }), (e) => setError(e.message));
  }, []);

  const toggle = (k) => setF({ ...f, specialties: f.specialties.includes(k) ? f.specialties.filter((x) => x !== k) : [...f.specialties, k] });
  async function save(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api("/me/profile", { method: "PUT", body: { ...f, experience_years: f.experience_years === "" ? null : Number(f.experience_years) } });
      toast("Profil enregistré.");
      router.canGoBack() ? router.goBack() : router.push(`/profil/${user.id}`, "back", "replace");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Screen>
      <Back fallback="/compte"><span className="af-eyebrow">Chef de chantier</span></Back>
      <h1 className="af-title sm">Mon profil de chef</h1>
      <p className="af-lead">Ce que vos clients voient quand ils touchent votre nom.</p>
      {!f ? (error ? <p className="af-error">{error}</p> : <Spinner />) : (
        <form onSubmit={save} style={{ display: "contents" }}>
          <Field label="Années d'expérience" inputMode="numeric" placeholder="10" value={f.experience_years}
            onChange={(e) => setF({ ...f, experience_years: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
          <div className="af-field-plain">
            <span>Spécialités</span>
            <div className="af-chips">
              {Object.entries(SPECIALTY).map(([k, label]) => (
                <button type="button" key={k} className={"af-chip" + (f.specialties.includes(k) ? " on" : "")} aria-pressed={f.specialties.includes(k)} onClick={() => toggle(k)}>{label}</button>
              ))}
            </div>
          </div>
          <Field label="Zone où vous travaillez" placeholder="Lomé et environs" value={f.zone} onChange={(e) => setF({ ...f, zone: e.target.value })} maxLength={80} />
          <label className="af-field" style={{ paddingBottom: 10 }}>
            <span>Présentation · facultatif</span>
            <textarea className="af-textarea" style={{ minHeight: 90 }} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={600}
              placeholder="Maisons R+1 depuis 2012, équipe de 8 maçons, chantiers suivis chaque jour en photos…" />
          </label>
          {error && <p className="af-error" role="alert">{error}</p>}
          <Btn busy={busy}>Enregistrer</Btn>
          <Note>Le nombre de chantiers, de rapports et de photos, ainsi que les avis, sont ajoutés par l'application : ils ne se modifient pas.</Note>
        </form>
      )}
    </Screen>
  );
}
