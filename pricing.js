/* Pricing section on each specialty page (סקרנים / מתמחים / מומחים), design option B approved by the owner 2026-12-13
   (Framer-inspired night section; the app keeps its own light cards).

   Prices differ per specialty (owner 2026-12-13); the tiers' limits are the same everywhere. So:
   - the NUMBERS are read live from the app, GET https://app.meduxa.ai/api/public-plans (the same list as /prices),
     filtered to this page's exam codes (EXAMS_BY_PAGE, keyed by <html data-page>). A price changed in the app's
     `plans` table shows here without a landing change;
   - the WORDS (tier names, what each tier includes) are shared, in TIERS below.
   The home page has no section: its #tracks cards lead to the specialty pages.

   What the API must return for this to show (app side, NOT live yet): each plan's `id` (for the link) and `tier`
   ('basic' | 'premium'), next to exam, durationDays and priceAgorot. Plans without them are ignored, so until the app
   adds them the section never shows, even when switched on.

   No payment happens here. A paid card links to https://app.meduxa.ai/?signup=1&plan=<plan id>&src=landing: the app
   stashes the plan through signup/login (src/payments/planStash.js in the app repo, id /^[a-z0-9_]{2,64}$/) and opens
   on the order summary, then Grow. The free card is the plain signup link; the code line has no button (a code is
   entered at signup). While the section shows, the page's closing sign-up band (#start) is hidden. Every link carries
   src=landing, so /attribution.js adds pg/via at click time. No `pl`: the app's placement list is closed.

   Shown only with something real to show: off, a failed read, no plan for this exam, or a paid tier with no plan keeps
   the mount hidden and empty (never a zero, never an invented price). pricing.css is loaded only when it renders.

   OFF BY DEFAULT (ENABLED). For a look, add ?pricing=preview on localhost or on a Vercel branch preview of this repo:
   it renders SAMPLE_PLANS (the API's CORS allows only https://meduxa.ai, and the plans do not exist yet). Ignored on
   meduxa.ai, the main-branch alias and every other host. scripts/pricing.test.mjs pins the rules. */
