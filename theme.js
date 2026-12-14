// Light and dark theme: decides it before the first paint, and runs the [data-theme-toggle] button.
// Loaded as a blocking <script> in <head>. Saved choice (localStorage.mx_theme) wins, else the device.
// A toggle button holds two icons, [data-theme-icon="sun"] and [data-theme-icon="moon"].
(function () {
  'use strict';

  var KEY = 'mx_theme';
  var APP_HOST = 'app.meduxa.ai';
  // The browser's address bar. A <meta> cannot read a CSS variable: these are the page grounds.
  var BAR = { light: '#F0F6FA', dark: '#061225' };
  // Each label names what the button does from the theme that is showing.
  var LABELS = {
    he: { light: 'מעבר למצב כהה', dark: 'מעבר למצב בהיר' },
    en: { light: 'Switch to dark mode', dark: 'Switch to light mode' },
  };
  var root = document.documentElement;
  var media = null;
  // Where the header row has no room for the button: see place().
  var narrow = null;
  // Where each moved button came from.
  var moved = [];
  // This page's own choice, kept only when storage would not keep it (blocked, full, private mode).
  var held;

  function valid(value) { return value === 'light' || value === 'dark'; }

  function resolve(saved, deviceDark) {
    return valid(saved) ? saved : deviceDark ? 'dark' : 'light';
  }

  // save: null removes the key, so choosing the device's own theme follows the device again.
  function next(current, deviceDark) {
    var theme = current === 'dark' ? 'light' : 'dark';
    return { theme: theme, save: theme === resolve(null, deviceDark) ? null : theme };
  }

  function deviceDark() { return !!(media && media.matches); }

  // Reading window.localStorage itself throws where storage is blocked: keep every access inside try.
  function saved() {
    if (held !== undefined) return held;
    try { return window.localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function save(value) {
    held = undefined;
    try {
      if (value === null) window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, value);
      if (window.localStorage.getItem(KEY) !== value) held = value;
    } catch (e) {
      held = value;
    }
  }

  function apply(theme) {
    root.dataset.theme = theme;

    var meta = document.querySelector('meta[name="theme-color"]');
    // While the page is loading its own tag may not be parsed yet; creating one now would leave two.
    if (!meta && document.readyState !== 'loading') {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    if (meta) meta.setAttribute('content', BAR[theme]);

    var label = LABELS[/^he/.test(root.lang) ? 'he' : 'en'][theme];
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].removeAttribute('hidden');
      buttons[i].setAttribute('aria-label', label);
      var icons = buttons[i].querySelectorAll('[data-theme-icon]');
      for (var j = 0; j < icons.length; j++) {
        // style, not the hidden attribute: browsers do not hide an <svg> for it.
        var wanted = theme === 'light' ? 'moon' : 'sun';
        icons[j].style.display = icons[j].getAttribute('data-theme-icon') === wanted ? '' : 'none';
      }
    }
  }

  function refresh() { apply(resolve(saved(), deviceDark())); }

  function toggle() {
    var choice = next(root.dataset.theme, deviceDark());
    save(choice.save);
    apply(choice.theme);
  }

  // Under 440px a header with a mobile menu (the homepages) has no room for the button: it moves to
  // the top of that menu, and back when the window widens. Only one button, so only one of each name.
  function place() {
    var menu = document.getElementById('mobileMenu');
    if (!menu || !narrow) return;
    if (!narrow.matches) {
      while (moved.length) {
        var home = moved.pop();
        home.parent.insertBefore(home.button, home.next);
      }
      return;
    }
    if (moved.length) return;
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i++) {
      var button = buttons[i];
      moved.push({ button: button, parent: button.parentNode, next: button.nextSibling });
      menu.insertBefore(button, menu.firstChild);
    }
  }

  function wire() {
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    // onclick, so wiring twice cannot flip twice per click.
    for (var i = 0; i < buttons.length; i++) buttons[i].onclick = toggle;
    refresh();
    place();
  }

  // The app is another origin and cannot read KEY, so a link into it carries the theme that is showing.
  // Set when the link is used, not at load: the theme can change in between.
  function carry(event) {
    var link = event.target && event.target.closest && event.target.closest('a[href]');
    if (!link || link.hostname !== APP_HOST) return;
    var url = new URL(link.href);
    url.searchParams.set('mx_theme', root.dataset.theme);
    link.href = url.href;
  }

  function init() {
    try { media = window.matchMedia('(prefers-color-scheme: dark)'); } catch (e) { media = null; }
    try { narrow = window.matchMedia('(max-width: 439px)'); } catch (e) { narrow = null; }
    if (narrow && narrow.addEventListener) narrow.addEventListener('change', place);
    else if (narrow && narrow.addListener) narrow.addListener(place);
    refresh();
    // click, middle click, and the menu's "open in new tab". Capture: before anything can stop the event.
    ['click', 'auxclick', 'contextmenu'].forEach(function (type) { document.addEventListener(type, carry, true); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
    else wire();
    // A saved choice survives this: refresh() only looks at the device when nothing valid is saved.
    if (media && media.addEventListener) media.addEventListener('change', refresh);
    else if (media && media.addListener) media.addListener(refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', function (event) {
      if (event.key !== KEY) return;
      held = undefined; // the other tab's choice is newer than ours
      refresh();
    });
  }

  window.MeduxaTheme = { KEY: KEY, resolve: resolve, next: next, apply: apply, init: init };
  init();
})();
