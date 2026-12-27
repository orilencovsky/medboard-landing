// Run: node --test scripts/render-prices.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { renderPrices, validate, bandFor, launchPrice, launchReaches, sitting, monthlyPrice } from './render-prices.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const data = JSON.parse(read('prices.json'));
const { tracks } = JSON.parse(read('tracks.json'));
const template = read('prices.template.html');
const html = read('prices.html');
const clone = (x) => structuredClone(x);
const served = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
const panelOf = (id) => html.match(new RegExp(`<section class="price-panel[^"]*" id="${id}"[\\s\\S]*?</section>`))[0];

// Amounts, regular price then launch price, per time band
// (more than 90 days, 30 to 90, fewer than 30).
const A = { basic: [[700, 560], [450, 360], [150, 120]], premium: [[850, 680], [550, 440], [200, 160]] };
const B = { basic: [[600, 480], [400, 320], [100, 80]], premium: [[700, 560], [450, 360], [150, 120]] };
const C = { basic: [[250, 200], [150, 120], [50, 40]], premium: [[300, 240], [200, 160], [75, 60]] };
const WANT = { psychiatry: A, obgyn: A, geriatrics: A, nephrology: B, cardiology: B, anesthesia: B, pediatrics: C, 'family-medicine': C };

test('prices.html is what the renderer makes', () => {
  assert.equal(renderPrices(template, data, tracks), html);
});

test('every specialty shows the approved prices in band order, the launch price only where it can be bought', () => {
  assert.deepEqual(data.specialties.map((s) => s.id).sort(), Object.keys(WANT).sort());
  for (const [id, want] of Object.entries(WANT)) {
    const rows = [...panelOf(id).matchAll(/<tr data-band="(\w+)">([\s\S]*?)<\/tr>/g)];
    assert.deepEqual(rows.map((r) => r[1]), ['full', 'mid', 'late'], id);
    rows.forEach((r, i) => {
      const cells = [...r[2].matchAll(/<td[^>]*><b class="on-launch">(\d+)\u00a0₪<\/b> <span class="was on-launch">רגיל: (\d+)\u00a0₪<\/span> <b class="after-launch" hidden>(\d+)\u00a0₪<\/b><\/td>/g)]
        .map((c) => c.slice(1).map(Number));
      const regular = [...r[2].matchAll(/<td[^>]*><b>(\d+)\u00a0₪<\/b><\/td>/g)].map((c) => Number(c[1]));
      // The launch price ends 31.1.2027, before the later bands of every exam on sale open.
      const launch = r[1] === 'full';
      assert.deepEqual(cells, launch ? ['basic', 'premium'].map((t) => [want[t][i][1], want[t][i][0], want[t][i][0]]) : [], `${id} ${r[1]}`);
      assert.deepEqual(regular, launch ? [] : ['basic', 'premium'].map((t) => want[t][i][0]), `${id} ${r[1]}`);
    });
  }
  assert.ok(!/id="orthopedics"/.test(html), 'only open courses have prices');
});

test('launchReaches: a band counts only when it opens on or before the last launch day', () => {
  const last = '2027-01-31';
  assert.equal(launchReaches('full', '2028-01-14', last), true);
  assert.equal(launchReaches('mid', '2027-05-01', last), true, '90 days before is the last launch day itself');
  assert.equal(launchReaches('mid', '2027-05-02', last), false);
  assert.equal(launchReaches('late', '2027-03-01', last), true);
  assert.equal(launchReaches('late', '2027-03-02', last), false);
});

test('bands: more than 90, 30 to 90 inclusive, fewer than 30, none from exam day on', () => {
  assert.deepEqual([400, 91, 90, 60, 30, 29, 1, 0, -1].map(bandFor), ['full', 'full', 'mid', 'mid', 'mid', 'late', 'late', null, null]);
  assert.equal(launchPrice(75, 20), 60);
  assert.equal(launchPrice(709, 20), 568, 'the discount is rounded down to a whole shekel, as in the app');
});

test('sitting: the later of two dates; the estimate only until a later sitting is published', () => {
  const spec = data.specialties.find((s) => s.id === 'nephrology');
  const t = clone(tracks.find((x) => x.id === 'nephrology'));
  t.exam.date = '2027-01-12'; t.partB.date = '2027-01-14';
  assert.equal(sitting(spec, t).date, '2028-01-14');
  assert.match(sitting(spec, t).text, /למועד 2028/);
  t.exam.date = '2028-01-11'; t.partB.date = '2028-01-13';
  assert.deepEqual(sitting(spec, t), { date: '2028-01-13', text: 'המחירים כאן הם למועד 11.1.2028 ו-13.1.2028, לפי לוח הר״י.' });
  assert.equal(sitting({ id: 'x' }, { exam: { date: '2027-06-14' } }).text, 'המחירים כאן הם לבחינה ב-14.6.2027, לפי לוח הר״י.');
});

