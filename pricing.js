/* Pricing section on the home page ("מסלולים": סקרנים / מתמחים / מומחים), design option B approved by the owner
   2026-12-13 (Framer-inspired night section; the app keeps its own light cards).

   No payment happens here. A paid card links to https://app.meduxa.ai/?signup=1&plan=<plan id>&src=landing: the app
   stashes the plan through signup/login (src/payments/planStash.js in the app repo, id /^[a-z0-9_]{2,64}$/) and opens
   on the order summary, then Grow. The free card is the plain signup link. Every link carries src=landing, so
   /attribution.js adds pg/via at click time like every other app link. No `pl` (placement) value: the app's placement
   list is closed (nav|hero|closing, a DB CHECK) and a new one is an app migration, so these clicks record pl = null.

   OFF BY DEFAULT. Prices, tiers, plan ids and the free tier's limits are NOT decided: everything in PRICING below is a
   placeholder from the design mock. While ENABLED is false the mount stays `hidden`, nothing is rendered and the
   stylesheet is never loaded. For a look, add ?pricing=preview on localhost or on a Vercel branch preview of this repo
   (ignored on meduxa.ai, the main-branch alias and every other host, so the placeholder prices never reach a visitor).

   Before switching it on: real prices + plan ids (the app's `plans` rows) in PRICING, set placeholder:false, then
   ENABLED = true. scripts/pricing.test.mjs pins the rules. */
