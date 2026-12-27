// Tests for render-tracks.mjs. Plain node:test, no dependencies:
//   node --test scripts/render-tracks.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { esc, rich, list, validate, render, fillSpans } from './render-tracks.mjs';

const real = JSON.parse(readFileSync(new URL('../tracks.json', import.meta.url), 'utf8'));
const clone = () => JSON.parse(JSON.stringify(real));
const page = (markers) => markers.map((m) => `  <!-- tracks:${m} -->\n  <!-- /tracks:${m} -->`).join('\n') + '\n';
const ALL = ['announce', 'chips', 'cards', 'closing'];

test('esc escapes markup, quotes and the & in app URLs', () => {
  assert.equal(esc('a&b<c>"d'), 'a&amp;b&lt;c&gt;&quot;d');
  assert.equal(esc("Brenner & Rector's"), 'Brenner &amp; Rector&#39;s');
});

test('rich isolates {{…}} runs and still escapes them', () => {
  assert.equal(rich('{{1,000+}} שאלות & {{<AI>}}'), '<span class="ltr-iso">1,000+</span> שאלות &amp; <span class="ltr-iso">&lt;AI&gt;</span>');
});

test('list joins one, two and three names', () => {
  assert.equal(list(['א'], ' ו'), 'א');
  assert.equal(list(['ברפואת משפחה', 'ברפואת ילדים'], ' ו'), 'ברפואת משפחה וברפואת ילדים');
  assert.equal(list(['a', 'b', 'c'], ' and '), 'a, b and c');
});

test('validate accepts the shipped list', () => {
  assert.doesNotThrow(() => validate(real));
});

test('validate rejects a bad status, a duplicate id, a non-slug id and a missing field', () => {
  const s = clone(); s.tracks[0].status = 'beta';
  assert.throws(() => validate(s), /status/);
  const d = clone(); d.tracks[1].id = d.tracks[0].id;
  assert.throws(() => validate(d), /duplicate/);
  const n = clone(); n.tracks[0].id = 'Nephro logy';
  assert.throws(() => validate(n), /slug/);
  const m = clone(); delete m.tracks[2].en.blurb;
  assert.throws(() => validate(m), /en\.blurb/);
});

