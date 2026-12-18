import { useIonRouter } from "@ionic/react";
import { Screen, Logo } from "../ui";

export default function Bienvenue() {
  const router = useIonRouter();
  return (
    <Screen bg>
      <div className="af-eyebrow af-welcome-brand" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, color: "#fff" }}>
        <Logo size={24} /> <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: "-.02em" }}>Archfield</span>
      </div>
      <div className="af-spacer" style={{ minHeight: "38vh" }} />
      <h1 className="af-hero-title">Votre maison se construit. Vous la voyez chaque jour.</h1>
      <p className="af-hero-lead">Photos, rapports et devis de votre chantier, où que vous soyez.</p>
      <button className="af-btn" onClick={() => router.push("/inscription?suite=%2Fchantier%2Fnouveau")}>Je fais construire</button>
      <button className="af-btn ghost" onClick={() => router.push("/invitation")}>J'ai reçu une invitation de chantier</button>
      <p className="af-small af-center af-welcome-foot">
        Déjà un compte ? <button className="af-link" onClick={() => router.push("/connexion")}>Se connecter</button>
      </p>
    </Screen>
  );
}
