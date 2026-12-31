// Tests for render-specialties.mjs. Plain node:test, no dependencies:
//   node --test scripts/render-specialties.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { renderPage, validatePage } from './render-specialties.mjs';
import { launchPrice } from './render-prices.mjs';
import { esc } from './render-tracks.mjs';
import { daysUntil, countdownState } from './countdown.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const template = read('specialty.template.html');
const tracks = JSON.parse(read('tracks.json')).tracks;
const track = (id) => JSON.parse(JSON.stringify(tracks.find((t) => t.id === id)));
// dd.mm.yyyy of a track's exam, from tracks.json: dates are not pinned here,
// scripts/check-ima-dates.mjs keeps them current and a pin would fail its PRs.
const examDay = (id) => track(id).exam.date.split('-').reverse().join('.');
const page = (id) => JSON.parse(read(`specialties/${id}.json`));
// Every specialties/*.json page, so a new track is covered the day it is added.
const PAGES = readdirSync(new URL('../specialties/', import.meta.url))
  .filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
const SOON = ['orthopedics'];
const FOCUS = ['obgyn', 'anesthesia', 'geriatrics', 'pediatrics', 'family-medicine', 'psychiatry'];
const render = (id, edit = (p, t) => {}) => {
  const p = page(id), t = track(id);
  edit(p, t);
  return renderPage(template, p, t);
};

