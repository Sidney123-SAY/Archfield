import { useIonRouter, IonRefresher, IonRefresherContent } from "@ionic/react";
import { useSession } from "../session";
import { useProjects } from "../useProjects";
import { KIND, LABEL, initials, money } from "../format";
import Poster from "../components/Poster";
import { Icon, Screen, Spinner } from "../ui";

export default function Accueil() {
  const router = useIonRouter();
  const { user } = useSession();
  const { projects, error, reload } = useProjects();
  if (!projects && !error) return <Screen><Spinner /></Screen>;

  const list = projects || [];
  const mine = list.filter((p) => p.status !== "removed" && p.my_role === "owner");
  const follow = list.filter((p) => p.status !== "removed" && p.my_role !== "owner");
  const go = (p) => router.push(`/chantier/${p.id}`);

  return (
    <Screen>
      <IonRefresher slot="fixed" onIonRefresh={(e) => reload().finally(() => e.detail.complete())}><IonRefresherContent /></IonRefresher>
      <div className="af-top">
        <div style={{ flex: 1 }}>
          <div className="af-eyebrow">{new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</div>
          <h1 className="af-title sm" style={{ margin: 0 }}>Bonjour {user.first_name}</h1>
        </div>
        <button className="af-avatar" style={{ border: 0, cursor: "pointer" }} aria-label="Mon compte" onClick={() => router.push("/compte")}>{initials(user.first_name, user.last_name)}</button>
      </div>
      {error && <p className="af-error" role="alert">{error}</p>}

      {mine.map((p, i) => i === 0 ? (
        <Poster key={p.id} onClick={() => go(p)} photo={p.photo}>
          <div className="af-eyebrow" style={{ color: "#E5E5EA" }}>{[p.city, KIND[p.kind]].filter(Boolean).join(" · ")}</div>
          <h2 style={{ margin: "4px 0", fontSize: 38, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>{p.name}</h2>
          <p style={{ margin: 0, color: "#D1D1D6" }}>{p.budget ? `Budget ${money(p.budget, p.currency)}` : "Mon chantier"}</p>
        </Poster>
      ) : null)}
      {mine.length > 1 && (
        <div className="af-list">
          {mine.slice(1).map((p) => (
            <button key={p.id} className="af-li" onClick={() => go(p)}>
              <div><b>{p.name}</b><small>{[p.city, KIND[p.kind]].filter(Boolean).join(" · ")}</small></div><Icon name="chev" className="chev" />
            </button>
          ))}
        </div>
      )}

      {follow.length > 0 && (
        <>
          <div className="af-section">
            <span>{mine.length ? "Je suis aussi" : "Récents"}{follow.length > 3 ? ` · 3 sur ${follow.length}` : ""}</span>
            <button className="af-link" onClick={() => router.push("/chantiers")}>Tout voir</button>
          </div>
          <div className="af-rail">
            {follow.slice(0, 3).map((p) => (
              <button key={p.id} className="af-tile" onClick={() => go(p)}
                style={p.photo ? { backgroundImage: `linear-gradient(180deg, rgba(11,11,12,0.1) 30%, rgba(11,11,12,0.9) 100%), url("${p.photo}")`, backgroundSize: "cover", backgroundPosition: "center" } : null}>
                <span className="af-tag" style={{ alignSelf: "flex-start", marginBottom: "auto" }}>{LABEL[p.my_label] || "Suivi"}</span>
                <b>{p.name}</b><small>{[p.city, KIND[p.kind]].filter(Boolean).join(" · ")}</small>
              </button>
            ))}
          </div>
        </>
      )}

      {!mine.length && !follow.length && (
        <div className="af-empty">
          <b>Aucun chantier pour l'instant</b>
          Créez votre chantier, ou ouvrez le lien d'invitation que vous avez reçu.
        </div>
      )}
      {list.some((p) => p.status === "removed") && !follow.length && (
        <button className="af-link muted" onClick={() => router.push("/chantiers")}>Voir les chantiers dont vous avez été retiré</button>
      )}
      <div className="af-spacer" />
      <button className="af-btn ghost" onClick={() => router.push("/chantier/nouveau")}><Icon name="plus" size={20} /> Nouveau chantier</button>
      {!mine.length && !follow.length && <button className="af-btn ghost" onClick={() => router.push("/invitation")}>J'ai reçu une invitation</button>}
    </Screen>
  );
}
