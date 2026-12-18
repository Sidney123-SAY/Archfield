import { useIonRouter } from "@ionic/react";
import { useSession } from "../session";
import { initials } from "../format";

// Accès au profil (Compte) depuis l'en-tête des écrans du chantier, sans revenir à la liste des chantiers.
// Sur ordinateur, le menu latéral a déjà ce bouton : celui-ci est masqué (theme.css).
export default function MeButton() {
  const router = useIonRouter();
  const { user } = useSession();
  if (!user) return null;
  return (
    <button type="button" className="af-avatar af-me-btn" aria-label="Mon compte" onClick={() => router.push("/compte")}>
      {initials(user.first_name, user.last_name)}
    </button>
  );
}