test('cards: a live card is a start-learning button into app sign-up with its bundle; soon cards keep their page link', () => {
  const out = render(real, page(ALL), 'he', 'x');
  assert.match(out, /<article class="track track--live" id="track-nephrology">/);
  assert.match(out, /href="https:\/\/app\.meduxa\.ai\/\?signup=1&amp;src=landing&amp;pl=card&amp;bundle=nephrology" data-track="nephrology" data-track-via="card" aria-describedby="track-nephrology-name"/);
  assert.doesNotMatch(out, /data-cta=/);
  assert.match(out, /<article class="track track--live" id="track-pediatrics">/);
  // The app's course id, not the landing slug.
  assert.match(out, /pl=card&amp;bundle=peds" data-track="pediatrics"/);
  assert.match(out, /pl=card&amp;bundle=cardio" data-track="cardiology"/);
  assert.match(out, /pl=card&amp;bundle=family" data-track="family-medicine"/);
  for (const id of ['geriatrics', 'psychiatry', 'obgyn', 'anesthesia']) assert.match(out, new RegExp(`pl=card&amp;bundle=${id}" data-track="${id}"`));
  assert.doesNotMatch(out, /href="\/(nephrology|pediatrics|cardiology|family-medicine)" data-track="[a-z-]+" data-track-via="card"/);
  assert.match(out, /href="\/orthopedics" data-track="orthopedics"/);
  assert.match(out, /<article class="track track--live" id="track-family-medicine">/);
  assert.match(out, /<article class="track track--soon" id="track-orthopedics">/);
});

test('/en marks Hebrew destination pages, in the pill and in the link description', () => {
  const out = render(real, page(ALL), 'en', 'x');
  assert.match(out, /<span class="track-pill" id="track-orthopedics-lang">Hebrew content<\/span>/);
  assert.match(out, /hreflang="he" aria-describedby="track-orthopedics-name track-orthopedics-lang"/);
});

test('/en sends the nephrology card straight to the app, not to the Hebrew-only page', () => {
  const out = render(real, page(ALL), 'en', 'x');
  assert.match(out, /<a class="track-link" href="https:\/\/app\.meduxa\.ai\/\?signup=1&amp;src=landing&amp;pl=hero&amp;bundle=nephrology" data-track="nephrology" data-track-via="card" data-cta="hero" aria-describedby="track-nephrology-name">/);
  // The override drops pageLang for that card: no pill, no hreflang.
  assert.doesNotMatch(out, /id="track-nephrology-lang"/);
  assert.doesNotMatch(out, /data-track="nephrology" data-track-via="card"[^>]*hreflang/);
});

test('validate: a live track must name its app bundle', () => {
  const b = clone(); delete b.tracks[0].bundle;
  assert.throws(() => validate(b), /bundle/);
  const bad = clone(); bad.tracks[0].bundle = 'Nephro Logy';
  assert.throws(() => validate(bad), /bundle/);
});

test('/en live cards also go to app sign-up with the bundle (no Hebrew-page pill)', () => {
  const out = render(real, page(ALL), 'en', 'x');
  // en keeps per-track placements (cardio_card, peds_hero, ...); every one names its bundle.
  for (const [id, bundle] of [['nephrology', 'nephrology'], ['pediatrics', 'peds'], ['cardiology', 'cardio'], ['family-medicine', 'family']]) {
    assert.match(out, new RegExp(`bundle=${bundle}" data-track="${id}" data-track-via="card"`), id);
  }
  assert.doesNotMatch(out, /id="track-cardiology-lang"/);
});

test('Hebrew page never shows the language pill', () => {
  assert.doesNotMatch(render(real, page(ALL), 'he', 'x'), /-lang"/);
});

test('announce and closing name every soon track, with Hebrew prefixes', () => {
  const out = render(real, page(ALL), 'he', 'x');
  // family medicine is live now: no soon track carries the launch offer, so the bar is empty
  assert.doesNotMatch(out, /class="announce"/);
  assert.match(out, /מתכוננים לבחינה באורתופדיה, ברפואה פנימית או בכירורגיה כללית\?/);
});

test('a new soon entry is one list item: it reaches cards, chips, announce and closing', () => {
  const d = clone(); delete d.planned;
  d.tracks.push({ id: 'internal', status: 'soon', icon: 'family-medicine', launchOffer: true, href: '/internal-medicine',
    he: { name: 'פנימית', inline: 'פנימית', stage: 'שלב א', blurb: 'x', action: 'להרשמה מוקדמת' },
    en: { name: 'Internal medicine', inline: 'internal medicine', stage: 'Stage A', blurb: 'x', action: 'Join' } });
  const out = render(d, page(ALL), 'he', 'x');
  assert.match(out, /id="track-internal"/);
  assert.match(out, /class="hero-track hero-track--soon" href="\/internal-medicine"/);
  assert.match(render(d, page(ALL), 'en', 'x'), /class="hero-track hero-track--soon" href="#track-internal"/);
  assert.match(out, /באורתופדיה או בפנימית/);
  // the entry carries the launch offer, so the bar names it
  assert.match(out, /class="announce"/);
  assert.match(out, /ב<\/?[^>]*>?פנימית|בפנימית/);
});

test('no soon tracks: announce and closing render empty, markers kept', () => {
  const d = clone(); delete d.planned; d.tracks = d.tracks.filter((t) => t.status === 'live');
  const out = render(d, page(ALL), 'he', 'x');
  assert.match(out, /  <!-- tracks:announce -->\n  <!-- \/tracks:announce -->/);
  assert.doesNotMatch(out, /class="announce"/);
  assert.doesNotMatch(out, /pilot-tracks/);
});

test('missing required marker throws; missing announce is skipped', () => {
  assert.throws(() => render(real, page(['chips', 'cards']), 'he', 'p.html'), /p\.html: missing <!-- tracks:closing -->/);
  assert.doesNotThrow(() => render(real, page(['chips', 'cards', 'closing']), 'en', 'x'));
});

test('output is indented to the marker and render is idempotent (what --check relies on)', () => {
  const src = '<div>\n      <!-- tracks:cards -->\n      stale hand edit\n      <!-- /tracks:cards -->\n</div>\n' + page(['chips', 'closing']);
  const once = render(real, src, 'he', 'x');
  assert.doesNotMatch(once, /stale hand edit/);
  assert.match(once, /\n      <article class="track track--live"/);
  assert.equal(render(real, once, 'he', 'x'), once);
});

test('shipped pages are in sync with tracks.json', () => {
  for (const [file, loc] of [['index.html', 'he'], ['en/index.html', 'en']]) {
    const html = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.equal(render(real, html, loc, file), html, file + ' drifted');
  }
});

test('coming-soon chips carry a non-colour marker (clock + words), live chips do not', () => {
  const out = render(real, page(ALL), 'he', 'x');
  assert.match(out, /data-track="orthopedics" data-track-via="chip" data-pack="[^"]*"><svg class="hero-track-icon"[^]*?<\/svg>אורתופדיה<svg class="hero-track-clock"[^]*?<\/svg><span class="hero-track-soon">· בקרוב<\/span><\/a>/);
  assert.doesNotMatch(out, /data-track="nephrology" data-track-via="chip"[^]*?<\/svg>נפרולוגיה<svg/);
  assert.doesNotMatch(out, /data-track="family-medicine" data-track-via="chip"[^]*?<\/svg>רפואת משפחה<svg/);
  assert.doesNotMatch(out, /data-track="pediatrics" data-track-via="chip"[^]*?<\/svg>רפואת ילדים<svg/);
});

test('validate requires an ISO exam date, an exam name and a non-empty sources list', () => {
  const a = clone(); a.tracks[0].exam.date = '12/01/2027';
  assert.throws(() => validate(a), /exam\.date/);
  const b = clone(); delete b.tracks[0].exam.nameHe;
  assert.throws(() => validate(b), /exam\.nameHe/);
  const c = clone(); c.tracks[0].sources = [];
  assert.throws(() => validate(c), /sources/);
  const d = clone(); d.tracks[0].sources[0].kind = 'paper';
  assert.throws(() => validate(d), /kind/);
});

test('validate accepts a track whose exam date is not published yet, but not an empty date', () => {
  const a = clone(); delete a.tracks[0].exam.date;
  assert.doesNotThrow(() => validate(a));
  const b = clone(); b.tracks[0].exam.date = '';
  assert.throws(() => validate(b), /exam\.date/);
  const c = clone(); delete c.tracks[0].exam;
  assert.throws(() => validate(c), /exam is required/);
});

test('the shipped list has the nine tracks, IMA dates and the nephrology page link', () => {
  const by = Object.fromEntries(real.tracks.map((t) => [t.id, t]));
  assert.deepEqual(Object.keys(by).sort(), ['anesthesia', 'cardiology', 'family-medicine', 'geriatrics', 'nephrology', 'obgyn', 'orthopedics', 'pediatrics', 'psychiatry']);
  for (const id of ['orthopedics']) assert.equal(by[id].status, 'soon', id);
  for (const id of ['geriatrics', 'psychiatry', 'obgyn', 'anesthesia']) {
    assert.equal(by[id].status, 'live', id);
    assert.equal(by[id].bundle, id, id);
    assert.equal(by[id].en.href, `https://app.meduxa.ai/?signup=1&src=landing&pl=hero&bundle=${id}`, id);
  }
  for (const id of ['geriatrics', 'psychiatry', 'anesthesia', 'obgyn']) {
    assert.equal(by[id].href, '/' + id, id);
    assert.equal(by[id].launchOffer, undefined, id); // no launch-price promise on these
  }
  // The date values are not pinned here: scripts/check-ima-dates.mjs keeps
  // them in step with the IMA calendar, and a pin would fail its PRs.
  for (const t of real.tracks) {
    if (t.exam.date !== undefined) assert.match(t.exam.date, /^\d{4}-\d{2}-\d{2}$/, t.id);
    assert.ok(t.exam.ima.specialty && t.exam.ima.event, t.id);
  }
  assert.equal(by.nephrology.exam.nameHe, 'בחינה במקצוע-על — חלק א׳');
  assert.equal(by.pediatrics.exam.nameHe, 'בחינת שלב א׳');
  assert.equal(by.nephrology.href, '/nephrology');
  assert.equal(by.nephrology.cta, undefined);
  assert.equal(by.nephrology.en.href, 'https://app.meduxa.ai/?signup=1&src=landing&pl=hero&bundle=nephrology');
  assert.equal(by.nephrology.en.cta, 'hero');
  assert.equal(by.cardiology.status, 'live');
  for (const id of ['cardiology', 'nephrology']) {
    assert.equal(by[id].exam.nameHe, 'בחינה במקצוע-על — חלק א׳');
    assert.equal(by[id].partB.nameHe, 'בחינה במקצוע-על — חלק ב׳');
    assert.ok(by[id].partB.ima.event.endsWith("חלק ב'"));
  }
  assert.equal(by.cardiology.href, '/cardiology');
  assert.ok(!/מחיר השקה/.test(by.cardiology.he.blurb));
});

test('cardiology is live: a live card, out of the launch-price bar and the closing line', () => {
  const html = render(real, page(ALL), 'he', 't');
  assert.match(html, /<article class="track track--live" id="track-cardiology">/);
  assert.match(html, /class="hero-track hero-track--live" href="\/cardiology"/);
  assert.match(html, /href="\/nephrology"/);
  // no soon track carries the launch offer any more (FM is live): no bar
  assert.doesNotMatch(html, /class="announce"/);
  // the closing line names soon tracks only
  assert.match(html, /מתכוננים לבחינה באורתופדיה, ברפואה פנימית או בכירורגיה כללית\?/);
  assert.doesNotMatch(html, /בקרדיולוגיה\? <a href="#tracks">/);
});

test('fillSpans keeps every track card the same size', () => {
  assert.deepEqual(fillSpans(real.tracks), {});
});

test('a Hebrew chip opens the specialty page; an English one jumps to its card', () => {
  const he = render(real, page(ALL), 'he', 'x');
  const en = render(real, page(ALL), 'en', 'x');
  for (const t of real.tracks) {
    assert.match(he, new RegExp(`href="${t.href}" data-track="${t.id}" data-track-via="chip"`), t.id);
    assert.match(en, new RegExp(`href="#track-${t.id}" data-track="${t.id}" data-track-via="chip"`), t.id);
  }
});

test('/en keeps the script that finishes the card entrance before a chip jump', () => {
  assert.match(readFileSync(new URL('../en/index.html', import.meta.url), 'utf8'), /closest\('a\.hero-track'\)/);
});

test('every track has its specialty icon on the card and the chip, hidden from screen readers', () => {
  const out = render(real, page(ALL), 'he', 'x');
  for (const t of real.tracks) {
    assert.match(out, new RegExp(`id="track-${t.id}">\\s*<div class="track-top"><span class="track-icon" data-pack="[^"]*"><svg class="track-icon-svg" aria-hidden="true" focusable="false"`), t.id);
    assert.match(out, new RegExp(`data-track="${t.id}" data-track-via="chip" data-pack="[^"]*"><svg class="hero-track-icon" aria-hidden="true" focusable="false"`), t.id);
  }
  assert.doesNotMatch(out, /<svg[^>]*\swidth="48"/); // the source size is dropped; CSS sizes the icon
});

test('validate refuses a track whose icon file does not exist', () => {
  const a = clone(); a.tracks[0].icon = 'no-such-icon';
  assert.throws(() => validate(a), /icon/);
  const b = clone(); delete b.tracks[0].icon;
  assert.throws(() => validate(b), /icon/);
});

test('the pack label names the pack and its stage, on the card icon and the chip', () => {
  const he = render(real, page(ALL), 'he', 'x');
  assert.match(he, /<span class="track-icon" data-pack="חבילת גריאטריה · שלב א׳">/);
  assert.match(he, /data-track="geriatrics" data-track-via="chip" data-pack="חבילת גריאטריה · שלב א׳">/);
  assert.match(he, /data-pack="חבילת קרדיולוגיה · מקצוע-על, חלקים א׳ וב׳"/);
  const en = render(real, page(ALL), 'en', 'x');
  assert.match(en, /data-pack="Geriatrics pack · Stage A"/);
});

test('planned specialties are coming-soon cards and chips that lead to their existing catalog page', () => {
  assert.deepEqual(real.planned.map((t) => t.id), ['internal-medicine', 'general-surgery']);
  const catalog = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8')).specialties.map((s) => s.id);
  const he = render(real, page(ALL), 'he', 'x');
  for (const t of real.planned) {
    assert.ok(catalog.includes(t.id), t.id);
    assert.match(he, new RegExp(`<article class="track track--soon" id="track-${t.id}">`));
    assert.match(he, new RegExp(`class="hero-track hero-track--soon" href="/${t.id}"`));
  }
  const dup = clone(); dup.planned[0].id = 'nephrology';
  assert.throws(() => validate(dup), /duplicate id/);
  const live = clone(); live.planned[0].status = 'live';
  assert.throws(() => validate(live), /must be "soon"/);
});