// Everything outside <script> … </script>: what a visitor without JS, a
// crawler or a link preview reads.
const served = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
const scripts = (html) => [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');

test('FM and peds regenerate with their own app links and events', () => {
  const fm = render('family-medicine');
  assert.ok(fm.includes('fm_hero'));
  assert.ok(fm.includes('fm_closing'));
  assert.ok(!fm.includes('landing_fm'));
  assert.ok(fm.includes('<link rel="canonical" href="https://meduxa.ai/family-medicine" />'));
  // A page still waiting for its launch keeps the waitlist form, with its own source and interest.
  const ortho = render('orthopedics');
  assert.ok(ortho.includes("source: 'landing_ortho'"));
  assert.ok(ortho.includes("p_interest: 'orthopedics'"));
  const peds = render('pediatrics');
  assert.ok(peds.includes('peds_hero'));
  assert.ok(peds.includes('peds_closing'));
  assert.ok(!peds.includes('landing_fm'));
});

test('specialty metadata uses the same exam date as the countdown', () => {
  const date = '2027-06-09';
  const html = render('obgyn', (_, t) => { t.exam.date = date; });
  assert.ok(html.includes(`data-exam-date="${date}"`));
  for (const tag of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    assert.match(html, new RegExp(`<meta ${tag} content="[^"]*לבחינת 09\\.06\\.2027`));
  }
  const schema = [...html.matchAll(/<script type="application\/ld\+json">\n([^\n]+)/g)]
    .map(([, json]) => JSON.parse(json));
  for (const type of ['WebPage', 'Course']) {
    assert.ok(schema.find((block) => block['@type'] === type).description.includes('לבחינת 09.06.2027'));
  }

  const undated = render('obgyn', (_, t) => { delete t.exam.date; });
  assert.match(undated, /<meta name="description" content="MeduXa: הכנה לשלב א׳ במיילדות וגינקולוגיה[.]/);
  assert.doesNotMatch(undated, /\{\{examDateClause\}\}|לבחינת [0-9]/);
});

test('focus titles, facts and FAQ schema follow the official year, including a pending date', () => {
  const rescheduled = render('obgyn', (_, t) => { t.exam.date = '2030-06-09'; });
  assert.match(rescheduled, /<title>הכנה לשלב א׳ במיילדות וגינקולוגיה 2030: שאלות, מועד ומחיר/);
  assert.match(rescheduled, /<h2[^>]*>הכנה לשלב א׳ במיילדות וגינקולוגיה 2030 — בקצרה/);
  assert.match(rescheduled, /<h3>מתי בחינת שלב א׳ במיילדות וגינקולוגיה ב-2030\?<\/h3>/);
  const faq = (html) => [...html.matchAll(/<script type="application\/ld\+json">\n(.*)\n<\/script>/g)]
    .map(([, json]) => JSON.parse(json)).find((block) => block['@type'] === 'FAQPage');
  assert.match(faq(rescheduled).mainEntity[0].acceptedAnswer.text, /09\.06\.2030/);

  const pending = render('obgyn', (_, t) => { delete t.exam.date; });
  assert.doesNotMatch(pending, /<title>[^<]*\d{4}/);
  assert.match(pending, /<strong>מועד הבחינה:<\/strong> טרם פורסם/);
  assert.doesNotMatch(faq(pending).mainEntity[0].name, /\d{4}/);
  assert.match(faq(pending).mainEntity[0].acceptedAnswer.text, /מועד הבחינה טרם פורסם/);
});

test('a track with no published exam date says so and draws no countdown', () => {
  // Every track has a date today, so the undated case is a fixture.
  const html = render('anesthesia', (p, t) => { delete t.exam.date; });
  const out = served(html);
  assert.ok(out.includes('בחינת שלב א׳ · מועד הבחינה טרם פורסם'));
  assert.ok(!html.includes('data-exam-date="'));
  assert.ok(!out.includes('class="cd-days"'));
  assert.ok(out.includes('href="https://www.ima.org.il/Internship/Events.aspx"'));
  // Marked so phones can drop the dateless box (the CSS rule lives in the template).
  assert.ok(out.includes('class="countdown pending enter"'));
});

test('a dated countdown is never marked pending', () => {
  assert.ok(!served(render('family-medicine')).includes('countdown pending'));
});

test('every sample question explains each wrong answer on its own', () => {
  // The card promises "why the distractors are wrong": one labelled paragraph
  // per wrong option, never a shared "ב, ג, ד:" block.
  for (const id of ['geriatrics', 'psychiatry', 'anesthesia', 'obgyn', 'pediatrics']) {
    const page = JSON.parse(readFileSync(new URL(`../specialties/${id}.json`, import.meta.url), 'utf8'));
    for (const q of page.questions) {
      const letters = 'אבגד';
      const wrong = q.options.map((o, i) => (o.right ? null : letters[i])).filter(Boolean);
      for (const l of wrong) assert.ok(q.explanationHtml.includes(`<strong>${l}.`), `${id}: no paragraph for ${l}`);
      assert.ok(!/<strong>[אבגד], /.test(q.explanationHtml), `${id}: grouped distractors`);
    }
  }
});

test('orthopedics is still a waitlist page with its own source and interest key', () => {
  const html = render('orthopedics');
  assert.ok(html.includes("source: 'landing_ortho'"));
  assert.ok(html.includes("p_interest: 'orthopedics'"));
  assert.ok(html.includes('<link rel="canonical" href="https://meduxa.ai/orthopedics" />'));
});

test('geriatrics, psychiatry, obgyn and anesthesia are open: app links with their own bundle, no waitlist', () => {
  for (const id of ['geriatrics', 'psychiatry', 'obgyn', 'anesthesia']) {
    const html = render(id), out = served(html);
    for (const pl of ['hero', 'nav', 'closing']) assert.ok(out.includes(`https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=${pl}&amp;bundle=${id}"`), `${id} ${pl}`);
    assert.ok(!html.includes('id="notifyForm"') && !html.includes('p_interest'), id);
    assert.ok(!/בקרוב[:,]|נבנה עכשיו|לא פתוחה/.test(out), id);
    assert.ok(out.includes('פתוח עכשיו: '), id);
    assert.ok(out.includes(examDay(id)), id);
  }
});

test('countdown is readable without script', () => {
  const out = served(render('family-medicine'));
  assert.ok(out.includes('בחינת שלב א׳'));
  // The date itself comes from tracks.json (kept current by check-ima-dates).
  assert.ok(out.includes(examDay('family-medicine')));
  assert.ok(out.includes('לפי לוח הבחינות של הר״י · המועד עשוי להשתנות'));
  assert.ok(out.includes('href="https://www.ima.org.il/Internship/Events.aspx"'));
});

test('countdown script is the tested function', () => {
  const js = scripts(render('family-medicine'));
  assert.ok(js.includes(daysUntil.toString()));
  assert.ok(js.includes(countdownState.toString()));
  assert.ok(js.includes('מועד הבחינה הבא יפורסם בקרוב'));
  assert.ok(js.includes('הבחינה היום'));
});

// Runs the countdown script as shipped in a rendered page, in a vm against a
// minimal stub DOM and a fixed clock (Israel calendar days, so now is given as
// a UTC instant). Returns what the script left on the stub elements.
function runCountdown(html, { now, examDate, partB = null, breakIntl = false }) {
  const js = scripts(html);
  const start = js.indexOf('// Exam countdown.');
  assert.ok(start >= 0, 'countdown script not found');
  const open = js.indexOf('(function () {', start);
  const close = js.indexOf('\n  })();', open);
  assert.ok(open >= 0 && close >= 0, 'countdown IIFE not found');
  const code = js.slice(open, close + '\n  })();'.length);
  const el = (o = {}) => ({ hidden: true, textContent: '', ...o });
  const num = el({ hidden: false }), unit = el(), exam = el({ textContent: 'SERVED' });
  const line = el({ querySelector: (q) => (q === '[data-days]' ? num : q === '[data-cd-unit]' ? unit : null) });
  const box = { getAttribute: () => examDate, querySelector: (q) => (q === '.cd-days' ? line : q === '.cd-exam' ? exam : q === '[data-part-b]' ? partB : null) };
  const ctx = vm.createContext({ document: { querySelector: (q) => (q === '[data-exam-date]' ? box : null) } });
  vm.runInContext(`Date = class extends Date { constructor(...a) { super(...(a.length ? a : [${JSON.stringify(now)}])); } };`, ctx);
  if (breakIntl) vm.runInContext('Intl = { DateTimeFormat: function () { throw new Error("no Intl"); } };', ctx);
  vm.runInContext(code, ctx);
  return { lineHidden: line.hidden, num: String(num.textContent), numHidden: num.hidden, unit: unit.textContent, exam: exam.textContent };
}

test('countdown script: future shows the number, today says so, past gives way to the next-date line, a failure leaves the served date alone', () => {
  const NEXT = 'מועד הבחינה הבא יפורסם בקרוב';
  for (const id of PAGES) {
    const html = render(id);
    // 2027-06-14 is the exam; 10:00Z is the same Israel calendar day.
    const future = runCountdown(html, { now: '2027-06-09T10:00:00Z', examDate: '2027-06-14' });
    assert.deepEqual(future, { lineHidden: false, num: '5', numHidden: false, unit: 'ימים לבחינה', exam: 'SERVED' }, id);
    const tomorrow = runCountdown(html, { now: '2027-06-13T10:00:00Z', examDate: '2027-06-14' });
    assert.equal(tomorrow.num, '1', id);
    assert.equal(tomorrow.unit, 'יום לבחינה', id);
    // 22:30Z on the 13th is already the 14th in Israel (UTC+3 in June).
    const today = runCountdown(html, { now: '2027-06-13T22:30:00Z', examDate: '2027-06-14' });
    assert.equal(today.lineHidden, false, id);
    assert.equal(today.numHidden, true, id);
    assert.equal(today.unit, 'הבחינה היום', id);
    assert.equal(today.exam, 'SERVED', id);
    const past = runCountdown(html, { now: '2027-06-15T10:00:00Z', examDate: '2027-06-14' });
    assert.equal(past.exam, page(id).examGuide ? 'מועד חלק א׳ הבא יפורסם בלוח הר״י' : NEXT, id);
    assert.equal(past.lineHidden, true, id);
    assert.equal(past.num, '', id);
    // Failure: Intl throws, or the day count is NaN. Nothing is touched, and
    // "NaN" and the next-date line never appear.
    for (const bad of [{ breakIntl: true, examDate: '2027-06-14' }, { examDate: 'bogus' }]) {
      const r = runCountdown(html, { now: '2027-06-09T10:00:00Z', ...bad });
      assert.deepEqual(r, { lineHidden: true, num: '', numHidden: false, unit: '', exam: 'SERVED' }, `${id} ${JSON.stringify(bad)}`);
      assert.ok(!JSON.stringify(r).includes('NaN'), id);
    }
  }
});

test('a passed Part B date is hidden, one still ahead stays', () => {
  const html = render('cardiology');
  const run = (now) => {
    const partB = { hidden: false, getAttribute: () => '2026-12-16' };
    runCountdown(html, { now, examDate: '2026-12-15', partB });
    return partB.hidden;
  };
  assert.equal(run('2026-12-14T10:00:00Z'), false);
  assert.equal(run('2026-12-16T10:00:00Z'), false);
  assert.equal(run('2026-12-17T10:00:00Z'), true);
});

test('a track sold for an estimated sitting names the date /prices names; the others name none', () => {
  const sold = JSON.parse(readFileSync(new URL('../prices.json', import.meta.url), 'utf8')).specialties.filter((t) => t.estimate?.onSale);
  assert.deepEqual(sold.map((t) => t.id).sort(), ['cardiology', 'nephrology']);
  for (const t of sold) {
    const day = t.estimate.date.split('-').reverse().join('.');
    assert.match(served(render(t.id)), new RegExp(`המסלולים בתשלום הם למועד הבא · תאריך משוער: <time[^>]*>${day.replaceAll('.', '\\.')}</time>`));
  }
  assert.ok(!render('psychiatry').includes('תאריך משוער:'));
});

test('sources are escaped and LTR-isolated', () => {
  const out = render('family-medicine', (p, t) => { t.sources = [{ title: "Brenner & Rector's The Kidney 11e", kind: 'book' }]; });
  assert.ok(out.includes('<span class="ltr-iso">Brenner &amp; Rector&#39;s The Kidney 11e</span>'));
  // The section names no category per item, since some "guideline" entries are articles.
  // Each item reads as its title and nothing else: no "guideline"/"book" tag.
  const unescape = (s) => s.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const id of PAGES) {
    const section = render(id).match(/<section class="sources"[\s\S]*?<\/section>/)[0];
    const items = [...section.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => unescape(m[1]));
    assert.deepEqual(items.sort(), track(id).sources.map((x) => x.title).sort());
  }
});

test('sources speak in the future tense on a page with no questions yet', () => {
  const built = render('anesthesia');
  assert.ok(built.includes('על מה מבוססים ההסברים') && built.includes('שמהם לקוחים'));
  const empty = render('orthopedics');
  assert.ok(empty.includes('על מה יתבססו ההסברים') && empty.includes('שמהם יילקחו'));
  assert.ok(!empty.includes('על מה מבוססים') && !empty.includes('שמהם לקוחים'));
  // A live page's explanations exist even with no sample question on the page.
  assert.ok(render('cardiology').includes('על מה מבוססים ההסברים'));
  assert.ok(render('cardiology', (p) => { p.mode = 'soon'; p.signup = page('orthopedics').signup; p.questions = []; delete p.app; delete p.examGuide; }).includes('על מה יתבססו ההסברים'));
});

test('option text is one flex item, so Latin runs stay inline', () => {
  const out = render('nephrology');
  const opts = [...out.matchAll(/<button type="button" class="q-opt"(?:"[^"]*"|[^>"])*>([\s\S]*?)<\/button>/g)].map((m) => m[1]);
  assert.equal(opts.length, 20);
  for (const inner of opts) {
    assert.match(inner, /^<span class="q-key">[^<]*<\/span><span class="q-opt-text">[\s\S]*<\/span><i class="ph [^"]*" aria-hidden="true"><\/i>$/);
  }
  assert.ok(out.includes('<span class="q-opt-text">מדובר בנוגדנים מונומרים <span class="ltr-iso">(monomeric)</span> מסוג <span class="ltr-iso">IgA 2</span></span>'));
  assert.ok(out.includes('<span class="ltr-iso">IgA Nephropathy</span>'));
});

