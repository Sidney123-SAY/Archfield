import { useRef } from "react";
import { IonApp, IonRouterOutlet, IonSpinner, setupIonicReact } from "@ionic/react";
import { IonReactRouter } from "@ionic/react-router";
import { Navigate, Route, useLocation } from "react-router-dom";
import { SessionProvider, useSession } from "./session";
import NativeBridge from "./native";
import DesktopNav from "./components/DesktopNav";
import Bienvenue from "./pages/Bienvenue";
import Connexion from "./pages/Connexion";
import Inscription from "./pages/Inscription";
import Code from "./pages/Code";
import Oubli from "./pages/Oubli";
import Accueil from "./pages/Accueil";
import Chantiers from "./pages/Chantiers";
import NouveauChantier from "./pages/NouveauChantier";
import Chantier from "./pages/Chantier";
import Inviter from "./pages/Inviter";
import Acces from "./pages/Acces";
import Invitation from "./pages/Invitation";
import Compte from "./pages/Compte";
import Journal from "./pages/Journal";
import NouveauRapport from "./pages/NouveauRapport";
import Echanges from "./pages/Echanges";
import Discussion from "./pages/Discussion";
import Couts from "./pages/Couts";
import Document from "./pages/Document";
import NouveauDocument from "./pages/NouveauDocument";
import Etapes from "./pages/Etapes";
import Legal from "./pages/Legal";
import Profil from "./pages/Profil";
import ProfilChef from "./pages/ProfilChef";
import Tutoriel from "./components/Tutoriel";

// iOS : transitions et glisser-retour d'iPhone ; Android : celles d'Android. Sur ordinateur, le style d'iPhone.
// Clavier : la page est réduite à la hauteur visible (viewport.js) ; les décalages automatiques d'Ionic, faits pour
// l'ancien comportement, créeraient une zone noire et sont désactivés.
setupIonicReact({ swipeBackEnabled: true, hardwareBackButton: true, scrollAssist: false, scrollPadding: false });

// Écran réservé aux personnes connectées.
function Private({ children }) {
  const { user } = useSession();
  const { pathname, search } = useLocation();
  if (!user) return <Navigate to={`/bienvenue?suite=${encodeURIComponent(pathname + search)}`} replace />;
  return children;
}
// Écran d'entrée : une personne déjà connectée va directement à ses chantiers.
// (Seulement si la personne arrive déjà connectée : pas quand elle vient de s'inscrire sur cet écran.)
function Entry({ children }) {
  const { user } = useSession();
  const { search } = useLocation();
  const atMount = useRef(user);
  if (user && atMount.current) return <Navigate to={new URLSearchParams(search).get("suite")?.match(/^\/[A-Za-z0-9/_-]*$/)?.[0] || "/accueil"} replace />;
  return children;
}

function Routes() {
  const { user } = useSession();
  // On attend de savoir si la personne est connectée avant d'afficher le premier écran.
  if (user === undefined) return <div className="af-loading" style={{ minHeight: "100vh" }}><IonSpinner name="crescent" color="primary" /></div>;
  return (
    <IonRouterOutlet>
      <Route path="/bienvenue" element={<Entry><Bienvenue /></Entry>} />
      <Route path="/connexion" element={<Entry><Connexion /></Entry>} />
      <Route path="/inscription" element={<Entry><Inscription /></Entry>} />
      <Route path="/oubli" element={<Entry><Oubli /></Entry>} />
      <Route path="/code" element={<Code />} />
      <Route path="/invitation" element={<Invitation />} />
      <Route path="/invitation/:token" element={<Invitation />} />
      <Route path="/accueil" element={<Private><Accueil /></Private>} />
      <Route path="/chantiers" element={<Private><Chantiers /></Private>} />
      <Route path="/chantier/nouveau" element={<Private><NouveauChantier /></Private>} />
      <Route path="/chantier/:id" element={<Private><Chantier /></Private>} />
      <Route path="/chantier/:id/inviter" element={<Private><Inviter /></Private>} />
      <Route path="/chantier/:id/acces" element={<Private><Acces /></Private>} />
      <Route path="/chantier/:id/journal" element={<Private><Journal /></Private>} />
      <Route path="/chantier/:id/nouveau-rapport" element={<Private><NouveauRapport /></Private>} />
      <Route path="/chantier/:id/echanges" element={<Private><Echanges /></Private>} />
      <Route path="/chantier/:id/echanges/:peer" element={<Private><Discussion /></Private>} />
      <Route path="/chantier/:id/couts" element={<Private><Couts /></Private>} />
      <Route path="/chantier/:id/document/:docId" element={<Private><Document /></Private>} />
      <Route path="/chantier/:id/nouveau-document" element={<Private><NouveauDocument /></Private>} />
      <Route path="/chantier/:id/etapes" element={<Private><Etapes /></Private>} />
      <Route path="/conditions" element={<Legal page="conditions" />} />
      <Route path="/confidentialite" element={<Legal page="confidentialite" />} />
      <Route path="/compte" element={<Private><Compte /></Private>} />
      <Route path="/compte/profil-chef" element={<Private><ProfilChef /></Private>} />
      <Route path="/profil/:userId" element={<Private><Profil /></Private>} />
      <Route path="/" element={<Navigate to="/accueil" replace />} />
      <Route path="*" element={<Navigate to="/accueil" replace />} />
    </IonRouterOutlet>
  );
}

export default function App() {
  return (
    <IonApp>
      <SessionProvider>
        <IonReactRouter basename="/v1">
          <NativeBridge />
          <DesktopNav />
          <Routes />
          <Tutoriel />
        </IonReactRouter>
      </SessionProvider>
    </IonApp>
  );
}