(function (root) {
  'use strict';

  var ENABLED = false;
  var ENDPOINT = 'https://app.meduxa.ai/api/public-plans';
  var FETCH_TIMEOUT_MS = 8000;
  var PREVIEW_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
  // Vercel branch previews of this project (medboard-landing-git-<branch>-orilencovskys-projects.vercel.app), never
  // the main-branch alias and never meduxa.ai.
  var VERCEL_PREVIEW_RE = /^medboard-landing-git-(?!main-)[a-z0-9-]+-orilencovskys-projects\.vercel\.app$/;
  var APP = 'https://app.meduxa.ai/';
  var PLAN_ID_RE = /^[a-z0-9_]{2,64}$/; // same rule as the app's planStash

  // <html data-page> of a specialty page -> the exam codes its plans are sold under (the app's courses.exam_codes,
  // read 2026-12-13). A new specialty page needs its line here.
  var EXAMS_BY_PAGE = {
    nephrology: ['specialty_nephro', 'nephrology'],
    pediatrics: ['specialty_peds', 'medicine_year_a', 'peds'],
    cardiology: ['cardio'],
    'family-medicine': ['family'],
    geriatrics: ['geriatrics'],
    psychiatry: ['psychiatry'],
    anesthesia: ['anesthesia'],
    obgyn: ['obgyn'],
    orthopedics: ['orthopedics']
  };

  // Durations the toggle knows (days -> months and labels). A plan of any other length is not shown.
  var DURATIONS = {
    30: { months: 1, label: 'חודש', forLabel: 'לחודש' },
    90: { months: 3, label: '3 חודשים', forLabel: 'ל-3 חודשים' },
    180: { months: 6, label: '6 חודשים', forLabel: 'ל-6 חודשים' },
    365: { months: 12, label: 'שנה', forLabel: 'לשנה' }
  };
  var DEFAULT_DAYS = 180;

  // Shared tier copy, the same on every specialty page. PLACEHOLDER: the limits are from the design mock, not decided.
  var TIERS = [
    {
      id: 'free', name: 'סקרנים', who: 'להכיר את המאגר', free: true,
      items: [['question', '5 שאלות ביום, עד 40 בסך הכול'], ['chat', '2 הודעות לסוקרטס ביום'], ['book', '5 ערכים בספרייה בחודש']],
      cta: 'להרשמה בחינם'
    },
    {
      id: 'basic', name: 'מתמחים', who: 'הכנה מלאה למבחן', recommended: true, includes: 'כל מה שבסקרנים, ועוד:',
      items: [['question', 'עד 200 שאלות ביום, 3,000 בחודש'], ['chat', '20 הודעות לסוקרטס ביום'], ['book', 'כל הספרייה'], ['calendar', 'לוח זמנים ללימוד מותאם אישית']],
      cta: 'לבחירת מסלול'
    },
    {
      id: 'premium', name: 'מומחים', who: 'בלי מגבלות, בכל מקום', includes: 'כל מה שבמתמחים, ועוד:',
      items: [['infinity', 'שאלות ללא מכסה יומית *'], ['chat', '100 הודעות לסוקרטס ביום'], ['plug', 'חיבור ל-Claude ול-ChatGPT']],
      cta: 'לבחירת מסלול'
    }
  ];
  var FINE = 'המחירים כוללים מע״מ. * שימוש הוגן: עד 1,000 שאלות ביום.';

  // PREVIEW ONLY: sample plans in the API's shape (prices from the design mock), used for ?pricing=preview and never
  // on the live site. Every exam code gets the same sample numbers.
  var SAMPLE_PRICES = { basic: { 30: 199, 90: 479, 180: 790, 365: 950 }, premium: { 30: 269, 90: 649, 180: 1069, 365: 1290 } };
  function samplePlans(exam) {
    var out = [];
    ['basic', 'premium'].forEach(function (tier) {
      Object.keys(SAMPLE_PRICES[tier]).forEach(function (d) {
        out.push({ id: 'sample_' + tier + '_' + d, tier: tier, exam: exam, durationDays: Number(d), priceAgorot: SAMPLE_PRICES[tier][d] * 100, maxInstallments: 1, label: { he: '', en: '' } });
      });
    });
    return out;
  }

  var ICONS = {
    question: '<path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="10"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    infinity: '<path d="M12 12c-2-2.7-4-4-6-4a4 4 0 0 0 0 8c2 0 4-1.3 6-4zm0 0c2 2.7 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.3-6 4z"/>',
    plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 0 1-12 0V8z"/>'
  };

  function isCount(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n >= 0; }

  /* API payload + this page's exam codes -> the model the section draws, or null (= stay hidden).
     model = { days: [30, 90, ...] (toggle order), defaultDays, tiers: { basic: {30: plan, ...}, premium: {...} } }
     A plan counts only with a valid id, a known tier and a known duration. A duration is offered only when EVERY paid
     tier has a plan for it; with two plans for one tier and duration (two exam codes of one course), the cheaper wins. */
  function buildModel(payload, examCodes) {
    if (!payload || payload.ok !== true || !Array.isArray(payload.plans) || !Array.isArray(examCodes) || !examCodes.length) return null;
    var byTier = { basic: {}, premium: {} };
    payload.plans.forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      if (examCodes.indexOf(p.exam) === -1) return;
      if (!Object.prototype.hasOwnProperty.call(byTier, p.tier)) return;
      if (typeof p.id !== 'string' || !PLAN_ID_RE.test(p.id)) return;
      if (!Object.prototype.hasOwnProperty.call(DURATIONS, String(p.durationDays))) return;
      if (!isCount(p.priceAgorot) || p.priceAgorot <= 0) return;
      var cur = byTier[p.tier][p.durationDays];
      if (!cur || p.priceAgorot < cur.priceAgorot) byTier[p.tier][p.durationDays] = { id: p.id, priceAgorot: p.priceAgorot, durationDays: p.durationDays };
    });
    var days = Object.keys(DURATIONS).map(Number).filter(function (d) { return byTier.basic[d] && byTier.premium[d]; });
    if (!days.length) return null;
    return { days: days, defaultDays: days.indexOf(DEFAULT_DAYS) !== -1 ? DEFAULT_DAYS : days[days.length - 1], tiers: byTier };
  }

  // Per-month price shown on the card: rounded UP (never promise less than total / months).
  function perMonthAgorot(plan) { return Math.ceil(plan.priceAgorot / DURATIONS[plan.durationDays].months / 100) * 100; }
  // Saving against the SAME tier's shortest offered plan, per month, rounded DOWN (never overstate). Like the app's cards.
  function savingPct(model, tier, days) {
    var base = model.tiers[tier][model.days[0]], plan = model.tiers[tier][days];
    if (!base || !plan || days === model.days[0]) return 0;
    var baseMonthly = base.priceAgorot / DURATIONS[base.durationDays].months;
    var monthly = plan.priceAgorot / DURATIONS[days].months;
    var pct = Math.floor((1 - monthly / baseMonthly) * 100);
    return pct > 0 ? pct : 0;
  }
  function shekels(agorot) {
    var n = agorot / 100;
    return '₪' + n.toLocaleString('en-US', { minimumFractionDigits: agorot % 100 ? 2 : 0, maximumFractionDigits: 2 });
  }

  function signupHref(planId) {
    var u = new URL(APP);
    u.searchParams.set('signup', '1');
    if (planId) u.searchParams.set('plan', planId);
    u.searchParams.set('src', 'landing');
    return u.toString();
  }
  function hrefFor(model, tier, days) { return signupHref(tier.free ? null : model.tiers[tier.id][days].id); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function icon(k) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[k] || '') + '</svg>';
  }

  function priceParts(model, tier, days) {
    if (tier.free) return { price: shekels(0), unit: 'תמיד', billing: 'בלי כרטיס אשראי' };
    var plan = model.tiers[tier.id][days];
    return {
      price: shekels(perMonthAgorot(plan)),
      unit: 'לחודש',
      // LRI..PDI keep "₪1,069" in that order inside the Hebrew line (else it shows as 1,069₪)
      billing: DURATIONS[days].months === 1 ? 'תשלום אחד לחודש' : '⁦' + shekels(plan.priceAgorot) + '⁩ בתשלום אחד ' + DURATIONS[days].forLabel
    };
  }

  function sectionHtml(model, days) {
    var seg = model.days.map(function (d) {
      var pct = savingPct(model, 'basic', d);
      return '<label><input type="radio" name="mxp-months" value="' + d + '"' + (d === days ? ' checked' : '') + '>' +
        '<span>' + esc(DURATIONS[d].label) + '</span>' +
        (pct ? '<small><span class="mxp-sr">חיסכון של </span><bdi>−' + pct + '%</bdi></small>' : '') + '</label>';
    }).join('');
    var cards = TIERS.map(function (t) {
      var pp = priceParts(model, t, days);
      return '<article class="mxp-tier' + (t.recommended ? ' mxp-rec' : '') + '" data-tier="' + esc(t.id) + '" aria-labelledby="mxp-h-' + esc(t.id) + '">' +
        '<div class="mxp-top"><div><h3 id="mxp-h-' + esc(t.id) + '">' + esc(t.name) + '</h3><p class="mxp-who">' + esc(t.who) + '</p></div>' +
        (t.recommended ? '<span class="mxp-tag">מומלץ</span>' : '') + '</div>' +
        '<div class="mxp-rule"></div>' +
        '<p class="mxp-price"><bdi data-mxp="price">' + esc(pp.price) + '</bdi><span>' + esc(pp.unit) + '</span></p>' +
        '<p class="mxp-billing" data-mxp="billing">' + esc(pp.billing) + '</p>' +
        '<div class="mxp-rule"></div>' +
        (t.includes ? '<p class="mxp-incl">' + esc(t.includes) + '</p>' : '') +
        '<ul>' + t.items.map(function (it) { return '<li>' + icon(it[0]) + '<span>' + esc(it[1]) + '</span></li>'; }).join('') + '</ul>' +
        '<a class="' + (t.recommended ? 'btn' : 'mxp-ghost') + '" data-mxp="cta" href="' + esc(hrefFor(model, t, days)) + '">' + esc(t.cta) + '</a>' +
        '</article>';
    }).join('');
    return '<section id="pricing" class="sec mxp" aria-labelledby="mxp-title"><div class="wrap">' +
      '<div class="sec-head"><h2 id="mxp-title">מחירים</h2>' +
      '<p>מתחילים בחינם. בוחרים מסלול כדי לתרגל יותר ולפתוח את כל הכלים.</p></div>' +
      '<fieldset class="mxp-seg"><legend class="mxp-sr">משך המסלול</legend>' + seg + '</fieldset>' +
      '<div class="mxp-tiers">' + cards + '</div>' +
      '<p class="mxp-code">יש לכם קוד הצטרפות ממחלקה, מקורס או מחבר? הוא פותח גישה בלי תשלום, ומזינים אותו בהרשמה.</p>' +
      '<p class="mxp-fine">' + esc(FINE) + '</p>' +
      '</div></section>';
  }

  // Updates prices, billing lines and CTA links in place (no re-render: focus stays on the radio).
  function applyDays(host, model, days) {
    TIERS.forEach(function (t) {
      var card = host.querySelector('[data-tier="' + t.id + '"]');
      if (!card) return;
      var pp = priceParts(model, t, days);
      card.querySelector('[data-mxp="price"]').textContent = pp.price;
      card.querySelector('[data-mxp="billing"]').textContent = pp.billing;
      card.querySelector('[data-mxp="cta"]').setAttribute('href', hrefFor(model, t, days));
    });
  }

  function isPreview(loc) {
    try {
      var u = new URL(loc.href);
      var host = PREVIEW_HOSTS.indexOf(u.hostname) !== -1 || VERCEL_PREVIEW_RE.test(u.hostname);
      return host && u.searchParams.get('pricing') === 'preview';
    } catch (e) { return false; }
  }

  function loadPlans(fetchFn) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, FETCH_TIMEOUT_MS);
    return fetchFn(ENDPOINT, { credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (j) { clearTimeout(timer); return j; });
  }

  function mount(doc, host, model) {
    try {
      var link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/pricing.css';
      doc.head.appendChild(link);
      host.innerHTML = sectionHtml(model, model.defaultDays);
      host.addEventListener('change', function (e) {
        var t = e.target;
        if (t && t.name === 'mxp-months') applyDays(host, model, Number(t.value));
      });
      host.hidden = false;
      // The nav link to #pricing ships hidden in the page; show it only with the section.
      var navLink = doc.getElementById('pricing-nav');
      if (navLink) navLink.hidden = false;
      // The closing sign-up band (#start) repeats the same sign-up action and says new sign-ups need a code: the
      // pricing section replaces it while it shows (one sign-up path per page, no contradicting line).
      var closing = doc.getElementById('start');
      if (closing) closing.hidden = true;
    } catch (e) {
      host.hidden = true;
      host.innerHTML = '';
    }
  }

  // Returns a promise (for tests); never throws.
  function init(doc, loc, fetchFn) {
    var host = doc.getElementById('pricing-mount');
    if (!host) return Promise.resolve();
    host.hidden = true;
    var page = doc.documentElement && doc.documentElement.getAttribute('data-page');
    var exams = Object.prototype.hasOwnProperty.call(EXAMS_BY_PAGE, page) ? EXAMS_BY_PAGE[page] : null;
    if (!exams) return Promise.resolve();
    var preview = isPreview(loc);
    if (!ENABLED && !preview) return Promise.resolve();
    var got = preview ? Promise.resolve({ ok: true, plans: samplePlans(exams[0]) }) : (typeof fetchFn === 'function' ? loadPlans(fetchFn) : Promise.resolve(null));
    return got.then(function (payload) {
      var model = buildModel(payload, exams);
      if (model) mount(doc, host, model);
    }).catch(function () { host.hidden = true; host.innerHTML = ''; });
  }

  root.MeduxaPricing = {
    EXAMS_BY_PAGE: EXAMS_BY_PAGE, DURATIONS: DURATIONS, TIERS: TIERS, PLAN_ID_RE: PLAN_ID_RE, buildModel: buildModel,
    perMonthAgorot: perMonthAgorot, savingPct: savingPct, shekels: shekels, signupHref: signupHref, hrefFor: hrefFor,
    sectionHtml: sectionHtml, samplePlans: samplePlans, isPreview: isPreview, init: init, enabled: function () { return ENABLED; }
  };

  if (typeof document === 'undefined') return;
  var run = function () { init(document, root.location, root.fetch && root.fetch.bind(root)); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})(typeof window !== 'undefined' ? window : this);
