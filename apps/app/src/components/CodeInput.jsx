// Six cases pour un code à 6 chiffres ; un seul vrai champ (remplissage automatique du code SMS sur Android et iPhone).
export default function CodeInput({ value, onChange, autoFocus }) {
  const digits = value.padEnd(6, " ").slice(0, 6).split("");
  return (
    <div className="af-code">
      {digits.map((d, i) => <span key={i} className={i === Math.min(value.length, 5) ? "cur" : ""}>{d.trim()}</span>)}
      <input aria-label="Code à 6 chiffres" value={value} autoFocus={autoFocus} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*"
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
    </div>
  );
}
