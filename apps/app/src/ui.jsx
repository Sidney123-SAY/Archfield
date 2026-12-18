// Briques d'interface communes : écran, retour, champs, boutons, icônes.
import { useState } from "react";
import { IonContent, IonPage, IonSpinner, useIonRouter, useIonToast } from "@ionic/react";

const paths = {
  back: <path d="m15 5-7 7 7 7" />,
  chev: <path d="m9 5 7 7-7 7" />,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18" /><path d="M10.6 5.6A9.8 9.8 0 0 1 12 5.5C18 5.5 21.5 12 21.5 12a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" /><path d="m8.8 12 2.2 2.2 4.3-4.4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  house: <><path d="M3 11 12 3.5 21 11" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-6h4v6" /></>,
  whatsapp: <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm4.6 12.6c-.2.6-1.1 1.1-1.6 1.2-.4.1-1 .1-1.6-.1-.4-.1-.8-.3-1.4-.5-2.5-1.1-4.1-3.6-4.2-3.8-.1-.2-1-1.3-1-2.5s.6-1.8.9-2c.2-.2.5-.3.6-.3h.5c.1 0 .4 0 .5.4l.7 1.7c.1.1.1.3 0 .5l-.3.4-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 1.9 1.1.9 2 1.2 2.3 1.4.3.1.4.1.6-.1l.7-.9c.2-.3.4-.2.6-.1l1.7.8c.3.1.4.2.5.3.1.1.1.6-.1 1.1z" />,
  sms: <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 10h8" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  logout: <><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4" /><path d="M6 12h10" /></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></>,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  steps: <><path d="M4 6h3M4 12h3M4 18h3" /><path d="M10 6h10M10 12h10M10 18h10" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  pin: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  minus: <path d="M5 12h14" />,
  send: <><path d="M4 12 20 4l-4 16-4-7z" /><path d="m12 13 8-9" /></>,
  video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
  trash: <><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></>,
  file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></>,
  close: <><path d="M6 6l12 12" /><path d="M18 6 6 18" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0" /><path d="M12 17.5V21" /></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m20.5 16-5-5-8 8.5" /></>,
  play: <path d="M8 5v14l11-7z" />,
  star: <path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z" />,
  flag: <><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  pause: <><path d="M8 5v14" /><path d="M16 5v14" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.6 0 4.5 1.8 4.5 4.5" /></>
};

export function Icon({ name, className, size }) {
  const filled = name === "whatsapp" || name === "play" || name === "star";
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

// Un écran : IonPage (transitions et glisser-retour sur iPhone) + contenu centré.
// after : contenu hors défilement (barre d'onglets, zone de saisie des échanges).
// auth : écran d'entrée (connexion, inscription…) ; sur ordinateur, il s'affiche en carte sur la photo (theme.css).
export function Screen({ children, className = "", after, contentRef, bg, auth }) {
  return (
    <IonPage>
      <IonContent fullscreen ref={contentRef} className={bg ? "af-bg-photo" : auth ? "af-auth" : undefined}>
        <div className={"af-page " + className}>{children}</div>
      </IonContent>
      {after}
    </IonPage>
  );
}

// Chargement à l'intérieur d'un écran. (Un écran doit toujours rendre le même <Screen> : en changer pendant
// la transition bloquerait l'animation d'Ionic et laisserait l'écran invisible.)
export function Spinner() {
  return <div className="af-loading"><IonSpinner name="crescent" color="primary" /></div>;
}

// Retour : revient en arrière s'il y a un écran précédent, sinon va à « fallback ».
export function Back({ fallback = "/", label = "Retour", children }) {
  const router = useIonRouter();
  const go = () => (router.canGoBack() ? router.goBack() : router.push(fallback, "back", "replace"));
  return (
    <div className="af-top">
      <button type="button" className="af-back" aria-label={label} onClick={go}><Icon name="back" /></button>
      {children}
    </div>
  );
}

export function Field({ label, error, children, prefix, ...input }) {
  return (
    <label className={"af-field" + (error ? " bad" : "")}>
      <span>{label}</span>
      {children || (prefix ? <span className="af-row"><span className="af-prefix">{prefix}</span><input {...input} /></span> : <input {...input} />)}
    </label>
  );
}

export function PasswordField({ label = "Mot de passe", value, onChange, autoComplete = "current-password", after, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <label className="af-field">
      <span>{label}</span>
      <span className="af-row">
        <input type={show ? "text" : "password"} value={value} onChange={onChange} autoComplete={autoComplete} style={{ paddingRight: 40 }} {...rest} />
        {after}
      </span>
      <button type="button" className="af-eye" aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={(e) => { e.preventDefault(); setShow(!show); }}>
        <Icon name={show ? "eyeOff" : "eye"} />
      </button>
    </label>
  );
}

export function Btn({ busy, children, variant = "", ...rest }) {
  return (
    <button type="submit" className={"af-btn " + variant} disabled={busy || rest.disabled} {...rest}>
      {busy ? <IonSpinner name="crescent" style={{ width: 22, height: 22 }} /> : children}
    </button>
  );
}

export function Note({ children, icon = "shield" }) {
  return <div className="af-note"><Icon name={icon} /><span>{children}</span></div>;
}

// Affiche une erreur en bas de l'écran.
export function useToast() {
  const [present] = useIonToast();
  return (message, color = "dark") => present({ message, duration: 3200, position: "bottom", color, cssClass: "af-toast" });
}

// Le signe Archfield (arche brisée et brique ambrée). Source unique des icônes : tools/icons.js.
export function Logo({ size = 22, ink = "#F4F1EA" }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ flex: "none" }}>
      <path d="M26 86V56A48 48 0 0 1 50 14.4 48 48 0 0 1 74 56V86" fill="none" stroke={ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="36" y="56" width="28" height="10" rx="2" fill="#F2B544" />
    </svg>
  );
}