test('validate rejects a missing live track, a soon track and a broken level', () => {
  assert.doesNotThrow(() => validate(data, tracks));
  const a = clone(data); a.specialties.pop();
  assert.throws(() => validate(a, tracks), /has no prices/);
  const b = clone(data); b.specialties.push({ id: 'orthopedics', level: 'a' });
  const soon = clone(tracks);
  assert.throws(() => validate(b, soon), /not open/);
  const c = clone(data); c.levels.a.basic = [150, 450, 700];
  assert.throws(() => validate(c, tracks), /later band/);
  const d = clone(data); d.levels.a.premium = [700, 550, 200];
  assert.throws(() => validate(d, tracks), /premium must cost more/);
});

test('readable without script: every table is served, and each picker link has its target', () => {
  assert.equal((served.match(/class="price-panel/g) || []).length, 8);
  assert.ok(!/<html[^>]*pick-on/.test(html), 'tables are hidden only once the script runs');
  for (const [, id] of served.matchAll(/data-pick="([^"]+)"/g)) assert.ok(served.includes(`id="${id}"`), id);
  assert.ok(served.includes('מחיר השקה: 20% פחות מהמחיר הרגיל.</strong> בתוקף עד 31.1.2027, כולל.'));
  assert.ok(served.includes('ואינו מחיר שנגבה לפניה'), 'the regular price is never shown as a former price');
});

test('links: sign-up with a known placement and the app course id, guarantee and cancellation terms', () => {
  for (const s of data.specialties) {
    const bundle = tracks.find((t) => t.id === s.id).bundle;
    assert.ok(panelOf(s.id).includes(`https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=hero&amp;bundle=${bundle}"`), s.id);
  }
  // The app stores only these placements.
  for (const [, pl] of html.matchAll(/&amp;pl=([a-z_]+)/g)) assert.ok(['nav', 'hero', 'closing'].includes(pl), pl);
  const terms = read('purchase-terms.html');
  for (const id of ['guarantee', 'cancellation']) {
    assert.ok(html.includes(`href="/purchase-terms#${id}"`), id);
    assert.ok(terms.includes(`id="${id}"`), id);
  }
  assert.ok(read('index.html').includes('<a class="foot-link" href="/prices">מחירים</a>'));
  assert.ok(read('sitemap.xml').includes('<loc>https://meduxa.ai/prices</loc>'));
});

// The page's own date script, with just enough DOM.
function run(now) {
  const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('data-launch-last'));
  const cls = new Set();
  const panels = [...html.matchAll(/data-price-date="([^"]+)"/g)].map(([, date]) => {
    const line = { textContent: '' }, today = {};
    // One paid card, psychiatry's basic prices: enough to see what the script writes into it.
    const mk = () => ({ textContent: '', hidden: true });
    const card = { total: mk(), regular: mk(), month: { hidden: true, b: mk() } };
    card.month.querySelector = () => card.month.b;
    const box = { getAttribute: () => '700,450,150', querySelector: (q) => (q === '[data-total]' ? card.total : q === '[data-regular]' ? card.regular : card.month) };
    return { date, line, today, card, past: false, getAttribute: () => date, classList: { add() { } }, querySelectorAll: () => [box],
      querySelector: (q) => (q === '.sitting' ? line : (today[q.match(/data-band="(\w+)"/)[1]] = { hidden: true })) };
  });
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } }
  vm.runInNewContext(src, { Intl, Math, Number, isFinite, Date: FakeDate, document: {
    getElementById: () => ({ getAttribute: (a) => ({ 'data-launch-last': data.launch.lastDate, 'data-launch-percent': '20', 'data-access-days': '14' })[a] }),
    documentElement: { classList: { add: (c) => cls.add(c) } },
    querySelectorAll: () => panels,
  } });
  return { over: cls.has('launch-over'), panels };
}

test('the launch price ends by itself at Israel midnight after 31.1.2027', () => {
  assert.equal(run('2026-12-25T10:00:00Z').over, false);
  assert.equal(run('2027-01-31T21:59:00Z').over, false); // 23:59 in Israel, still 31.1
  assert.equal(run('2027-01-31T22:01:00Z').over, true); // 00:01 on 1.2
  assert.match(html, /\.launch-over \.on-launch, \.launch-over \.price-table \.on-launch \{ display: none; \}/);
  assert.match(html, /\.launch-over \.price-table \.after-launch \{ display: block; \}/);
});

test('the script marks the band that applies today, and a past sitting says so', () => {
  const at = (now) => { const p = run(now).panels[0]; return Object.keys(p.today).filter((k) => p.today[k].hidden === false).join() || p.line.textContent; };
  // The first specialty's own exam date, whatever the IMA calendar says.
  const exam = new Date(html.match(/data-price-date="([^"]+)"/)[1] + 'T09:00:00Z').getTime();
  const before = (d) => new Date(exam - d * 86400000).toISOString();
  assert.deepEqual([91, 90, 30, 29].map((d) => at(before(d))), ['full', 'mid', 'mid', 'late']);
  assert.match(at(before(0)), /המועד הבא יפורסם בקרוב/);
});

