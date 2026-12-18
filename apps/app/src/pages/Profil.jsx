import { useIonRouter } from "@ionic/react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../hooks";
import { SPECIALTY, dateFr, initials } from "../format";
import { Stars } from "../components/Stars";
import { Back, Icon, Note, Screen, Spinner } from "../ui";

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

// Profil d'une personne, surtout d'un chef de chantier : ce qu'il déclare (expérience, spécialités, zone,
// présentation) et ce que l'application constate (chantiers suivis, rapports, photos prises sur place, avis).
export default function Profil() {
  const { userId } = useParams();
  const router = useIonRouter();
  const { data, error } = useLoad(() => api(`/people/${userId}`), [userId]);

  if (!data && !error) return <Screen><Spinner /></Screen>;
  if (!data) return <Screen><Back fallback="/accueil" /><h1 className="af-title sm">Profil introuvable</h1><p className="af-lead">{error}</p></Screen>;

  const { person: u, profile: p, stats: s, reviews } = data;
  const chef = u.is_chef || !!p;
  const facts = [
    p?.experience_years != null && { k: "Expérience", v: p.experience_years ? plural(p.experience_years, "an", "ans") : "Débutant" },
    p?.zone && { k: "Zone", v: p.zone }
  ].filter(Boolean);

  return (
    <Screen>
      <Back fallback="/accueil">
        <span className="af-eyebrow">{chef ? "Chef de chantier" : "Profil"}</span>
        {u.me && <button className="af-link" style={{ marginLeft: "auto" }} onClick={() => router.push("/compte/profil-chef")}>Modifier</button>}
      </Back>

      <div className="af-profile-head">
        <span className="af-avatar xl">{initials(u.first_name, u.last_name)}</span>
        <h1>{u.name}</h1>
        {s.note != null
          ? <div className="af-rating"><Stars value={s.note} size={18} /><b>{String(s.note).replace(".", ",")}</b><small>· {plural(s.avis, "avis", "avis")}</small></div>
          : chef && <small className="af-muted">Pas encore d'avis</small>}
        <small className="af-muted">Sur Archfield depuis {new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(u.member_since))}</small>
      </div>

      {chef && (
        <>
          <div className="af-stat-grid">
            <div><b>{s.chantiers}</b><small>{s.chantiers > 1 ? "chantiers suivis" : "chantier suivi"}</small></div>
            <div><b>{s.termines}</b><small>{s.termines > 1 ? "terminés" : "terminé"}</small></div>
            <div><b>{s.rapports}</b><small>{s.rapports > 1 ? "rapports" : "rapport"}</small></div>
            <div><b>{s.photos_situees}</b><small>photos prises sur place</small></div>
          </div>
          <Note icon="shield">Ces chiffres viennent de l'application : le chef ne peut pas les modifier.</Note>
        </>
      )}

      {(facts.length > 0 || p?.specialties?.length > 0 || p?.bio) && (
        <div className="af-card">
          {facts.map((f) => <div key={f.k} className="af-fact"><span>{f.k}</span><b>{f.v}</b></div>)}
          {p?.specialties?.length > 0 && <div className="af-chips sm">{p.specialties.map((k) => <span key={k} className="af-chip static">{SPECIALTY[k] || k}</span>)}</div>}
          {p?.bio && <p className="af-bio">{p.bio}</p>}
        </div>
      )}

      {u.me && chef && !p && (
        <button className="af-card af-cta" onClick={() => router.push("/compte/profil-chef")}>
          <b>Complétez votre profil</b>
          <small>Années d'expérience, spécialités, zone : les clients choisissent plus facilement un chef qui se présente.</small>
        </button>
      )}

      {chef && <div className="af-section">Avis des clients</div>}
      {chef && !reviews.length && <div className="af-empty" style={{ padding: "18px 0" }}><b>Aucun avis pour l'instant</b>{u.me ? "Les clients peuvent donner leur avis à la fin du chantier." : "Les avis arrivent à la fin des chantiers."}</div>}
      {reviews.map((v, i) => (
        <div className="af-card af-review" key={i}>
          <div className="af-review-head"><Stars value={v.rating} /><small>{v.author}{v.city ? ` · ${v.city}` : ""} · {dateFr(v.date)}</small></div>
          {v.comment && <p>{v.comment}</p>}
        </div>
      ))}
      {!chef && <div className="af-empty"><Icon name="user" size={28} /><b>{u.first_name} suit le chantier</b>Les profils détaillés concernent les chefs de chantier.</div>}
    </Screen>
  );
}
