// pricing.js: the specialty pages' pricing section (off by default, prices live from the app).
// Run: node --test scripts/pricing.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
const src = read('pricing.js');

const ctxBase = () => ({ URL, Math, Number, String, isFinite, Array, Object, Promise, setTimeout, clearTimeout });
function load(patch) {
  const ctx = ctxBase();
  vm.runInNewContext(patch ? patch(src) : src, ctx);
  return ctx.MeduxaPricing;
}
const P = load();

// An API payload in the contract this section needs (id + tier on each plan).
const plan = (id, tier, exam, days, shekels) => ({ id, tier, exam, durationDays: days, priceAgorot: shekels * 100, maxInstallments: 1, label: { he: '', en: '' } });
const NEPHRO = { ok: true, plans: [
  plan('nb30', 'basic', 'nephrology', 30, 199), plan('nb90', 'basic', 'nephrology', 90, 479),
  plan('nb180', 'basic', 'nephrology', 180, 790), plan('nb365', 'basic', 'nephrology', 365, 950),
  plan('np30', 'premium', 'nephrology', 30, 269), plan('np90', 'premium', 'nephrology', 90, 649),
  plan('np180', 'premium', 'nephrology', 180, 1069), plan('np365', 'premium', 'nephrology', 365, 1290),
  plan('pb180', 'basic', 'peds', 180, 590), plan('pp180', 'premium', 'peds', 180, 890),
] };
const NEPHRO_CODES = ['specialty_nephro', 'nephrology'];

test('ships switched OFF; tier copy is marked placeholder; preview data is marked preview-only', () => {
  assert.match(src, /\n  var ENABLED = false;\n/);
  assert.equal(P.enabled(), false);
  assert.match(src, /PLACEHOLDER: the limits are from the design mock/);
  assert.match(src, /PREVIEW ONLY: sample plans/);
});

test('every specialty page has its exam codes, and only those pages', () => {
  const ids = readdirSync(root + 'specialties').filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(read('specialties/' + f)).trackId).sort();
  assert.deepEqual(Object.keys(P.EXAMS_BY_PAGE).sort(), ids);
  assert.deepEqual([...P.EXAMS_BY_PAGE.nephrology], NEPHRO_CODES);
});

test('preview only on localhost or a Vercel branch preview with ?pricing=preview, never on the live site', () => {
  const on = (href) => P.isPreview({ href });
  assert.equal(on('http://localhost:4173/nephrology?pricing=preview'), true);
  assert.equal(on('http://127.0.0.1:8080/?pricing=preview'), true);
  assert.equal(on('https://medboard-landing-git-feat-pricing-1ffecd-orilencovskys-projects.vercel.app/nephrology?pricing=preview'), true);
  assert.equal(on('http://localhost:4173/nephrology'), false);
  assert.equal(on('https://meduxa.ai/nephrology?pricing=preview'), false);
  assert.equal(on('https://www.meduxa.ai/?pricing=preview'), false);
  assert.equal(on('https://localhost.evil.example/?pricing=preview'), false);
  assert.equal(on('https://medboard-landing-git-main-orilencovskys-projects.vercel.app/?pricing=preview'), false);
  assert.equal(on('https://medboard-landing-orilencovskys-projects.vercel.app/?pricing=preview'), false);
  assert.equal(on('https://evil-git-x-orilencovskys-projects.vercel.app/?pricing=preview'), false);
  assert.equal(on('https://medboard-landing-git-x-orilencovskys-projects.vercel.app.evil.com/?pricing=preview'), false);
});

test('buildModel: only this page\'s exam codes; default 6 months', () => {
  const m = P.buildModel(NEPHRO, NEPHRO_CODES);
  assert.deepEqual([...m.days], [30, 90, 180, 365]);
  assert.equal(m.defaultDays, 180);
  assert.equal(m.tiers.basic[180].id, 'nb180');
  const peds = P.buildModel(NEPHRO, ['specialty_peds', 'medicine_year_a', 'peds']);
  assert.deepEqual([...peds.days], [180]);
  assert.equal(peds.tiers.basic[180].priceAgorot, 59000);
});

test('buildModel: nothing real to show = null (section stays hidden)', () => {
  assert.equal(P.buildModel(null, NEPHRO_CODES), null);
  assert.equal(P.buildModel({ ok: false }, NEPHRO_CODES), null);
  assert.equal(P.buildModel({ ok: true, plans: [] }, NEPHRO_CODES), null);
  assert.equal(P.buildModel(NEPHRO, ['cardio']), null, 'no plan for this exam');
  // today's API: no id, no tier
  const today = { ok: true, plans: NEPHRO.plans.map(({ id, tier, ...rest }) => rest) };
  assert.equal(P.buildModel(today, NEPHRO_CODES), null);
  // only one paid tier priced
  assert.equal(P.buildModel({ ok: true, plans: NEPHRO.plans.filter((p) => p.tier === 'basic') }, NEPHRO_CODES), null);
});