(function (root) {
  'use strict';

  var ENABLED = false;
  var PREVIEW_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
  // Vercel branch previews of this project (medboard-landing-git-<branch>-orilencovskys-projects.vercel.app), never
  // the main-branch alias and never meduxa.ai.
  var VERCEL_PREVIEW_RE = /^medboard-landing-git-(?!main-)[a-z0-9-]+-orilencovskys-projects\.vercel\.app$/;
  var APP = 'https://app.meduxa.ai/';
  var PLAN_ID_RE = /^[a-z0-9_]{2,64}$/; // same rule as the app's planStash

  // ===== PLACEHOLDER DATA: sample prices from the design mock, not decided. Plan ids are invented until the app's
  // `plans.tier` migration exists. Totals are one payment in shekels, VAT included. =====
  var PRICING = {
    placeholder: true,
    durations: [1, 3, 6, 12],          // months, in toggle order
    defaultMonths: 6,
    durationLabel: { 1: 'חודש', 3: '3 חודשים', 6: '6 חודשים', 12: 'שנה' },
    durationFor: { 1: 'לחודש', 3: 'ל-3 חודשים', 6: 'ל-6 חודשים', 12: 'לשנה' },
    tiers: [
      {
        id: 'free', name: 'סקרנים', who: 'להכיר את המאגר', free: true,
        items: [['question', '5 שאלות ביום, עד 40 בסך הכול'], ['chat', '2 הודעות לסוקרטס ביום'], ['book', '5 ערכים בספרייה בחודש']],
        cta: 'להתחיל בחינם'
      },
      {
        id: 'basic', name: 'מתמחים', who: 'הכנה מלאה למבחן', recommended: true, includes: 'כל מה שבסקרנים, ועוד:',
        totals: { 1: 199, 3: 479, 6: 790, 12: 950 },
        planIds: { 1: 'basic_30', 3: 'basic_90', 6: 'basic_180', 12: 'basic_365' },
        items: [['question', 'עד 200 שאלות ביום, 3,000 בחודש'], ['chat', '20 הודעות לסוקרטס ביום'], ['book', 'כל הספרייה'], ['calendar', 'לוח זמנים ללימוד מותאם אישית']],
        cta: 'להתחיל עם מתמחים'
      },
      {
        id: 'premium', name: 'מומחים', who: 'בלי מגבלות, בכל מקום', includes: 'כל מה שבמתמחים, ועוד:',
        totals: { 1: 269, 3: 649, 6: 1069, 12: 1290 },
        planIds: { 1: 'premium_30', 3: 'premium_90', 6: 'premium_180', 12: 'premium_365' },
        items: [['infinity', 'שאלות ללא מכסה יומית *'], ['chat', '100 הודעות לסוקרטס ביום'], ['plug', 'חיבור ל-Claude ול-ChatGPT']],
        cta: 'להתחיל עם מומחים'
      }
    ],
    fine: 'המחירים כוללים מע״מ. * שימוש הוגן: עד 1,000 שאלות ביום.'
  };
  // ===== end of placeholder data =====

  var ICONS = {
    question: '<path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="10"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    infinity: '<path d="M12 12c-2-2.7-4-4-6-4a4 4 0 0 0 0 8c2 0 4-1.3 6-4zm0 0c2 2.7 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.3-6 4z"/>',
    plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 0 1-12 0V8z"/>'
  };

  // Per-month price shown on the card: rounded UP (never promise less than the real total / months).
  function perMonth(total, months) { return Math.ceil(total / months); }
  // Saving against the one-month price of the SAME tier, rounded DOWN (never overstate it). Matches the app's cards.
  function savingPct(tier, months) {
    if (!tier.totals || months === 1 || !(tier.totals[1] > 0)) return 0;
    var pct = Math.floor((1 - (tier.totals[months] / months) / tier.totals[1]) * 100);
    return pct > 0 ? pct : 0;
  }
  function shekels(n) { return '₪' + Number(n).toLocaleString('en-US'); }

  function signupHref(planId) {
    var u = new URL(APP);
    u.searchParams.set('signup', '1');
    if (planId) u.searchParams.set('plan', planId);
    u.searchParams.set('src', 'landing');
    return u.toString();
  }
  function hrefFor(tier, months) { return signupHref(tier.free ? null : tier.planIds[months]); }

  // Problems in a PRICING object (empty = usable). Rendering refuses data that fails this.
  function validate(p) {
    var errs = [];
    if (!p || !Array.isArray(p.tiers) || !Array.isArray(p.durations)) return ['shape'];
    if (p.durations.indexOf(p.defaultMonths) === -1) errs.push('defaultMonths not in durations');
    var seen = {};
    p.tiers.forEach(function (t) {
      if (t.free) return;
      p.durations.forEach(function (m) {
        var total = t.totals && t.totals[m], id = t.planIds && t.planIds[m];
        if (!(typeof total === 'number' && total > 0 && isFinite(total))) errs.push(t.id + ' ' + m + 'm: price');
        if (typeof id !== 'string' || !PLAN_ID_RE.test(id)) errs.push(t.id + ' ' + m + 'm: plan id');
        else if (seen[id]) errs.push('duplicate plan id ' + id);
        else seen[id] = true;
      });
    });
    if (p.tiers.filter(function (t) { return t.recommended; }).length > 1) errs.push('more than one recommended tier');
    return errs;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function icon(k) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[k] || '') + '</svg>';
  }

  // The tier whose saving the toggle shows (the recommended one, else the first paid one).
  function savingTier(p) {
    var paid = p.tiers.filter(function (t) { return !t.free; });
    return paid.filter(function (t) { return t.recommended; })[0] || paid[0] || null;
  }

  function priceParts(p, tier, months) {
    if (tier.free) return { price: shekels(0), unit: 'תמיד', billing: 'בלי כרטיס אשראי' };
    var total = tier.totals[months];
    return {
      price: shekels(perMonth(total, months)),
      unit: 'לחודש',
      // LRI..PDI keep "₪1,069" in that order inside the Hebrew line (else it shows as 1,069₪)
      billing: months === 1 ? 'תשלום אחד לחודש' : '\u2066' + shekels(total) + '\u2069 בתשלום אחד ' + p.durationFor[months]
    };
  }

  function sectionHtml(p, months) {
    var st = savingTier(p);
    var seg = p.durations.map(function (m) {
      var pct = st ? savingPct(st, m) : 0;
      return '<label><input type="radio" name="mxp-months" value="' + m + '"' + (m === months ? ' checked' : '') + '>' +
        '<span>' + esc(p.durationLabel[m]) + '</span>' +
        (pct ? '<small><span class="mxp-sr">חיסכון של </span><bdi>−' + pct + '%</bdi></small>' : '') + '</label>';
    }).join('');
    var cards = p.tiers.map(function (t) {
      var pp = priceParts(p, t, months);
      return '<article class="mxp-tier' + (t.recommended ? ' mxp-rec' : '') + '" data-tier="' + esc(t.id) + '" aria-labelledby="mxp-h-' + esc(t.id) + '">' +
        '<div class="mxp-top"><div><h3 id="mxp-h-' + esc(t.id) + '">' + esc(t.name) + '</h3><p class="mxp-who">' + esc(t.who) + '</p></div>' +
        (t.recommended ? '<span class="mxp-tag">מומלץ</span>' : '') + '</div>' +
        '<div class="mxp-rule"></div>' +
        '<p class="mxp-price"><bdi data-mxp="price">' + pp.price + '</bdi><span>' + esc(pp.unit) + '</span></p>' +
        '<p class="mxp-billing" data-mxp="billing">' + esc(pp.billing) + '</p>' +
        '<div class="mxp-rule"></div>' +
        (t.includes ? '<p class="mxp-incl">' + esc(t.includes) + '</p>' : '') +
        '<ul>' + t.items.map(function (it) { return '<li>' + icon(it[0]) + '<span>' + esc(it[1]) + '</span></li>'; }).join('') + '</ul>' +
        '<a class="mxp-cta" data-mxp="cta" href="' + esc(hrefFor(t, months)) + '">' + esc(t.cta) + '</a>' +
        '</article>';
    }).join('');
    return '<section id="pricing" class="mxp" aria-labelledby="mxp-title"><div class="mxp-in">' +
      '<h2 id="mxp-title" class="mxp-t">מסלולים</h2>' +
      '<p class="mxp-s">מתחילים בחינם. בוחרים מסלול כדי לתרגל יותר ולפתוח את כל הכלים.</p>' +
      '<fieldset class="mxp-seg"><legend class="mxp-sr">משך המסלול</legend>' + seg + '</fieldset>' +
      '<div class="mxp-tiers">' + cards + '</div>' +
      '<div class="mxp-strip"><p class="mxp-strip-h">יש לך קוד?</p><p>קוד הזמנה ממחלקה, מקורס או מחבר פותח גישה בלי תשלום. מזינים אותו בהרשמה.</p>' +
      '<a class="mxp-strip-cta" href="' + esc(signupHref(null)) + '">להזנת קוד</a></div>' +
      '<p class="mxp-fine">' + esc(p.fine) + '</p>' +
      '</div></section>';
  }

  // Updates prices, billing lines and CTA links in place (no re-render: focus stays on the radio).
  function applyMonths(host, p, months) {
    p.tiers.forEach(function (t) {
      var card = host.querySelector('[data-tier="' + t.id + '"]');
      if (!card) return;
      var pp = priceParts(p, t, months);
      card.querySelector('[data-mxp="price"]').textContent = pp.price;
      card.querySelector('[data-mxp="billing"]').textContent = pp.billing;
      card.querySelector('[data-mxp="cta"]').setAttribute('href', hrefFor(t, months));
    });
  }

  function isOn(enabled, loc) {
    if (enabled) return true;
    try {
      var u = new URL(loc.href);
      var host = PREVIEW_HOSTS.indexOf(u.hostname) !== -1 || VERCEL_PREVIEW_RE.test(u.hostname);
      return host && u.searchParams.get('pricing') === 'preview';
    } catch (e) { return false; }
  }

  function init(doc, loc) {
    var host = doc.getElementById('pricing-mount');
    if (!host) return;
    host.hidden = true;
    if (!isOn(ENABLED, loc) || validate(PRICING).length) return;
    try {
      var link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/pricing.css';
      doc.head.appendChild(link);
      host.innerHTML = sectionHtml(PRICING, PRICING.defaultMonths);
      host.addEventListener('change', function (e) {
        var t = e.target;
        if (t && t.name === 'mxp-months') applyMonths(host, PRICING, Number(t.value));
      });
      host.hidden = false;
    } catch (e) {
      host.hidden = true;
      host.innerHTML = '';
    }
  }

  root.MeduxaPricing = {
    PRICING: PRICING, PLAN_ID_RE: PLAN_ID_RE, perMonth: perMonth, savingPct: savingPct, signupHref: signupHref,
    hrefFor: hrefFor, validate: validate, sectionHtml: sectionHtml, isOn: isOn, enabled: function () { return ENABLED; }
  };

  if (typeof document === 'undefined') return;
  var run = function () { init(document, root.location); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})(typeof window !== 'undefined' ? window : this);
