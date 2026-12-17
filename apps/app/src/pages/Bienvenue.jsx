import { useIonRouter } from "@ionic/react";
import { Screen, Icon } from "../ui";

export default function Bienvenue() {
  const router = useIonRouter();
  return (
    <Screen className="af-welcome">
      <div className="af-eyebrow" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
        <Icon name="house" size={20} /> <span style={{ color: "var(--af-text)", fontSize: 16, fontWeight: 800 }}>Archfield</span>
      </div>
      <div className="af-poster" style={{ minHeight: 330, marginTop: 10 }}>
        <svg className="af-poster-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><path d="M3 11 12 3.5 21 11" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-6h4v6" /></svg>
        <h2>Votre maison se construit. Vous la voyez chaque jour.</h2>
        <p>Photos, rapports et devis de votre chantier, où que vous soyez.</p>
      </div>
      <div className="af-spacer" />
      <button className="af-btn" onClick={() => router.push("/inscription?suite=%2Fchantier%2Fnouveau")}>Je fais construire</button>
      <button className="af-btn ghost" onClick={() => router.push("/invitation")}>J'ai reçu une invitation de chantier</button>
      <p className="af-small af-center" style={{ margin: "6px 0 0" }}>
        Déjà un compte ? <button className="af-link" onClick={() => router.push("/connexion")}>Se connecter</button>
      </p>
    </Screen>
  );
}
