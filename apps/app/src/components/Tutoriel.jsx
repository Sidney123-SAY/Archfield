import { useEffect, useRef, useState } from "react";
import { IonModal } from "@ionic/react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";
import { Icon } from "../ui";

// Tutoriel : au premier passage après la création du compte, quelques écrans « si vous touchez ici, ça fait ça ».
// Deux versions : le client qui fait construire, et le chef de chantier (ou le proche) qui suit sur place.
// On peut le revoir depuis le compte (événement « af:tutorial »).
const CLIENT = [
  { icon: "house", title: "Bienvenue sur Archfield", text: "Suivez votre chantier à distance avec des informations fiables : photos datées et prises sur place, avancement, dépenses." },
  { icon: "plus", title: "1. Créez votre chantier", text: "Donnez-lui un nom, la ville et, si vous voulez, le budget. Vous pouvez suivre plusieurs chantiers." },
  { icon: "people", title: "2. Invitez votre chef de chantier", text: "Envoyez-lui un lien par WhatsApp ou SMS. Invitez aussi un proche de confiance si vous le souhaitez. Vous pouvez retirer un accès à tout moment." },
  { icon: "camera", title: "3. Recevez le rapport du jour", text: "Chaque jour, le chef envoie des photos prises sur le chantier. L'application indique celles qui ont bien été prises sur place, avec la date." },
  { icon: "receipt", title: "4. Validez devis et factures", text: "Rien n'est validé sans vous : approuvez ou contestez chaque devis et chaque facture, et gardez un œil sur votre budget." },
  { icon: "chat", title: "5. Échangez", text: "Écrivez à chacun ou à tout le chantier, envoyez plans et documents, notes vocales, et demandez une vidéo au chef." },
  { icon: "star", title: "6. À la fin, donnez votre avis", text: "Notez votre chef de chantier : son profil et vos avis aident les autres clients. Votre compte est dans le rond à vos initiales, en haut de l'écran." }
];
const CHEF = [
  { icon: "house", title: "Bienvenue sur Archfield", text: "Votre client suit le chantier à distance grâce à vous. Quelques minutes par jour suffisent." },
  { icon: "camera", title: "1. Le rapport du jour", text: "Touchez « Faire le rapport du jour », prenez deux photos sur le chantier et indiquez l'avancement. Les photos prises sur place sont signalées au client." },
  { icon: "steps", title: "2. Les étapes", text: "Cochez les étapes au fur et à mesure : fondations, élévation, toiture… Le client voit l'avancement global." },
  { icon: "receipt", title: "3. Devis et factures", text: "Photographiez la pro forma ou la facture et indiquez le montant : le client approuve ou conteste depuis son téléphone." },
  { icon: "chat", title: "4. Échanges", text: "Envoyez photos et vidéos du chantier, documents et notes vocales. Quand le client demande une vidéo, vous êtes prévenu." },
  { icon: "star", title: "5. Votre profil de chef", text: "Vos chantiers, rapports et photos s'ajoutent à votre profil, avec les avis des clients. Complétez-le depuis votre compte : le rond à vos initiales, en haut." }
];
// Il s'affiche sur l'accueil ou sur l'écran d'un chantier : pas par-dessus l'inscription ni un formulaire en cours.
const SHOW_ON = /^\/(accueil|chantiers|chantier\/(?!nouveau$)[^/]+)\/?$/;

export default function Tutoriel() {
  const { user, setUser } = useSession();
  const { pathname } = useLocation();
  const [slides, setSlides] = useState(null);
  const [i, setI] = useState(0);
  const touch = useRef(null);
  const saved = useRef(false);

  async function open() {
    // Chef ou proche sur un chantier, et propriétaire d'aucun : la version « sur place ».
    const projects = await api("/projects").then((r) => r.projects, () => []);
    const active = projects.filter((p) => p.status !== "removed");
    const onsite = active.length > 0 && !active.some((p) => p.my_role === "owner");
    setI(0); setSlides(onsite ? CHEF : CLIENT);
  }
  useEffect(() => {
    if (user && !user.tutorial_seen && !slides && SHOW_ON.test(pathname)) {
      const t = setTimeout(open, 600); // après l'arrivée sur l'écran
      return () => clearTimeout(t);
    }
  }, [user, pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const again = () => open();
    window.addEventListener("af:tutorial", again);
    return () => window.removeEventListener("af:tutorial", again);
  }, []);

  function close() {
    setSlides(null);
    if (user && !user.tutorial_seen && !saved.current) {
      saved.current = true;
      setUser({ ...user, tutorial_seen: true });
      api("/me/tutorial", { method: "POST" }).catch(() => {});
    }
  }
  const last = slides && i === slides.length - 1;
  const next = () => (last ? close() : setI(i + 1));
  const s = slides?.[i];

  return (
    <IonModal isOpen={!!slides} onDidDismiss={close} className="af-tuto" backdropDismiss={false}>
      {s && (
        <div className="af-tuto-body"
          onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX);
            if (dx < -50) next(); else if (dx > 50 && i > 0) setI(i - 1);
          }}>
          <button type="button" className="af-link muted af-tuto-skip" onClick={close}>{last ? "" : "Passer"}</button>
          <div className="af-tuto-main" key={i}>
            <span className="af-tuto-icon"><Icon name={s.icon} size={44} /></span>
            <h2>{s.title}</h2>
            <p>{s.text}</p>
          </div>
          <div className="af-tuto-dots" aria-label={`Étape ${i + 1} sur ${slides.length}`}>
            {slides.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}
          </div>
          <div className="af-tuto-actions">
            {i > 0 && <button type="button" className="af-btn ghost" onClick={() => setI(i - 1)}>Précédent</button>}
            <button type="button" className="af-btn" onClick={next}>{last ? "C'est parti" : "Suivant"}</button>
          </div>
        </div>
      )}
    </IonModal>
  );
}
