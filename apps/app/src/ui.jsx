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
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.6 0 4.5 1.8 4.5 4.5" /></>
};

export function Icon({ name, className, size }) {
  const filled = name === "whatsapp";
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

// Un écran : IonPage (transitions et glisser-retour sur iPhone) + contenu centré.
export function Screen({ children, className = "" }) {
  return (
    <IonPage>
      <IonContent fullscreen>
        <div className={"af-page " + className}>{children}</div>
      </IonContent>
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
      <button type="button" className="af-round" aria-label={label} onClick={go}><Icon name="back" /></button>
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