test('an estimated date is sold only when marked onSale, and the page says the date is an estimate', () => {
  const panelIn = (page, id) => page.split(`id="${id}" data-price-date`)[1].split('</section>')[0];
  for (const spec of data.specialties) {
    assert.ok(/data-today/.test(panelIn(html, spec.id)), spec.id);
    assert.equal(/תאריך משוער/.test(panelIn(html, spec.id)), !!spec.estimate, spec.id);
  }
  const off = clone(data);
  off.specialties.find((s) => s.id === 'nephrology').estimate.onSale = false;
  const closed = panelIn(renderPrices(template, off, tracks), 'nephrology');
  assert.ok(!/data-today|on-launch/.test(closed), 'no launch price and no price of today while the sale is closed');
});

test('monthly average: the one payment over the days of access, rounded up to 5 shekels, none under 60 days', () => {
  // 27.12.2026 to 14.6.2027 is 169 days, plus 14 of access: 560 * 365 / 12 / 183 = 93.1
  assert.equal(monthlyPrice(560, 169, 14), 95);
  assert.equal(monthlyPrice(680, 169, 14), 115);
  assert.equal(monthlyPrice(360, 46, 14), 185, '60 days of access is enough');
  assert.equal(monthlyPrice(360, 45, 14), null);
  for (const [total, days] of [[200, 169], [480, 383], [560, 400]]) assert.ok(monthlyPrice(total, days, 14) >= (total * 365) / 12 / (days + 14));
});

test('cards come before the table in every specialty, with the total beside the monthly average', () => {
  for (const s of data.specialties) {
    const p = panelOf(s.id);
    assert.ok(p.indexOf('class="plans"') > 0 && p.indexOf('class="plans"') < p.indexOf('class="price-table"'), s.id);
    assert.deepEqual([...p.matchAll(/data-pr-cta="card_(\w+)"/g)].map((m) => m[1]), ['free', 'basic', 'premium'], s.id);
    assert.deepEqual([...p.matchAll(/data-list="([\d,]+)"/g)].map((m) => m[1]), ['basic', 'premium'].map((t) => data.levels[s.level][t].join()), s.id);
    assert.deepEqual([...p.matchAll(/<b data-total>(\d+)/g)].map((m) => Number(m[1])), ['basic', 'premium'].map((t) => WANT[s.id][t][0][1]), s.id);
    assert.deepEqual([...p.matchAll(/המחיר הרגיל אחרי ההשקה: <span data-regular>(\d+)/g)].map((m) => Number(m[1])), ['basic', 'premium'].map((t) => WANT[s.id][t][0][0]), s.id);
  }
  assert.ok(served.includes('״לחודש בממוצע״ הוא חישוב לשם השוואה בלבד. משלמים את כל הסכום בתשלום אחד.'));
  assert.ok(!/<(s|del)\b|line-through/.test(html), 'the regular price is never struck through as a former price');
});

test('the script fills the cards with the price of today: band, launch and monthly average', () => {
  const exam = new Date(html.match(/data-price-date="([^"]+)"/)[1] + 'T09:00:00Z').getTime();
  const at = (now) => { const { card } = run(now).panels[0]; return [card.total.textContent, card.regular.textContent, card.month.hidden ? null : card.month.b.textContent].map((v) => v && v.replace('\u00a0', ' ')); };
  const before = (d) => at(new Date(exam - d * 864e5).toISOString());
  assert.deepEqual(before(169), ['560 ₪', '700 ₪', '95 ₪']);
  assert.deepEqual(before(100), ['700 ₪', '700 ₪', '190 ₪'], 'after the launch: the regular price');
  assert.deepEqual(before(90), ['450 ₪', '450 ₪', '135 ₪']);
  assert.deepEqual(before(20), ['150 ₪', '150 ₪', null], 'short access: the one payment only');
});

test('the homepage strip names the launch price and its last day, and leads to the prices', () => {
  const home = read('index.html');
  const strip = home.match(/<a class="promo"[\s\S]*?<\/a>/)[0];
  const day = data.launch.lastDate.split('-').reverse().map(Number).join('.');
  assert.ok(strip.includes(`href="/prices"`) && strip.includes(`data-launch-last="${data.launch.lastDate}"`));
  assert.ok(strip.includes(`עד ${day}`) && strip.includes(`${data.launch.percent}% פחות`));
  const src = home.slice(home.indexOf('data-launch-last')).match(/<script>([\s\S]*?)<\/script>/)[1];
  const gone = (now) => {
    let removed = false; const RealDate = Date;
    class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } }
    vm.runInNewContext(src, { Intl, Date: FakeDate, document: { getElementById: () => ({ getAttribute: () => data.launch.lastDate, remove() { removed = true; } }) } });
    return removed;
  };
  assert.equal(gone('2027-01-31T21:59:00Z'), false);
  assert.equal(gone('2027-01-31T22:01:00Z'), true);
  assert.match(home, /<a class="nav-link" href="\/prices"/);
  assert.match(home, /<a class="m-link" href="\/prices"/);
  // The strip and the menu both stay in view: the menu sits right under the strip.
  assert.match(home, /\.promo \{ position: sticky; top: 0;/);
  assert.match(home, /\.promo ~ nav \{ top: var\(--promo-h\) !important; \}/);
});
