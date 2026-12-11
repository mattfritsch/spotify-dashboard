/** Expose la zone réellement visible (hors clavier) en variables CSS --vv-h / --vv-top.
 *  iOS (Safari + PWA) ne redimensionne pas la page à l'ouverture du clavier : les feuilles s'y calent via ces variables. */
export function trackViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const set = () => {
    const root = document.documentElement.style;
    root.setProperty('--vv-h', `${vv.height}px`);
    root.setProperty('--vv-top', `${vv.offsetTop}px`);
  };
  set();
  vv.addEventListener('resize', set);
  vv.addEventListener('scroll', set);
}
