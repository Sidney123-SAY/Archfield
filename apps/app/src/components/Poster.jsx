// Affiche d'un chantier : la dernière photo du chantier, ou la photo d'ambiance d'Archfield.
export const DEFAULT_PHOTO = `${import.meta.env.BASE_URL}img/villa-portrait.webp`;

export default function Poster({ photo, children, onClick, style, tall }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={"af-poster photo" + (tall ? " tall" : "")} onClick={onClick} style={style}>
      <img src={photo || DEFAULT_PHOTO} alt="" loading="lazy" />
      <div className="af-poster-shade" />
      <div className="af-poster-body">{children}</div>
    </Tag>
  );
}