test('buildModel: drops bad plans; a duration needs both paid tiers; cheaper of two codes wins', () => {
  const m = P.buildModel({ ok: true, plans: [
    plan('ok_b180', 'basic', 'nephrology', 180, 790), plan('ok_p180', 'premium', 'nephrology', 180, 1069),
    plan('cheap_b180', 'basic', 'specialty_nephro', 180, 700),
    plan('b30', 'basic', 'nephrology', 30, 199), // no premium 30 -> 30 days not offered
    plan('Bad-Id', 'basic', 'nephrology', 90, 479), plan('p90', 'premium', 'nephrology', 90, 649),
    plan('weird', 'basic', 'nephrology', 45, 300), plan('x', 'gold', 'nephrology', 365, 1),
    plan('zero', 'premium', 'nephrology', 365, 0), { ...plan('neg', 'basic', 'nephrology', 365, 5), priceAgorot: -1 },
  ] }, NEPHRO_CODES);
  assert.deepEqual([...m.days], [180]);
  assert.equal(m.tiers.basic[180].id, 'cheap_b180');
});

test('per-month rounds UP to a whole shekel, saving rounds DOWN vs the tier\'s shortest plan (mock: 19/33/60%)', () => {
  const m = P.buildModel(NEPHRO, NEPHRO_CODES);
  assert.equal(P.perMonthAgorot(m.tiers.basic[180]), 13200);
  assert.equal(P.perMonthAgorot(m.tiers.basic[365]), 8000);
  assert.deepEqual([30, 90, 180, 365].map((d) => P.savingPct(m, 'basic', d)), [0, 19, 33, 60]);
  assert.equal(P.shekels(79000), '₪790');
  assert.equal(P.shekels(106950), '₪1,069.50');
});

test('links: paid = app signup with the real plan id; free = plain signup; all src=landing, no invite, no pl', () => {
  const m = P.buildModel(NEPHRO, NEPHRO_CODES);
  const [free, basic, premium] = P.TIERS;
  assert.equal(P.hrefFor(m, basic, 180), 'https://app.meduxa.ai/?signup=1&plan=nb180&src=landing');
  assert.equal(P.hrefFor(m, premium, 365), 'https://app.meduxa.ai/?signup=1&plan=np365&src=landing');
  assert.equal(P.hrefFor(m, free, 180), 'https://app.meduxa.ai/?signup=1&src=landing');
  for (const t of P.TIERS) for (const d of m.days) {
    const u = new URL(P.hrefFor(m, t, d));
    assert.equal(u.origin, 'https://app.meduxa.ai');
    assert.equal(u.searchParams.get('src'), 'landing');
    assert.equal(u.searchParams.get('invite'), null);
    assert.equal(u.searchParams.get('pl'), null);
  }
});

test('markup: fieldset + legend radios, 6 months checked, svg icons hidden from AT, no emoji, isolated amount', () => {
  const html = P.sectionHtml(P.buildModel(NEPHRO, NEPHRO_CODES), 180);
  assert.match(html, /<fieldset class="mxp-seg"><legend class="mxp-sr">משך המסלול<\/legend>/);
  assert.equal((html.match(/type="radio" name="mxp-months"/g) || []).length, 4);
  assert.match(html, /value="180" checked/);
  assert.equal((html.match(/ checked/g) || []).length, 1);
  assert.equal((html.match(/<svg /g) || []).length, (html.match(/aria-hidden="true"/g) || []).length);
  assert.doesNotMatch(html, /\p{Extended_Pictographic}/u);
  assert.match(html, /href="https:\/\/app\.meduxa\.ai\/\?signup=1&amp;plan=nb180&amp;src=landing"/);
  assert.match(html, /₪132<\/bdi><span>לחודש/);
  assert.match(html, /⁦₪790⁩ בתשלום אחד ל-6 חודשים/);
});

test('pages: every specialty page has one hidden mount + one script; the home pages have none', () => {
  for (const f of readdirSync(root + 'specialties').filter((x) => x.endsWith('.json'))) {
    const id = JSON.parse(read('specialties/' + f)).trackId;
    const html = read(id + '.html');
    assert.equal((html.match(/<div id="pricing-mount" hidden><\/div>/g) || []).length, 1, id);
    assert.equal((html.match(/<script defer src="\/pricing\.js"><\/script>/g) || []).length, 1, id);
    assert.equal((html.match(/<a class="nav-link" id="pricing-nav" href="#pricing" hidden>/g) || []).length, 1, id);
    assert.doesNotMatch(html, /<link[^>]*pricing\.css/, id);
  }
  for (const p of ['index.html', 'en/index.html']) assert.doesNotMatch(read(p), /pricing-mount|\/pricing\.js/, p);
});

