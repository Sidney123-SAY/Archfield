// Clavier sur iPhone (Safari et application) : par défaut, iOS ne réduit pas la page quand le clavier s'ouvre, il la
// fait glisser vers le haut. L'en-tête sort de l'écran, une zone noire apparaît, la barre de saisie se cache.
// On fait comme une vraie application : la page prend exactement la hauteur visible au-dessus du clavier
// (--af-vvh) et reste en place ; la zone de saisie est collée au clavier, l'en-tête reste visible.
export function followKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let full = window.innerHeight;
  const update = () => {
    const h = Math.round(vv.height);
    if (h > full) full = h;
    const open = full - h > 120; // clavier ouvert (et pas seulement la barre d'adresse qui bouge)
    root.style.setProperty("--af-vvh", `${h}px`);
    root.classList.toggle("af-kb", open);
    // iOS a fait glisser la page pour montrer le champ : on la remet en place.
    if (window.scrollY || vv.offsetTop) window.scrollTo(0, 0);
    // Un champ de formulaire bas dans la page : on le ramène au-dessus du clavier.
    const el = document.activeElement;
    if (open && el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.closest("ion-footer")) {
      requestAnimationFrame(() => el.scrollIntoView({ block: "center", behavior: "smooth" }));
    }
  };
  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
  window.addEventListener("orientationchange", () => { full = 0; setTimeout(update, 300); });
  update();
}