test('questions section is omitted when empty and numbered when present', () => {
  const none = render('family-medicine', (p) => { p.questions = []; });
  assert.ok(!none.includes('id="q-title"'));
  assert.ok(!none.includes('class="q-opt"'));

  const two = render('family-medicine', (p) => { p.questions = [p.questions[0], page('pediatrics').questions[0]]; });
  assert.ok(two.includes('שאלה 1 מתוך 2'));
  assert.equal(two.match(/<button[^>]*\sdata-right[\s>]/g).length, 2);
  assert.match(two, /class="q-step q-prev"/);

  // One question: no "1 of 1" and no previous/next (Ruling 2).
  const one = render('family-medicine');
  assert.ok(!one.includes('מתוך 1'));
  assert.ok(!one.includes('class="q-step'));
  assert.equal(one.match(/<button[^>]*\sdata-right[\s>]/g).length, 1);
});

test('the tutor box carries the Socrates avatar, sized, on every page with questions', () => {
  const avatar = /<img class="q-avatar" src="\/socrates-avatar-64\.png" srcset="\/socrates-avatar-64\.png 2x, \/socrates-avatar-128\.png 3x" width="32" height="32" alt="" decoding="async">/;
  for (const id of PAGES) {
    const out = render(id);
    if (!page(id).questions?.length) continue;
    assert.match(scripts(out), avatar, `${id} tutor box has no avatar`);
    assert.doesNotMatch(scripts(out), /q-tutor"><i /, `${id} tutor box still shows the old icon`);
  }
  // No questions, no sample-question tutor box. The features tile and the comparison row
  // carry their own avatar on every page, so only the box's `q-avatar` must be absent.
  assert.doesNotMatch(render('family-medicine', (p) => { p.questions = []; delete p.examBased; }), /class="q-avatar"/);
  for (const [f, px] of [['socrates-avatar-64.png', 64], ['socrates-avatar-128.png', 128]]) {
    const b = readFileSync(new URL('../' + f, import.meta.url));
    assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG', `${f} is not a PNG`);
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [px, px], `${f} is not ${px}x${px}`);
  }
});

