// pricing.js: the home page's pricing section (off by default). Run: node --test scripts/pricing.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
const src = read('pricing.js');

function load(patch) {
  const ctx = { URL, Math, Number, String, isFinite, Array };
  vm.runInNewContext(patch ? patch(src) : src, ctx);
  return ctx.MeduxaPricing;
}
const P = load();

test('ships switched OFF, and the data is still marked as placeholder', () => {
  assert.match(src, /\n  var ENABLED = false;\n/);
  assert.equal(P.enabled(), false);
  assert.equal(P.PRICING.placeholder, true);
  assert.match(src, /PLACEHOLDER DATA/);
});

test('preview only on localhost or a Vercel branch preview with ?pricing=preview, never on the live site', () => {
  assert.equal(P.isOn(false, { href: 'http://localhost:4173/?pricing=preview' }), true);
  assert.equal(P.isOn(false, { href: 'http://127.0.0.1:8080/?pricing=preview' }), true);
  assert.equal(P.isOn(false, { href: 'http://localhost:4173/' }), false);
  assert.equal(P.isOn(false, { href: 'https://meduxa.ai/?pricing=preview' }), false);
  assert.equal(P.isOn(false, { href: 'https://localhost.evil.example/?pricing=preview' }), false);
  assert.equal(P.isOn(true, { href: 'https://meduxa.ai/' }), true);
  // Vercel branch previews of this project only
  assert.equal(P.isOn(false, { href: 'https://medboard-landing-git-feat-pricing-1ffecd-orilencovskys-projects.vercel.app/?pricing=preview' }), true);
  assert.equal(P.isOn(false, { href: 'https://medboard-landing-git-feat-pricing-1ffecd-orilencovskys-projects.vercel.app/' }), false);
  assert.equal(P.isOn(false, { href: 'https://medboard-landing-git-main-orilencovskys-projects.vercel.app/?pricing=preview' }), false);
  assert.equal(P.isOn(false, { href: 'https://medboard-landing-orilencovskys-projects.vercel.app/?pricing=preview' }), false);
  assert.equal(P.isOn(false, { href: 'https://evil-git-x-orilencovskys-projects.vercel.app/?pricing=preview' }), false);
  assert.equal(P.isOn(false, { href: 'https://medboard-landing-git-x-orilencovskys-projects.vercel.app.evil.com/?pricing=preview' }), false);
  assert.equal(P.isOn(false, { href: 'https://www.meduxa.ai/?pricing=preview' }), false);
});

test('per-month price rounds UP, saving rounds DOWN against the same tier (mock: 19/33/60%)', () => {
  const basic = P.PRICING.tiers.find((t) => t.id === 'basic');
  assert.equal(P.perMonth(790, 6), 132);
  assert.equal(P.perMonth(950, 12), 80);
  assert.deepEqual([1, 3, 6, 12].map((m) => P.savingPct(basic, m)), [0, 19, 33, 60]);
  assert.equal(P.savingPct({ totals: { 1: 100, 3: 400 } }, 3), 0, 'a longer plan that costs more shows no saving');
});

test('the placeholder data passes validation; broken data is refused', () => {
  assert.deepEqual([...P.validate(P.PRICING)], []);
  const clone = JSON.parse(JSON.stringify(P.PRICING));
  clone.tiers[1].planIds[6] = 'Basic-180';
  clone.tiers[2].planIds[3] = 'basic_90';
  delete clone.tiers[2].totals[12];
  clone.defaultMonths = 2;
  const errs = [...P.validate(clone)];
  assert.ok(errs.includes('basic 6m: plan id'));
  assert.ok(errs.includes('duplicate plan id basic_90'));
  assert.ok(errs.includes('premium 12m: price'));
  assert.ok(errs.includes('defaultMonths not in durations'));
});

