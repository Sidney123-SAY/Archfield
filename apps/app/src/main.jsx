import { createRoot } from "react-dom/client";
import "@ionic/react/css/core.css";
import "@ionic/react/css/normalize.css";
import "@ionic/react/css/structure.css";
import "@ionic/react/css/typography.css";
import "@ionic/react/css/palettes/dark.always.css";
import "./theme.css";
import App from "./App";
import { followKeyboard } from "./viewport";

followKeyboard();

createRoot(document.getElementById("root")).render(<App />);

// Signature animée d'ouverture (index.html) : elle dure 2 s depuis le début du chargement, ou moins si l'application
// a mis du temps à charger. Une seule fois par démarrage : un rechargement de la page dans le même onglet la passe.
const intro = document.getElementById("af-intro");
if (intro) {
  let dejaVue = false;
  try { dejaVue = sessionStorage.getItem("af-intro") === "1"; sessionStorage.setItem("af-intro", "1"); } catch {}
  const reduite = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const fermer = () => {
    if (intro.classList.contains("af-intro-fin")) return;
    intro.classList.add("af-intro-fin");
    setTimeout(() => intro.remove(), 360);
  };
  intro.addEventListener("click", fermer, { once: true });
  const reste = dejaVue ? 0 : Math.max(0, (reduite ? 700 : 1700) - performance.now());
  requestAnimationFrame(() => setTimeout(fermer, reste));
}
