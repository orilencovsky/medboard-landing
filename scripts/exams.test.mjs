// Tests for render-exams.mjs and the committed /exams page:
//   node --test scripts/exams.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { renderExams, ordered, years, row } from './render-exams.mjs';
import { daysUntil, countdownState } from './countdown.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const data = JSON.parse(read('tracks.json'));
const template = read('exams.template.html');
const page = read('exams.html');
const served = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
const clone = () => JSON.parse(JSON.stringify(data));
const dotted = (iso) => iso.split('-').reverse().join('.');
// Every sources page, from sourcesHref in specialties/<track>.json.
const sourcesPages = data.tracks.map((t) => existsSync(new URL(`../specialties/${t.id}.json`, import.meta.url)) && JSON.parse(read(`specialties/${t.id}.json`)).sourcesHref)
  .filter(Boolean).map((h) => h.slice(1) + '.html');

test('exams.html is what the renderer makes from tracks.json', () => {
  assert.equal(renderExams(template, data), page);
});

test('every track has a link for each of its sittings, with name and date', () => {
  const out = served(page);
  for (const t of data.tracks) {
    assert.equal(out.split(`href="${t.href}" data-ex-cta="row"`).length - 1, t.partB ? 2 : 1, t.id);
    assert.ok(out.includes(t.exam.nameHe.replace(/&/g, '&amp;')), t.id);
    if (t.exam.date) assert.ok(out.includes(`data-exam-date="${t.exam.date}"`), t.id);
    if (t.exam.date) assert.ok(out.includes(`<span class="ltr-iso">${dotted(t.exam.date)}</span> · `), t.id);
  }
});

test('rows are in date order, undated last', () => {
  const dates = [...page.matchAll(/<li class="exam-row"(?: data-exam-date="([\d-]+)")?>/g)].map((m) => m[1] || null);
  assert.equal(dates.length, data.tracks.length + data.tracks.filter((t) => t.partB).length);
  const dated = dates.filter(Boolean);
  assert.deepEqual(dated, [...dated].sort());
  assert.ok(dates.indexOf(null) === -1 || dates.slice(dates.indexOf(null)).every((d) => d === null));
});

test('ordered() keeps undated tracks at the end in tracks.json order', () => {
  const t = (id, date) => ({ id, exam: date ? { date } : {} });
  assert.deepEqual(ordered([t('a'), t('b', '2027-06-14'), t('c'), t('d', '2026-12-15')]).map((x) => x.id), ['d', 'b', 'a', 'c']);
});

test('years() spans the dated exams', () => {
  assert.equal(years([{ exam: { date: '2026-12-15' } }, { exam: { date: '2027-06-14' } }, { exam: {} }]), '2026-2027');
  assert.equal(years([{ exam: { date: '2027-06-14' } }]), '2027');
  assert.throws(() => years([{ exam: {} }]));
});

test('title, h1, og and twitter titles carry the latest year; title fits in 60 characters', () => {
  const y = years(ordered(data.tracks)).split('-').at(-1);
  const title = page.match(/<title>(.*?)<\/title>/)[1];
  // "שלב א" without the geresh: the way it is typed into Google.
  assert.equal(title, `מועדי בחינות התמחות ${y}: שלב א ושלב ב | מדוקסה`);
  assert.ok(title.length <= 60, title.length);
  assert.ok(page.includes(`<meta property="og:title" content="${title}" />`));
  assert.ok(page.includes(`<meta name="twitter:title" content="${title}" />`));
  // The year is an isolated LTR run in the Hebrew heading.
  assert.match(page, new RegExp(`<h1[^>]*>מועדי בחינות שלב א׳ <span class="ltr-iso">${y}</span> בהתמחויות ברפואה</h1>`));
});

test('the focus table reflects rescheduled and undated Stage A sittings in date order', () => {
  const fixture = clone();
  const obgyn = fixture.tracks.find((t) => t.id === 'obgyn');
  obgyn.exam.date = '2030-06-09';
  delete fixture.tracks.find((t) => t.id === 'anesthesia').exam.date;
  const html = renderExams(template, fixture);
  const table = html.match(/<table>[\s\S]*?<\/table>/)[0];
  const rows = [...table.matchAll(/<tr><th scope="row">.*?<\/tr>/g)].map(([row]) => row);
  assert.equal(rows.length, 6);
  const expected = ordered(fixture.tracks).filter((t) => ['pediatrics', 'family-medicine', 'geriatrics', 'psychiatry', 'obgyn', 'anesthesia'].includes(t.id));
  for (const [index, track] of expected.entries()) {
    const row = rows[index];
    assert.ok(row.includes(`href="${track.href}"`));
    assert.ok(row.includes(`href="${track.exam.url}"`));
    if (track.exam.date) {
      assert.ok(row.includes(`datetime="${track.exam.date}">${dotted(track.exam.date)}</time>`));
    } else {
      assert.ok(row.includes('טרם פורסם'));
      assert.ok(!row.includes('<time'));
    }
  }
  assert.match(table, /<caption[^>]*>.*2030/);
  assert.ok(html.includes(`data-exam-date="${obgyn.exam.date}"`));
});

