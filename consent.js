/* Consent gate for the two identifier-based trackers: Google Analytics 4 and
   Microsoft Clarity. Neither loads until the visitor clicks "accept".

   Why a gate at all: both set cookies and derive a persistent visitor id, and
   the edge router sends EU traffic to /en, so the site is inside the GDPR as
   well as Israel's Privacy Protection Law (Amendment 13). Both want opt-in
   before such a script runs, not a notice after it has already run.

   Vercel Web Analytics is NOT behind this gate: it is cookieless and keeps no
   visitor id, so it measures every visitor (including the cta_click events)
   whatever they choose here.

   The choice is stored in localStorage under mx_analytics_consent
   ("granted" | "denied"). That entry is strictly necessary: without it the
   banner would reappear on every page. Undecided means nothing loads.

   Reopen the banner from anywhere with window.mxConsent.open() — the privacy
   pages link to it. Withdrawing a grant reloads the page, because a tracker
   that has already loaded cannot be unloaded any other way. */
(function () {
  var GA_ID = 'G-XGGFVEFFWZ';
  var CLARITY_ID = 'yhjkv4kj7h';
  var KEY = 'mx_analytics_consent';
  var loaded = false;

  function read() {
    try { return window.localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function write(v) {
    try { window.localStorage.setItem(KEY, v); } catch (e) {}
  }

  function loadTrackers() {
    if (loaded) return;
    loaded = true;
    var ga = document.createElement('script');
    ga.async = true;
    ga.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(ga);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);

    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', CLARITY_ID);
  }

  var he = (document.documentElement.lang || '').toLowerCase().indexOf('he') === 0;
  var T = he ? {
    label: 'הסכמה למדידה',
    text: 'נשמח למדוד איך משתמשים באתר בעזרת Google Analytics ו-Microsoft Clarity, כדי לשפר אותו. הם יופעלו רק אם תסכימו.',
    more: 'מדיניות הפרטיות',
    moreHref: '/privacy',
    accept: 'מסכימים',
    reject: 'לא, תודה'
  } : {
    label: 'Analytics consent',
    text: 'We would like to measure how the site is used with Google Analytics and Microsoft Clarity, to improve it. They only run if you agree.',
    more: 'Privacy policy',
    moreHref: '/en/privacy',
    accept: 'Accept',
    reject: 'No, thanks'
  };

  var banner = null;
  var padObserver = null;
  var bodyPad = '';

  // Phones: while the bar shows, the page gets its height as bottom padding,
  // so the last of the page (the footer links) can still scroll clear of it.
  function padPage() {
    if (!banner || !narrow) return;
    document.body.style.paddingBottom = banner.offsetHeight + 'px';
  }

  function close() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
    if (padObserver) { padObserver.disconnect(); padObserver = null; }
    window.removeEventListener('resize', padPage);
    if (narrow) document.body.style.paddingBottom = bodyPad;
  }

  function choose(value) {
    var before = read();
    write(value);
    close();
    if (value === 'granted') loadTrackers();
    else if (before === 'granted' && loaded) window.location.reload();
  }

  // Phones: a full-width bar on the bottom edge rather than a floating card, so
  // nothing peeks out around it, and the page is padded by its height while it
  // shows (see padPage). Text stays 14px; the buttons share one row.
  var narrow = !!(window.matchMedia && window.matchMedia('(max-width: 600px)').matches);

  function button(label, value) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    // Accept and reject carry equal visual weight: same size, same shape.
    b.style.cssText = 'font:inherit;font-size:14px;font-weight:700;' +
      (narrow ? 'padding:9px 14px;flex:1 1 0;min-height:44px;' : 'padding:10px 18px;') +
      'border-radius:10px;cursor:pointer;min-width:110px;border:1px solid var(--mx-paper-accent-fill-1);' +
      // #0E7490, not the brand sky #0EA5E9: white on sky is 2.77:1, under the 4.5:1
      // the accessibility statement promises; white on #0E7490 is 5.36:1.
      (value === 'granted' ? 'background:var(--mx-paper-accent-fill-1);color:var(--mx-paper-on-accent-2);' : 'background:var(--mx-paper-surface-1);color:var(--mx-paper-text-1);');
    b.addEventListener('click', function () { choose(value); });
    return b;
  }

  function open() {
    if (banner) return;
    banner = document.createElement('div');
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', T.label);
    banner.dir = he ? 'rtl' : 'ltr';
    banner.style.cssText = 'position:fixed;z-index:2147483000;' +
      (narrow ? 'left:0;right:0;bottom:0;box-sizing:border-box;padding:12px 16px calc(12px + env(safe-area-inset-bottom, 0px));gap:10px;' +
                'border-top:1px solid var(--mx-paper-border-1);border-radius:14px 14px 0 0;box-shadow:0 -8px 24px var(--mx-paper-shadow-3);'
              : 'left:16px;right:16px;bottom:16px;padding:16px 18px;gap:12px;max-width:640px;margin:0 auto;' +
                'border:1px solid var(--mx-paper-border-1);border-radius:14px;box-shadow:0 10px 30px var(--mx-paper-shadow-4);') +
      'background:var(--mx-paper-surface-1);color:var(--mx-paper-text-1);' +
      'font-family:inherit;display:flex;flex-direction:column;';

    var p = document.createElement('p');
    p.style.cssText = 'margin:0;font-size:14px;line-height:' + (narrow ? '1.5' : '1.6') + ';';
    p.appendChild(document.createTextNode(T.text + ' '));
    var a = document.createElement('a');
    a.href = T.moreHref;
    a.textContent = T.more;
    a.style.cssText = 'color:var(--mx-paper-accent-text-5);text-decoration:underline;';
    p.appendChild(a);

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
    row.appendChild(button(T.accept, 'granted'));
    row.appendChild(button(T.reject, 'denied'));

    banner.appendChild(p);
    banner.appendChild(row);
    document.body.appendChild(banner);
    if (narrow) {
      bodyPad = document.body.style.paddingBottom;
      padPage();
      if (window.ResizeObserver) { padObserver = new ResizeObserver(padPage); padObserver.observe(banner); }
      else window.addEventListener('resize', padPage);
    }
  }

  window.mxConsent = { open: open };

  function start() {
    var v = read();
    if (v === 'granted') loadTrackers();
    else if (v !== 'denied') open();
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
