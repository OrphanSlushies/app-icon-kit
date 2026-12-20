/* App Icon Kit — look switcher (same as PC Housekeeping). Loaded in <head> so the right look shows before the page paints.
 * "glass" = liquid glass look. "clean" = Clean UI Kit v1.0.0 (Light / System / Dark). */
(() => {
  const root = document.documentElement;
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  let ui = localStorage.getItem('aik-ui') || 'glass';
  let mode = localStorage.getItem('aik-mode') || 'system';
  function paint() {
    root.dataset.ui = ui;
    root.dataset.mode = mode === 'system' ? (dark.matches ? 'dark' : 'light') : mode;

  }
  dark.addEventListener('change', paint);
  window.AIK_theme = {
    get: () => ({ ui, mode }),
    set(next) {
      if (next.ui) ui = next.ui;
      if (next.mode) mode = next.mode;
      localStorage.setItem('aik-ui', ui);
      localStorage.setItem('aik-mode', mode);
      paint();
    },
  };
  paint();
})();