test('canonical, JSON-LD, OG dimensions, share link and sitemap point at /exams', () => {
  assert.ok(page.includes('<link rel="canonical" href="https://meduxa.ai/exams" />'));
  assert.ok(page.includes('<meta property="og:image:width" content="1200" />'));
  assert.ok(page.includes('<meta property="og:image:height" content="630" />'));
  assert.ok(page.includes('data-ex-cta="share_whatsapp"'));
  const blocks = [...page.matchAll(/<script type="application\/ld\+json">\n(.*)\n<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(blocks.map((b) => b['@type']), ['WebPage', 'BreadcrumbList', 'ItemList']);
  assert.equal(blocks[0].url, 'https://meduxa.ai/exams');
  assert.equal(blocks[0].name, page.match(/<title>(.*?)<\/title>/)[1]);
  assert.equal(blocks[1].itemListElement.at(-1).item, 'https://meduxa.ai/exams');
  const dated = ordered(data.tracks).filter((t) => t.exam.date);
  assert.deepEqual(blocks[2].itemListElement.map((e) => e.url), dated.map((t) => 'https://meduxa.ai' + t.href));
  assert.deepEqual(blocks[2].itemListElement.map((e) => e.position), dated.map((_, i) => i + 1));
  assert.ok(read('sitemap.xml').includes('<loc>https://meduxa.ai/exams</loc>'));
});

test('no unfilled template values and nothing left from the family-medicine page', () => {
  assert.ok(!/\{\{/.test(page));
  for (const s of ['data-fm-cta', 'fm_', 'Goroll', '#signup']) assert.ok(!page.includes(s), s);
});

test('the page cites the IMA calendar and says dates may change', () => {
  const out = served(page);
  assert.ok(out.includes('href="https://www.ima.org.il/Internship/Events.aspx"'));
  assert.ok(out.includes('מועדים עשויים להשתנות'));
});

test('a sources link appears only for tracks with a sources page, and it exists', () => {
  for (const t of data.tracks) {
    const m = page.match(new RegExp(`<a href="([^"]+)" data-ex-cta="row_sources" data-track="${t.id}">`));
    const spec = JSON.parse(read(`specialties/${t.id}.json`));
    assert.equal(m ? m[1] : undefined, spec.sourcesHref, t.id);
    if (m) assert.ok(existsSync(new URL('../' + m[1].slice(1) + '.html', import.meta.url)), m[1]);
  }
});

test('an undated row links to the IMA calendar and has no countdown', () => {
  const t = clone().tracks[0];
  delete t.exam.date;
  const html = row(t, data.ui.he, null);
  assert.ok(!html.includes('data-exam-date'));
  assert.ok(!html.includes('exam-days'));
  assert.ok(html.includes('המועד בלוח הר״י'));
});

test('the inlined day math is scripts/countdown.mjs', () => {
  assert.ok(page.includes(String(daysUntil)));
  assert.ok(page.includes(String(countdownState)));
});

test('every footer links to /exams', () => {
  assert.ok(sourcesPages.length >= 5, 'sourcesHref lookup found too few sources pages');
  const files = ['index.html', 'specialty.template.html', ...sourcesPages, 'privacy.html', 'terms.html', 'accessibility.html', 'connect.html',
    ...data.tracks.map((t) => t.href.slice(1) + '.html')];
  for (const f of files) assert.match(read(f), /<a class="foot-link" href="\/exams">מועדי בחינות<\/a>/, f);
});

// Run the page's countdown script against a fake DOM.
function runCountdown(now, dates = ['2027-06-14', '2026-11-16', '2026-11-15'], intl = Intl, html = page) {
  const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('[data-exam-date]'));
  const iife = src.slice(src.indexOf('  // Exam countdowns'));
  const mk = (date) => {
    const el = (extra = {}) => ({ textContent: '', hidden: true, ...extra });
    const num = el(), unit = el(), line = el({ querySelector: (q) => (q === '[data-days]' ? num : unit) }), when = el({ textContent: 'served' });
    const attrs = { href: `/t-${date}`, 'data-track': `t-${date}` };
    const link = el({ textContent: `name ${date}`, getAttribute: (a) => attrs[a] });
    return { date, num, unit, line, when, link, getAttribute: () => date,
      querySelector: (q) => (q === '.exam-days' ? line : q === 'h3 a' ? link : when) };
  };
  const rows = dates.map(mk);
  // The hero's next-exam box: its parts, and what the script sets on its link.
  const part = () => ({ textContent: 'served', hidden: true, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  const parts = { '[data-next-link]': part(), '[data-next-date]': part(), '[data-next-name]': part(), '[data-next-days]': part() };
  const box = { hidden: false, parts, querySelector: (q) => parts[q] };
  rows.box = box;
  const list = { order: [...rows], appendChild(r) { this.order.splice(this.order.indexOf(r), 1); this.order.push(r); } };
  for (const r of rows) r.parentNode = list;
  const RealDate = Date;
  const ctx = vm.createContext({
    Intl: intl, Math, Number, isFinite, Array,
    Date: class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(now); } static UTC(...a) { return RealDate.UTC(...a); } },
    document: { querySelectorAll: () => rows, querySelector: (q) => (q === '[data-next-exam]' ? box : null) },
    window: { matchMedia: () => ({ matches: true }) },
  });
  vm.runInContext(iife, ctx);
  rows.order = list.order;
  return rows;
}

test('next-exam box: points at the first sitting still upcoming, with its day count', () => {
  const again = runCountdown(new Date('2026-12-20T10:00:00+02:00'), ['2026-12-15', '2027-01-12', '2027-06-14']);
  const { parts } = again.box;
  assert.equal(parts['[data-next-link]'].textContent, 'name 2027-01-12');
  assert.equal(parts['[data-next-link]'].attrs.href, '/t-2027-01-12');
  assert.equal(parts['[data-next-link]'].attrs['data-track'], 't-2027-01-12');
  assert.equal(parts['[data-next-days]'].textContent, '· בעוד 23 ימים');
  assert.equal(parts['[data-next-days]'].hidden, false);
  assert.equal(again.box.hidden, false);
});

test('next-exam box: exam day and the day before read as such', () => {
  assert.equal(runCountdown(new Date('2027-06-14T10:00:00+03:00'), ['2027-06-14']).box.parts['[data-next-days]'].textContent, '· הבחינה היום');
  assert.equal(runCountdown(new Date('2027-06-13T10:00:00+03:00'), ['2027-06-14']).box.parts['[data-next-days]'].textContent, '· מחר');
});

test('next-exam box: hides when every sitting has passed, never names a past date', () => {
  const rows = runCountdown(new Date('2027-07-01T10:00:00+03:00'), ['2026-12-15', '2027-06-14']);
  assert.equal(rows.box.hidden, true);
  assert.equal(rows.box.parts['[data-next-link]'].textContent, 'served');
});

test('next-exam box: served with the first dated sitting, a signup button and a jump link to Stage B', () => {
  const out = served(page);
  const first = ordered(data.tracks).find((t) => t.exam.date);
  assert.ok(out.includes(`<a href="${first.href}" data-ex-cta="next" data-track="${first.id}" data-next-link>${first.he.name}</a>`));
  assert.ok(out.includes(`<span class="ltr-iso" data-next-date>${dotted(first.exam.date)}</span>`));
  assert.ok(out.includes('href="https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=hero" data-ex-cta="hero_app"'));
  assert.match(out, /href="#stage-b" data-ex-cta="hero_stage_b"/);
});

test('description reflects the 2027 scope and stays in sync with social metadata', () => {
  const d = page.match(/<meta name="description" content="([^"]*)"/)[1];
  const latest = years(ordered(data.tracks)).split('-').at(-1);
  assert.ok(d.includes(latest) && d.includes('שלב א׳') && d.includes('שלב ב׳ ברפואה פנימית'));
  assert.ok(!d.includes('לכל המקצועות'));
  assert.ok(page.includes(`<meta property="og:description" content="${d}" />`));
  assert.ok(page.includes(`<meta name="twitter:description" content="${d}" />`));
});

test('countdown: future shows days, exam day says so, past swaps the line', () => {
  const [future, today, past] = runCountdown(new Date('2026-11-16T10:00:00+02:00'));
  assert.equal(future.num.textContent, 210);
  assert.equal(future.unit.textContent, 'ימים לבחינה');
  assert.equal(future.line.hidden, false);
  assert.equal(today.unit.textContent, 'הבחינה היום');
  assert.equal(today.num.hidden, true);
  assert.equal(past.when.textContent, 'מועד הבחינה הבא יפורסם בקרוב');
  assert.equal(past.line.hidden, true);
});

test('countdown: a past sitting moves to the end of the list, the rest keep their order', () => {
  const rows = runCountdown(new Date('2026-12-20T10:00:00+02:00'), ['2026-12-15', '2027-01-12', '2027-06-14']);
  assert.deepEqual(rows.order.map((r) => r.date), ['2027-01-12', '2027-06-14', '2026-12-15']);
});

test('countdown: one day left reads in the singular', () => {
  const [r] = runCountdown(new Date('2027-06-13T10:00:00+03:00'), ['2027-06-14']);
  assert.equal(r.num.textContent, 1);
  assert.equal(r.unit.textContent, 'יום לבחינה');
});

test('countdown: if the day math throws, the row stays as served', () => {
  const broken = { DateTimeFormat: function () { throw new Error('no Intl'); } };
  const [r] = runCountdown(new Date('2026-11-16T10:00:00+02:00'), ['2027-06-14'], broken);
  assert.equal(r.line.hidden, true);
  assert.equal(r.when.textContent, 'served');
});

test('the templates are not deployed (.vercelignore)', () => {
  const ignored = read('.vercelignore').split(/\r?\n/).map((l) => l.trim());
  for (const f of ['specialty.template.html', 'exams.template.html']) assert.ok(ignored.includes(f), f);
});

test('row() escapes what it prints', () => {
  const t = clone().tracks[0];
  t.he.name = '<b>x</b>'; t.exam.nameHe = 'a & "b"'; t.href = '/x"y';
  const html = row(t, data.ui.he, null);
  assert.ok(!html.includes('<b>x</b>'));
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;') && html.includes('a &amp; &quot;b&quot;') && html.includes('href="/x&quot;y"'));
});

test('pages inside the site link to /exams, not only footers', () => {
  // Home: the last cell of the study tracks grid.
  assert.match(read('index.html'), /<div class="track-rest"><p>[^\n]*<a href="\/exams">/);
  // Every dated countdown, on the specialty pages and the sources pages.
  const files = [...data.tracks.filter((t) => t.exam.date).map((t) => t.href.slice(1) + '.html'), ...sourcesPages];
  for (const f of files) assert.match(read(f), /<p class="cd-note">[^\n]*<a href="\/exams">כל מועדי הבחינות<\/a><\/p>/, f);
});

test('the hub serves separate Part A and Part B sittings and a dated orthopedics row', () => {
  for (const [id, key, label] of [
    ['cardiology', 'exam', 'חלק א׳'], ['cardiology', 'partB', 'חלק ב׳'],
    ['nephrology', 'exam', 'חלק א׳'], ['nephrology', 'partB', 'חלק ב׳'],
    ['orthopedics', 'exam', 'שלב א׳'],
  ]) {
    const { date } = data.tracks.find((t) => t.id === id)[key];
    assert.ok(date, id + ' must have a date');
    const items = [...served(page).matchAll(/<li class="exam-row" data-exam-date="([\d-]+)">([\s\S]*?)<\/li>/g)];
    assert.ok(items.some(([, day, html]) => day === date && html.includes('data-track="' + id + '"')
      && html.includes(dotted(date)) && html.includes(label)), id + ' missing ' + label);
  }
});

test('at midnight in Israel, cardiology Part B says today while Part A rolls over', () => {
  const fixture = clone();
  const t = fixture.tracks.find((x) => x.id === 'cardiology');
  t.exam.date = '2026-12-15';
  t.partB.date = '2026-12-16';
  fixture.tracks = [t];
  const html = renderExams(template, fixture);
  const dates = [...served(html).matchAll(/<li class="exam-row" data-exam-date="([\d-]+)">/g)].map((m) => m[1]);
  assert.deepEqual(dates, ['2026-12-15', '2026-12-16']);
  const [a, b] = runCountdown(new Date('2026-12-15T22:00:00Z'), dates, Intl, html);
  assert.equal(a.line.hidden, true);
  assert.equal(b.line.hidden, false);
  assert.equal(b.unit.textContent, 'הבחינה היום');
});
