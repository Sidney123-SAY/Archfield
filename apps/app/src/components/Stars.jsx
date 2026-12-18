import { Icon } from "../ui";

// Note en étoiles : affichage (value peut être 4,5) et saisie (1 à 5, grandes cibles pour le doigt).
export function Stars({ value, size = 16 }) {
  return (
    <span className="af-stars" aria-label={`${value} sur 5`} role="img">
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={value >= i - 0.25 ? "on" : value >= i - 0.75 ? "half" : ""}><Icon name="star" size={size} /></span>)}
    </span>
  );
}

const WORDS = ["", "Très déçu", "Déçu", "Correct", "Bien", "Excellent"];
export function StarInput({ value, onChange }) {
  return (
    <div className="af-star-input">
      <div role="radiogroup" aria-label="Note">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} étoile${i > 1 ? "s" : ""}`} className={value >= i ? "on" : ""} onClick={() => onChange(i)}>
            <Icon name="star" size={36} />
          </button>
        ))}
      </div>
      <small>{WORDS[value] || "Touchez une étoile"}</small>
    </div>
  );
}
