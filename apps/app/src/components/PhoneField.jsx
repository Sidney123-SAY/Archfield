import { COUNTRIES } from "../phone";

export default function PhoneField({ label = "Téléphone", country, setCountry, value, onChange, required }) {
  const dial = COUNTRIES.find((c) => c[0] === country)?.[1] || "+33";
  return (
    <label className="af-field">
      <span>{label}</span>
      <span className="af-row">
        <span style={{ position: "relative", display: "inline-flex" }}>
          <span className="af-prefix" aria-hidden="true">{dial}</span>
          <select aria-label="Indicatif du pays" value={country} onChange={(e) => setCountry(e.target.value)}
            style={{ position: "absolute", inset: 0, opacity: 0, height: "100%", cursor: "pointer" }}>
            {COUNTRIES.map(([code, d, name]) => <option key={code} value={code}>{name} ({d})</option>)}
          </select>
        </span>
        <input value={value} onChange={onChange} inputMode="tel" autoComplete="tel-national" type="tel" required={required} />
      </span>
    </label>
  );
}