// ---- init against a tiny fake DOM ----
async function initWith({ patch, href = 'https://meduxa.ai/nephrology', page = 'nephrology', fetchImpl } = {}) {
  const mount = { hidden: true, innerHTML: '', addEventListener() {}, querySelector: () => null };
  const nav = { hidden: true };
  const closing = { hidden: false };
  const head = { children: [], appendChild(n) { this.children.push(n); } };
  const doc = {
    readyState: 'complete', head, documentElement: { getAttribute: (k) => (k === 'data-page' ? page : null) },
    getElementById: (id) => (id === 'pricing-mount' ? mount : id === 'pricing-nav' ? nav : id === 'start' ? closing : null), createElement: () => ({}),
  };
  const calls = [];
  const fetch = (url, opts) => { calls.push(url); return fetchImpl ? fetchImpl(url, opts) : Promise.resolve({ ok: true, json: () => Promise.resolve(NEPHRO) }); };
  const win = { location: { href }, fetch };
  vm.runInNewContext(patch ? patch(src) : src, { ...ctxBase(), window: win, document: doc });
  await win.MeduxaPricing.init(doc, win.location, fetch); // the auto-run already happened; this awaits a second, identical run
  return { mount, nav, closing, head, calls };
}
const ON = (s) => s.replace('var ENABLED = false;', 'var ENABLED = true;');

test('init OFF: hidden, empty, no fetch, no stylesheet', async () => {
  const r = await initWith();
  assert.equal(r.mount.hidden, true);
  assert.equal(r.mount.innerHTML, '');
  assert.deepEqual(r.calls, []);
  assert.equal(r.head.children.length, 0);
  assert.equal(r.nav.hidden, true);
  assert.equal(r.closing.hidden, false); // the closing sign-up band stays while pricing is off
});
test('init ON: reads the API, renders this page\'s prices, loads pricing.css', async () => {
  const r = await initWith({ patch: ON });
  assert.ok(r.calls.length >= 1 && r.calls.every((u) => u === 'https://app.meduxa.ai/api/public-plans'));
  assert.equal(r.mount.hidden, false);
  assert.match(r.mount.innerHTML, /plan=nb180/);
  assert.equal(r.head.children[0].href, '/pricing.css');
  assert.equal(r.nav.hidden, false);
  assert.equal(r.closing.hidden, true); // pricing replaces the closing sign-up band
});
test('init ON: failed read / 503 / today\'s API without id+tier stay hidden; never a zero price', async () => {
  for (const fetchImpl of [
    () => Promise.reject(new Error('net')),
    () => Promise.resolve({ ok: false, json: () => Promise.resolve({ ok: false }) }),
    () => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, plans: NEPHRO.plans.map(({ id, tier, ...rest }) => rest) }) }),
  ]) {
    const r = await initWith({ patch: ON, fetchImpl });
    assert.equal(r.mount.hidden, true);
    assert.equal(r.mount.innerHTML, '');
    assert.equal(r.head.children.length, 0);
    assert.equal(r.nav.hidden, true);
    assert.equal(r.closing.hidden, false);
  }
});
test('init ON on a page with no exam mapping does nothing', async () => {
  const r = await initWith({ patch: ON, page: 'home' });
  assert.equal(r.mount.hidden, true);
  assert.deepEqual(r.calls, []);
});
test('init preview: sample plans, no network', async () => {
  const r = await initWith({ href: 'http://localhost:4321/nephrology?pricing=preview' });
  assert.deepEqual(r.calls, []);
  assert.equal(r.mount.hidden, false);
  assert.match(r.mount.innerHTML, /plan=sample_basic_180/);
});

test('one button per card: only the recommended card gets the violet .btn; no code button', () => {
  const P = load();
  const m = P.buildModel(NEPHRO, P.EXAMS_BY_PAGE.nephrology);
  const html = P.sectionHtml(m, m.defaultDays);
  assert.equal((html.match(/data-mxp="cta"/g) || []).length, 3);
  assert.equal((html.match(/<a class="btn" data-mxp="cta"/g) || []).length, 1);
  assert.match(html, /data-tier="basic"[\s\S]*?<a class="btn" data-mxp="cta"/);
  assert.equal((html.match(/<a class="mxp-ghost" data-mxp="cta"/g) || []).length, 2);
  assert.doesNotMatch(html, /mxp-strip|להזנת קוד/);
  assert.match(html, /class="sec mxp"[\s\S]*class="sec-head"/);
});