test('links: paid = app signup with the plan id; free = plain signup; all carry src=landing, never an invite', () => {
  const [free, basic, premium] = P.PRICING.tiers;
  assert.equal(P.hrefFor(basic, 6), 'https://app.meduxa.ai/?signup=1&plan=basic_180&src=landing');
  assert.equal(P.hrefFor(premium, 12), 'https://app.meduxa.ai/?signup=1&plan=premium_365&src=landing');
  assert.equal(P.hrefFor(free, 6), 'https://app.meduxa.ai/?signup=1&src=landing');
  for (const t of P.PRICING.tiers) for (const m of P.PRICING.durations) {
    const u = new URL(P.hrefFor(t, m));
    assert.equal(u.origin, 'https://app.meduxa.ai');
    assert.equal(u.searchParams.get('src'), 'landing');
    assert.equal(u.searchParams.get('invite'), null);
    assert.equal(u.searchParams.get('pl'), null, 'the app placement list is closed: no new pl value');
    if (!t.free) assert.match(u.searchParams.get('plan'), /^[a-z0-9_]{2,64}$/);
  }
});

test('markup: fieldset + legend radios, default 6 months checked, svg icons hidden from AT, no emoji', () => {
  const html = P.sectionHtml(P.PRICING, 6);
  assert.match(html, /<fieldset class="mxp-seg"><legend class="mxp-sr">משך המסלול<\/legend>/);
  assert.equal((html.match(/type="radio" name="mxp-months"/g) || []).length, 4);
  assert.match(html, /value="6" checked/);
  assert.equal((html.match(/ checked/g) || []).length, 1);
  assert.ok((html.match(/<svg /g) || []).length >= 10);
  assert.equal((html.match(/<svg /g) || []).length, (html.match(/aria-hidden="true"/g) || []).length);
  assert.doesNotMatch(html, /\p{Extended_Pictographic}/u);
  assert.match(html, /href="https:\/\/app\.meduxa\.ai\/\?signup=1&amp;plan=basic_180&amp;src=landing"/);
  assert.match(html, /₪132<\/bdi><span>לחודש/);
  assert.match(html, /\u2066₪790\u2069 בתשלום אחד ל-6 חודשים/, 'the amount is isolated LTR inside the Hebrew line');
});

test('index.html: one hidden, empty mount and one deferred script tag', () => {
  const html = read('index.html');
  assert.equal((html.match(/<div id="pricing-mount" hidden><\/div>/g) || []).length, 1);
  assert.equal((html.match(/<script defer src="\/pricing\.js"><\/script>/g) || []).length, 1);
  assert.doesNotMatch(html, /<link[^>]*pricing\.css/, 'the stylesheet is loaded by pricing.js only when switched on');
});

// ---- init against a tiny fake DOM ----
function initWith(patch, href) {
  const mount = { hidden: true, innerHTML: '', addEventListener() {}, querySelector: () => null };
  const head = { children: [], appendChild(n) { this.children.push(n); } };
  const doc = { readyState: 'complete', head, getElementById: (id) => (id === 'pricing-mount' ? mount : null), createElement: () => ({}) };
  const win = { location: { href } };
  vm.runInNewContext(patch ? patch(src) : src, { window: win, document: doc, URL, Math, Number, String, isFinite, Array });
  return { mount, head };
}
test('init: OFF leaves the mount hidden and empty and loads no stylesheet', () => {
  const { mount, head } = initWith(null, 'https://meduxa.ai/');
  assert.equal(mount.hidden, true);
  assert.equal(mount.innerHTML, '');
  assert.equal(head.children.length, 0);
});
test('init: ON renders, shows the mount and loads pricing.css once', () => {
  const { mount, head } = initWith((s) => s.replace('var ENABLED = false;', 'var ENABLED = true;'), 'https://meduxa.ai/');
  assert.equal(mount.hidden, false);
  assert.match(mount.innerHTML, /id="pricing"/);
  assert.equal(head.children.length, 1);
  assert.equal(head.children[0].href, '/pricing.css');
});
test('init: ON with invalid data stays hidden', () => {
  const { mount } = initWith((s) => s.replace('var ENABLED = false;', 'var ENABLED = true;').replace("6: 'basic_180'", "6: 'BAD ID'"), 'https://meduxa.ai/');
  assert.equal(mount.hidden, true);
  assert.equal(mount.innerHTML, '');
});