test('no placeholder survives', () => {
  for (const id of PAGES) {
    for (const out of [render(id), render(id, (p) => { p.questions = []; delete p.examBased; })]) {
      assert.doesNotMatch(out, /\{\{/);
      assert.doesNotMatch(out, /<!-- (\/)?if:/);
    }
  }
});

test('validatePage rejects a soon page without signup and a live page without app links', () => {
  for (const id of PAGES) assert.doesNotThrow(() => validatePage(page(id), track(id)));
  const soon = page('orthopedics'); delete soon.signup;
  assert.throws(() => validatePage(soon, track('orthopedics')), /signup/);
  const live = page('orthopedics'); live.mode = 'live'; delete live.signup;
  assert.throws(() => validatePage(live, track('orthopedics')), /app/);
  live.app = { hrefHero: 'https://app.meduxa.ai/?signup=1&src=landing&pl=hero' };
  assert.throws(() => validatePage(live, track('orthopedics')), /hrefNav/);
  live.app.hrefNav = 'https://app.meduxa.ai/?signup=1&src=landing&pl=nav';
  assert.throws(() => validatePage(live, track('orthopedics')), /hrefClosing/);
});

test('FM is live and quotes the full-band launch prices with their validity and no waitlist', () => {
  const fm = render('family-medicine');
  const prices = JSON.parse(read('prices.json'));
  const spec = prices.specialties.find((s) => s.id === 'family-medicine');
  const level = prices.levels[spec.level];
  const until = prices.launch.lastDate.split('-').reverse().join('.');
  assert.ok(fm.includes(`ברכישה עד ${until}, יותר מ־90 יום לפני הבחינה`));
  for (const tier of ['basic', 'premium']) {
    assert.ok(fm.includes(`${launchPrice(level[tier][0], prices.launch.percent)} ש״ח`));
  }
  assert.ok(fm.includes('href="/prices#family-medicine"'));
  assert.ok(!fm.includes('p_interest'));
  assert.ok(fm.includes('פתוח עכשיו'));
});

// Beyond the brief: the cases the template rules and the review focus lean on.

test('validatePage rejects a question without exactly one right answer, and an unknown track', () => {
  const p = page('family-medicine');
  p.questions[0].options.forEach((o) => delete o.right);
  assert.throws(() => validatePage(p, track('family-medicine')), /exactly one right/);
  assert.throws(() => validatePage(page('family-medicine'), track('pediatrics')), /trackId/);
});

test('a live page gets the app links and no sign-up form or script', () => {
  const out = render('family-medicine', (p) => {
    p.mode = 'live';
    delete p.signup;
    p.app = { hrefHero: 'https://app.meduxa.ai/?signup=1&src=landing&pl=hero', hrefNav: 'https://app.meduxa.ai/?signup=1&src=landing&pl=nav', hrefClosing: 'https://app.meduxa.ai/?signup=1&src=landing&pl=closing' };
  });
  // The nav "start learning" button is a sign-up link, never an in-page #start anchor.
  assert.ok(out.includes('href="https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=nav" data-fm-cta="nav_start">התחילו ללמוד</a>'));
  assert.ok(!out.includes('href="#start">התחילו ללמוד'));  assert.ok(out.includes('href="https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=hero" data-fm-cta="hero"'));
  assert.ok(out.includes('href="https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=closing" data-fm-cta="closing"'));
  assert.ok(!out.includes('id="notifyForm"'));
  assert.ok(!out.includes('waitlist'));
});

test('a wrong option without a tutor line carries its reason, escaped', () => {
  const out = render('family-medicine', (p) => {
    const o = p.questions[0].options[0];
    delete o.tutor;
    o.why = 'Lancet & "NEJM" {{24h ABPM}}';
  });
  assert.ok(out.includes('data-why="Lancet &amp;amp; &amp;quot;NEJM&amp;quot; <span class=&quot;ltr-iso&quot;>24h ABPM</span>"'));
});

test('page text with markup characters is escaped, and the JS success line stays one string', () => {
  const out = render('orthopedics', (p) => {
    p.chip = 'a < b';
    p.signup.successText = "it's \\ </script>";
  });
  assert.ok(out.includes('a &lt; b'));
  assert.ok(out.includes("textContent = 'it\\'s \\\\ \\x3c/script>';"));
});

test('shipped pages are in sync with their data', () => {
  for (const id of PAGES) {
    const t = track(id);
    assert.equal(render(id), read(t.href.slice(1) + '.html'), `${id} drifted`);
  }
});

test('nephrology is a live page with app links and no form', () => {
  const out = render('nephrology');
  const s = served(out);
  assert.ok(s.includes('https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=hero'));
  assert.ok(s.includes('https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=closing'));
  assert.ok(s.includes('התחילו ללמוד — חינם'));
  assert.ok(s.includes('בחינה במקצוע-על — חלק א׳'));
  assert.ok(s.includes(examDay('nephrology')));
  assert.ok(s.includes('Brenner &amp; Rector'));
  assert.ok(!out.includes('id="notifyForm"'));
  assert.ok(!out.includes('מחיר השקה'));
  assert.ok(!out.includes('שלב א׳'), 'no stage wording on the nephrology page');
  assert.ok(out.includes('<link rel="canonical" href="https://meduxa.ai/nephrology" />'));
  assert.ok(out.includes('https://meduxa.ai/og-nephrology.png'));
  assert.equal(out.match(/class="q-item"/g).length, 5, 'the five owner-approved questions');
});

test('a live page sends nephro_app_click for its two app links, home click for the rest; soon pages are untouched', () => {
  const live = scripts(render('nephrology'));
  assert.ok(live.includes("'nephro_app_click'"));
  assert.ok(live.includes("'nephro_home_click'"));
  assert.ok(live.includes("'hero'") && live.includes("'closing'"));
  assert.ok(!render('nephrology').includes('"coming soon"'));
  for (const id of SOON) assert.ok(!render(id).includes('_app_click'), `${id} must not get an app click event`);
});

test('the live page closing and later-line carry no "opening day" or waitlist wording', () => {
  const out = render('nephrology');
  assert.ok(!out.includes('ביום הפתיחה'));
  assert.ok(!out.includes('waitlist'));
  assert.ok(!out.includes('בקרוב:'));
});

test('cardiology is a live page: app links, no waitlist, parts A and B, no expert-review claim', () => {
  const out = render('cardiology');
  const s = served(out);
  assert.ok(s.includes('https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=cardio_hero'));
  assert.ok(s.includes('https://app.meduxa.ai/?signup=1&amp;src=landing&amp;pl=cardio_closing'));
  assert.ok(out.includes('cardio_app_click'));
  assert.ok(!s.includes('id="notifyForm"'));
  assert.ok(!out.includes('waitlist'));
  assert.ok(!s.includes('בקרוב:'));
  assert.ok(s.includes('פתוח עכשיו: קרדיולוגיה, מקצוע-על'));
  // The sample-question script ships only with a question; cardiology has one, so it is present.
  assert.ok(out.includes('cardio_sample_question'));
  assert.ok(s.includes(examDay('cardiology')));
  assert.ok(s.includes(track('cardiology').exam.nameHe));
  assert.ok(s.includes('Braunwald'));
  assert.ok(!out.includes('מחיר השקה'));
  assert.ok(!out.includes('הנחה קבוצתית'));
  // The testimonial is a person's approved wording, so only it may say "stage A".
  assert.ok(!out.replace(/<section class="sec testimonial"[\s\S]*?<\/section>/, '').includes('שלב א׳'), 'IMA name for cardiology is the sub-specialty part, never stage A');
  assert.ok(!out.includes('landing_fm') && !out.includes('landing_peds'));
  assert.ok((out.match(/data-k="[a-d]"/g) || []).length === 4, 'one sample question with four options');
  assert.ok(!out.includes('ביקורת מומחה'), 'no expert-review claim for cardiology');
  assert.ok(out.includes('<link rel="canonical" href="https://meduxa.ai/cardiology" />'));
  assert.ok(out.includes('https://meduxa.ai/og-cardiology.png?v=2'));
});

test('no page makes the expert-review claim; the optional review row still renders when filled and is strict when half-filled', () => {
  // Wording dropped by the owner on 2026-12-24.
  for (const id of ['family-medicine', 'pediatrics', 'nephrology']) assert.ok(!page(id).cmpReview && !render(id).includes('ביקורת מומחה'), `${id} makes no expert-review claim`);
  assert.equal(render('cardiology', (p) => { p.cmpReview = { label: 'x', full: 'y' }; }).includes('<th scope="row">x</th>'), true);
  const half = page('family-medicine'); half.cmpReview = { label: 'x' };
  assert.throws(() => validatePage(half, track('family-medicine')), /cmpReview\.full/);
});

test('approved questions render with the rights note', () => {
  const NOTE = 'השאלות מבוססות על נושאים ממבחני עבר ונערכו על ידי הצוות שלנו.';
  const neph = render('nephrology');
  assert.ok(neph.includes(`שאלה 1 מתוך ${page('nephrology').questions.length}`));
  assert.equal(served(neph).split(NOTE).length - 1, 1);
  // The hand-written FM/peds questions are not from past exams: no note there.
  for (const id of ['family-medicine', 'pediatrics']) assert.ok(!render(id).includes(NOTE), id);
  // A page with one question says so in the singular.
  const ONE = 'השאלה מבוססת על נושא ממבחני עבר ונערכה על ידי הצוות שלנו.';
  for (const id of ['anesthesia', 'geriatrics', 'obgyn', 'psychiatry']) {
    const html = served(render(id));
    assert.equal(html.split(ONE).length - 1, 1, id);
    assert.ok(!html.includes(NOTE), id);
  }
  assert.ok(!served(neph).includes(ONE));
  assert.throws(() => validatePage({ ...page('cardiology'), questions: [], examBased: true }, track('cardiology')), /examBased needs questions/);
  assert.throws(() => validatePage({ ...page('nephrology'), examBased: 'yes' }, track('nephrology')), /examBased must be true or absent/);
});

test('every specialty page carries valid WebPage + BreadcrumbList + Course JSON-LD for its own URL', () => {
  for (const id of PAGES) {
    const html = render(id);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">\r?\n([\s\S]*?)\r?\n<\/script>/g)].map((m) => JSON.parse(m[1]));
    const types = ['WebPage', 'BreadcrumbList', 'Course'];
    if (FOCUS.includes(id)) {
      types.push('FAQPage');
      const faq = blocks.find((b) => b['@type'] === 'FAQPage');
      assert.equal(faq.mainEntity.length, 6, id);
      for (const question of faq.mainEntity) {
        assert.equal(question['@type'], 'Question');
        assert.equal(question.acceptedAnswer['@type'], 'Answer');
        assert.ok(served(html).includes(`<h3>${esc(question.name)}</h3><p>${esc(question.acceptedAnswer.text)}</p>`), id);
      }
    }
    assert.deepEqual(blocks.map((b) => b['@type']), types, id);
    const url = 'https://meduxa.ai' + track(id).href;
    const web = blocks.find((b) => b['@type'] === 'WebPage');
    const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList');
    const course = blocks.find((b) => b['@type'] === 'Course');
    assert.equal(web.url, url, id);
    assert.equal(web.inLanguage, 'he', id);
    assert.ok(!/\{\{|\}\}/.test(web.name + web.description + course.name + course.description), `${id}: Latin-run markers leaked into JSON-LD`);
    assert.deepEqual(crumbs.itemListElement.map((i) => i.position), [1, 2], id);
    assert.equal(crumbs.itemListElement[1].item, url, id);
    assert.equal(course.url, url, id);
    assert.equal(course.provider.name, 'MeduXa', id);
    assert.equal(course.hasCourseInstance.courseMode, 'online', id);
    assert.equal(Boolean(course.offers), page(id).mode === 'live', id);
  }
});

test('JSON-LD cannot be broken out of by a "<" in page copy', () => {
  const html = render('nephrology', (p) => { p.description = 'x </script><img src=x> y'; });
  const block = html.match(/<script type="application\/ld\+json">\r?\n([\s\S]*?)\r?\n<\/script>/)[1];
  assert.ok(!block.includes('<'));
  assert.ok(JSON.parse(block).description.includes('</script>'));
});

// Google weighs the start of a title most, so a soon page leads with what people
// search for ("הכנה לשלב א׳ ב…") and says "בקרוב" after it, never before and never dropped.
// Google cuts titles at about 60 characters, so the whole title stays under that
// and "בקרוב" is never the part that falls off.
test('soon-page titles lead with the exam and still say they are coming soon', () => {
  const soon = JSON.parse(readFileSync(new URL('../tracks.json', import.meta.url), 'utf8')).tracks
    .filter((t) => t.status === 'soon');
  assert.ok(soon.length >= 1);
  for (const t of soon) {
    const { title } = JSON.parse(readFileSync(new URL(`../specialties/${t.id}.json`, import.meta.url), 'utf8'));
    assert.equal(title, `הכנה לשלב א׳ ב${t.he.inline}, בקרוב | MeduXa.ai`, t.id);
    assert.ok([...title].length <= 60, `${t.id}: title is ${[...title].length} characters`);
  }
});

test('the h1 is the page subject (heroStage); the campaign line is a <p>, and the sample-question label is not a heading', () => {
  for (const id of PAGES) {
    const html = render(id);
    const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)];
    assert.equal(h1s.length, 1, id);
    const currentYear = tracks.map((t) => t.exam.date?.slice(0, 4) || '').sort().at(-1);
    const expectedYear = track(id).exam.date?.startsWith(currentYear + '-') ? ' ' + currentYear : '';
    assert.equal(h1s[0][1].replace(/<[^>]+>/g, ''), page(id).heroStage + expectedYear, id);
    const title = html.match(/<title>(.*?)<\/title>/)?.[1];
    if (FOCUS.includes(id)) {
      const year = track(id).exam.date?.slice(0, 4);
      const subject = year ? `${page(id).heroStage} ${year}` : page(id).heroStage;
      assert.equal(title, `${subject}: שאלות, מועד ומחיר | מדוקסה`, id);
    } else if (expectedYear) {
      assert.ok(title.includes(currentYear), id);
    } else {
      assert.equal(title, page(id).title, id);
    }
    assert.match(html, /<p class="slogan[^"]*"[^>]*>הבחינה לא השתנתה\.<br><span class="grad">הדרך להתכונן אליה, כן\.<\/span><\/p>/, id);
    assert.ok(!/<h[2-6][^>]*class="q-title"/.test(html), id);
  }
});

