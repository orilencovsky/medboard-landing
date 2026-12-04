(function () {
  const key = 'meduxa-academy-theme';
  const root = document.documentElement;
  let theme = 'dark';
  try {
    if (localStorage.getItem(key) === 'light') theme = 'light';
  } catch (_) { /* The control still works when storage is unavailable. */ }
  root.dataset.theme = theme;

  document.addEventListener('DOMContentLoaded', function () {
    const nav = document.querySelector('.top .nav');
    if (!nav) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'theme-toggle';
    function render() {
      const isLight = theme === 'light';
      button.textContent = isLight ? 'מצב כהה' : 'מצב בהיר';
      button.setAttribute('aria-label', isLight ? 'מעבר למצב כהה' : 'מעבר למצב בהיר');
    }
    button.addEventListener('click', function () {
      theme = theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = theme;
      try { localStorage.setItem(key, theme); } catch (_) { /* Continue without persistence. */ }
      render();
    });
    window.addEventListener('pageshow', function (event) {
      if (!event.persisted) return;
      try {
        theme = localStorage.getItem(key) === 'light' ? 'light' : 'dark';
        root.dataset.theme = theme;
        render();
      } catch (_) { /* Keep the current appearance if storage is unavailable. */ }
    });
    render();
    nav.parentNode.insertBefore(button, nav);
  });
}());