test('the sign-up button names the same action as the nav and hero links', () => {
  const html = render('orthopedics');
  assert.ok(html.includes('<button id="notifySubmit" class="btn" type="submit">הרשמה לעדכון</button>'));
  assert.ok(!html.includes('עדכנו אותי'));
});

test('board-exam guide serves the Part B date and official reading above the fold for both tracks', () => {
  for (const id of ['nephrology', 'cardiology']) {
    const t = track(id);
    const out = served(render(id));
    const guide = out.match(/<div class="countdown[^>]*>([\s\S]*?)<\/div>/)?.[1];
    assert.ok(guide?.includes('ספרות לבחינה באתר הר״י'), id);
    assert.ok(guide.includes('https://www.ima.org.il/Internship/StaticPage.aspx?Page=14446'), id);
    assert.ok(guide.includes(t.exam.date.split('-').reverse().join('.')), id);
    assert.ok(guide.includes('חלק ב׳') && guide.includes(t.partB.date.split('-').reverse().join('.')), id);
    assert.ok(guide.includes(`href="/${id}/sources"`), id);
    assert.ok(out.indexOf('ספרות לבחינה באתר הר״י') < out.indexOf('<section class="sources"'), id);
  }
});

test('nephrology and cardiology point to their on-page sample questions; geriatrics has no exam guide', () => {
  const neph = served(render('nephrology'));
  const cardio = served(render('cardiology'));
  assert.match(neph, /href="#q-title">שאלות לדוגמה ללא הרשמה/);
  assert.ok(neph.includes('id="q-title"'));
  assert.match(cardio, /href="#q-title">שאלות לדוגמה ללא הרשמה/);
  assert.ok(cardio.includes('id="q-title"'));
  assert.ok(cardio.includes('id="start"'));
  assert.ok(!served(render('geriatrics')).includes('ספרות לבחינה באתר הר״י'));
});

test('a past Part A does not announce that the entire exam has no scheduled date', () => {
  const html = render('cardiology');
  const r = runCountdown(html, { now: '2026-12-15T22:00:00Z', examDate: '2026-12-15' });
  assert.equal(r.exam, 'מועד חלק א׳ הבא יפורסם בלוח הר״י');
  assert.ok(served(html).includes('מועד שפורסם לחלק ב׳'));
});

test('the exam guide requires an actual sources page and a live track', () => {
  assert.throws(() => render('cardiology', (p) => { delete p.sourcesHref; }), /examGuide/);
  assert.throws(() => render('cardiology', (p) => { p.mode = 'soon'; }), /examGuide/);
});

test('no page asks for a join code: every live page starts free and names the paid plans', () => {
  for (const id of PAGES) {
    const html = render(id), out = served(html);
    assert.doesNotMatch(html, /קוד הצטרפות|הצטרפות עם קוד|פיילוט/, id);
    if (page(id).mode !== 'live') continue;
    assert.match(out, /data-\w+-cta="hero">התחילו ללמוד — חינם/, id);
    assert.match(out, /data-\w+-cta="closing">התחילו ללמוד — חינם/, id);
    assert.ok(out.includes('5 שאלות ביום, עד 30 בחודש'), id);
    assert.ok(out.includes(`href="/prices#${id}"`), id);
    // Starting is free, the course as a whole is not.
    assert.ok(html.includes('"category":"Partially Free"'), id);
  }
  for (const id of ['cardiology', 'nephrology']) assert.match(served(render(id)), /href="#q-title">שאלות לדוגמה ללא הרשמה/, id);
});

test('written subspecialty exams use Part A in the title and heading', () => {
  assert.match(render('nephrology'), /<title>הכנה לחלק א׳ בנפרולוגיה \d{4}: שאלות ומועדים \| מדוקסה<\/title>/);
  assert.match(render('nephrology'), />הכנה לחלק א׳ בנפרולוגיה \d{4}<\/h1>/);
  const cardiology = render('cardiology');
  assert.match(cardiology, /<title>הכנה לחלק א׳ בקרדיולוגיה[^<]*<\/title>/);
  assert.match(cardiology, />הכנה לחלק א׳ בקרדיולוגיה(?: \d{4})?<\/h1>/);
  assert.match(cardiology, /לחלק א׳ ולחלק ב׳/);
});

test('early-access tracks distinguish demo questions from access to the full package', () => {
  for (const id of PAGES.filter((id) => page(id).mode === 'soon')) {
    const out = served(render(id));
    assert.match(out, /החבילה עדיין לא פתוחה לתרגול/);
    assert.match(out, /הרשמה לעדכון/);
  }
});
