#!/usr/bin/env node
// Renders the specialty pages (/family-medicine, /pediatrics, …) from one
// template, specialty.template.html, and one data file per page,
// specialties/<track-id>.json. The exam (name, date, IMA link) and the
// sources list come from that track in tracks.json, so the homepage and the
// page can never disagree. Each page is written to <track href>.html at the
// repo root and committed: the site still has no build step at deploy.
//
//   node scripts/render-specialties.mjs           rewrite every page
//   node scripts/render-specialties.mjs --check   exit 1 if any page differs
//
// Template syntax:
//   {{name}}      escaped text (a dotted path such as {{signup.source}} works)
//   {{{name}}}    HTML, inserted as it is. Alone on its line, every line of
//                 the value gets that line's indentation.
//   <!-- if:flag --> … <!-- /if:flag -->   kept only when the flag is on.
//                 Flags: soon, live (from mode), questions (any questions),
//                 review (page has cmpReview, the expert-review comparison row),
//                 testimonial (page has testimonial: { quote, by }, a real person's
//                 approved words, shown verbatim).
// The countdown, sources, questions, status states and perks are built here
// and inserted with {{{countdown}}}, {{{sources}}}, {{{questions}}},
// {{{states}}} and {{{perks}}}.
//
// Page data: plain-text fields are escaped. In description and ogDescription,
// {{examDateClause}} inserts the official date when published. In lead, state titles and text,
// question topic, stem, option text, why, quote and citation, {{…}} marks a
// Latin run inside Hebrew (as in tracks.json). Fields ending in Html, a perk's
// html and an option's tutor line are trusted HTML, written by hand.
//
// Plain Node, no dependencies.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, rich, FOCUS_TRACKS, validate as validateTracks } from './render-tracks.mjs';
import { launchPrice } from './render-prices.mjs';
import { daysUntil, countdownState } from './countdown.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://meduxa.ai';
const DEFAULT_TRACKS = JSON.parse(readFileSync(join(root, 'tracks.json'), 'utf8')).tracks;
// Track id -> the estimated sitting its plans are sold for (prices.json), so this page and /prices name one date.
const PRICES = JSON.parse(readFileSync(join(root, 'prices.json'), 'utf8'));
const SOLD_ESTIMATE = Object.fromEntries(PRICES.specialties
  .filter((t) => t.estimate?.onSale).map((t) => [t.id, t.estimate.date]));
const KEYS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];
const MAX_QUESTIONS = 5;
const TEXT = ['title', 'description', 'ogDescription', 'ogImage', 'ogImageAlt', 'chip', 'heroStage', 'lead',
  'statementHtml', 'featuresLead', 'cmpStyle.label', 'cmpStyle.full'];

// Inside a double-quoted attribute only & and " need escaping, and the value
// may carry HTML (data-tutor is shown with innerHTML), as the pages always did.
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
// The body of a single-quoted JS string inside <script>.
const jsStr = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/</g, '\\x3c')
  .replace(/\r?\n/g, '\\n').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
// 'YYYY-MM-DD' → 'DD.MM.YYYY'
const dateText = (iso) => iso.split('-').reverse().join('.');
const isHebrew = (s) => /[\u0590-\u05FF]/.test(s);

function lookup(obj, path) {
  let v = obj;
  for (const k of path.split('.')) v = v == null ? undefined : v[k];
  return v;
}

export function validatePage(page, track) {
  const fail = (msg) => { throw new Error(`specialties/${page && page.trackId}.json: ${msg}`); };
  if (!track || page.trackId !== track.id) fail(`trackId ${JSON.stringify(page.trackId)} does not match track ${track && track.id}`);
  if (!/^\/[a-z0-9-]+$/.test(track.href || '')) fail(`track href must look like /some-page: ${JSON.stringify(track.href)}`);
  if (!/^[a-z]+$/.test(page.prefix || '')) fail('prefix must be lowercase letters');
  if (page.mode !== 'soon' && page.mode !== 'live') fail('mode must be "soon" or "live"');
  if (page.sourcesHref !== undefined && !/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(page.sourcesHref)) fail('sourcesHref must be a site path such as /cardiology/sources');
  if (page.examGuide !== undefined && (page.examGuide !== true || page.mode !== 'live' || !page.sourcesHref)) fail('examGuide needs a live track and a sources page');
  for (const k of TEXT) if (!lookup(page, k)) fail(`${k} is required`);
  // The comparison row on expert review is optional: a page whose questions are
  // not (yet) reviewed leaves cmpReview out and the row is not rendered.
  if (page.cmpReview !== undefined) for (const k of ['cmpReview.label', 'cmpReview.full']) if (!lookup(page, k)) fail(`${k} is required when cmpReview is present`);
  if (page.testimonial !== undefined) for (const k of ['testimonial.quote', 'testimonial.by']) if (!lookup(page, k)) fail(`${k} is required when testimonial is present`);
  if (!Array.isArray(page.states) || !page.states.length) fail('states must be a non-empty list');
  for (const s of page.states) {
    if (s.kind !== 'done' && s.kind !== 'build') fail('state kind must be "done" or "build"');
    if (!/^[a-z-]+$/.test(s.icon || '')) fail('state icon must be a Phosphor icon name, e.g. "check-circle"');
    if (!s.title || !s.text) fail('every state needs a title and text');
  }
  if (page.mode === 'soon') {
    const s = page.signup;
    if (!s) fail('a soon page needs signup');
    for (const k of ['source', 'interest']) if (!/^[a-z_]+$/.test(s[k] || '')) fail(`signup.${k} must be a lowercase key`);
    for (const k of ['consentText', 'successText']) if (!s[k]) fail(`signup.${k} is required`);
    if (!Array.isArray(s.perks) || !s.perks.length) fail('signup.perks must be a non-empty list');
    for (const p of s.perks) {
      if (typeof p === 'string' ? !p : !p || !p.html || !/^[a-z-]+$/.test(p.icon || '')) fail('a perk is an HTML string or { icon, html }');
    }
  } else {
    if (!page.app) fail('a live page needs app links (app.hrefHero, app.hrefNav, app.hrefClosing)');
    for (const k of ['hrefHero', 'hrefNav', 'hrefClosing']) if (!/^https:\/\//.test(page.app[k] || '')) fail(`app.${k} must be an https URL`);
  }
  if (!Array.isArray(page.questions)) fail('questions must be a list (empty for none)');
  if (page.questions.length > MAX_QUESTIONS) fail(`at most ${MAX_QUESTIONS} questions`);
  page.questions.forEach((q, i) => {
    const qfail = (msg) => fail(`question ${i + 1}: ${msg}`);
    for (const k of ['topic', 'stem', 'explanationHtml']) if (!q[k]) qfail(`${k} is required`);
    if (!!q.quote !== !!q.citation) qfail('quote and citation go together');
    if (!q.quote && !/class="q-src"/.test(q.explanationHtml)) qfail('needs a quote and citation (or a q-src figure in explanationHtml)');
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > KEYS.length) qfail(`needs 2–${KEYS.length} options`);
    if (q.options.filter((o) => o.right === true).length !== 1) qfail('needs exactly one right option');
    const keys = new Set();
    for (const o of q.options) {
      if (!/^[a-z]$/.test(o.key || '') || keys.has(o.key)) qfail(`option keys must be distinct letters: ${JSON.stringify(o.key)}`);
      keys.add(o.key);
      if (!o.text) qfail(`option ${o.key} needs text`);
      if (!o.right && !o.tutor && !o.why) qfail(`wrong option ${o.key} needs a tutor line or a why`);
    }
  });
  // examBased: the questions are edited from past-exam topics, and the page says so.
  if (page.examBased !== undefined && page.examBased !== true) fail('examBased must be true or absent');
  if (page.examBased && !page.questions.length) fail('examBased needs questions');
}

// The served HTML names the exam and its date; the page script only adds
// the day count to <b data-days> (or swaps in the "today" / "next date" text).
function countdown(track, page) {
  const { date, nameHe, url } = track.exam;
  // This page is a waitlist with official exam information, not a course.
  // Do not run a countdown against an unset or ambiguous exam date.
  if (page.examInfoOnly) return [
    '<div class="countdown enter" style="--i:4">',
    `  <p class="cd-exam">${esc(nameHe)}</p>`,
    `  <p class="cd-note"><a href="${esc(url)}" target="_blank" rel="noopener">מועדי שלב א׳ ושלב ב׳ בלוח הר״י</a> · <a href="/exams#stage-b">מידע נוסף על מועדי שלב ב׳</a></p>`,
    '</div>',
  ].join('\n');
  // Keep official IMA materials distinct from MeduXa's teaching references.
  // The IMA's index stays current even if an individual document is replaced.
  const partB = page.examGuide && track.partB?.date
    ? [
      `  <p class="cd-exam" data-part-b="${esc(track.partB.date)}">מועד שפורסם לחלק ב׳ · <time class="ltr-iso" datetime="${esc(track.partB.date)}">${esc(dateText(track.partB.date))}</time></p>`,
    ] : [];
  // The paid plans of these tracks are for the sitting after the published one: say so next to the dates.
  const soldFor = SOLD_ESTIMATE[track.id];
  const guide = !page.examGuide ? [] : [
    ...(soldFor ? [`  <p class="cd-exam">המסלולים בתשלום הם למועד הבא · תאריך משוער: <time class="ltr-iso" datetime="${esc(soldFor)}">${esc(dateText(soldFor))}</time></p>`] : []),
    '  <p class="cd-note"><a href="https://www.ima.org.il/Internship/StaticPage.aspx?Page=14446">ספרות לבחינה באתר הר״י</a> · <a href="https://www.ima.org.il/internship/Exams.aspx">בחינות עבר בהר״י</a></p>',
    `  <p class="cd-note"><a href="${esc(page.sourcesHref)}">מקורות ההסברים במדוקסה</a> · ${page.questions.length ? '<a href="#q-title">שאלות לדוגמה ללא הרשמה</a>' : `<a href="#start">תרגול באפליקציה</a>`}</p>`,
  ];
  // No published date yet: name the exam, say the date is not out, and leave
  // out data-exam-date so the page script draws no countdown. "pending" lets
  // phones drop it: it holds no date, and it pushed the sample question down.
  if (!date) return [
    '<div class="countdown pending enter" style="--i:4">',
    `  <p class="cd-exam">${esc(nameHe)} · מועד הבחינה טרם פורסם</p>`,
    ...partB,
    `  <p class="cd-note"><a href="${esc(url)}" target="_blank" rel="noopener">לוח הבחינות של הר״י</a></p>`,
    ...guide,
    '</div>',
  ].join('\n');
  return [
    `<div class="countdown enter" style="--i:4" data-exam-date="${esc(date)}">`,
    // Empty and hidden until the script fills it: no-JS readers never see a
    // "days to the exam" line without its number.
    '  <p class="cd-days" hidden><b data-days></b> <span data-cd-unit></span></p>',
    `  <p class="cd-exam">${esc(nameHe)} · <span class="ltr-iso">${esc(dateText(date))}</span></p>`,
    ...partB,
    // Then /exams, every track's date on one page.
    `  <p class="cd-note"><a href="${esc(url)}" target="_blank" rel="noopener">לפי לוח הבחינות של הר״י · המועד עשוי להשתנות</a> · <a href="/exams">כל מועדי הבחינות</a></p>`,
    ...guide,
    '</div>',
  ].join('\n');
}

// Books first, then the rest. No per-item category label: some entries kept
// as "guideline" in tracks.json are really review articles. A soon page with
// no sample questions yet speaks in the future tense; a live page's
// explanations already exist, sample questions or not.
function sources(track, built, moreHref) {
  const ordered = [...track.sources.filter((s) => s.kind === 'book'), ...track.sources.filter((s) => s.kind !== 'book')];
  const items = ordered.map((s) => {
    const icon = s.kind === 'book' ? 'ph-book-open' : 'ph-file-text';
    // A Latin title is one isolated left-to-right run; a Hebrew one reads as is.
    const title = isHebrew(s.title) ? rich(s.title) : `<span class="ltr-iso">${esc(s.title)}</span>`;
    return `      <li><i class="ph ${icon}" aria-hidden="true"></i>${title}</li>`;
  });
  return [
    '<section class="sources" aria-labelledby="t-sources">',
    '  <div class="wrap">',
    '    <div class="sec-head" data-reveal>',
    built ? '      <h2 id="t-sources">על מה מבוססים ההסברים</h2>' : '      <h2 id="t-sources">על מה יתבססו ההסברים</h2>',
    built ? '      <p>המקורות המרכזיים שמהם לקוחים ההסברים והציטוטים בשאלות.</p>' : '      <p>המקורות המרכזיים שמהם יילקחו ההסברים והציטוטים בשאלות.</p>',
    '    </div>',
    '    <ul class="src-list" data-reveal style="--i:1">',
    ...items,
    '    </ul>',
    // A page that has its own sources page (e.g. /cardiology/sources) links to it.
    ...(moreHref ? [`    <p class="src-more" data-reveal style="--i:2"><a href="${esc(moreHref)}">פירוט המקורות ומועדי הבחינה<i class="ph ph-arrow-left" aria-hidden="true"></i></a></p>`] : []),
    '  </div>',
    '</section>',
  ].join('\n');
}

// The button is a flex row, so the option text gets one wrapper: bare, each
// Latin run (span.ltr-iso) would become its own flex column.
function option(o, k) {
  const data = o.right ? ' data-right' : o.tutor ? ` data-tutor="${attr(o.tutor)}"` : ` data-why="${attr(rich(o.why))}"`;
  const icon = o.right ? 'ph-check-circle' : 'ph-x-circle';
  return `<button type="button" class="q-opt" data-k="${o.key}"${data}><span class="q-key">${KEYS[k]}</span><span class="q-opt-text">${rich(o.text)}</span><i class="ph ${icon}" aria-hidden="true"></i></button>`;
}

function explanation(q) {
  const src = q.quote
    ? `<figure class="q-src"><blockquote>״${rich(q.quote)}״</blockquote><figcaption>${rich(q.citation)}</figcaption></figure>`
    : '';
  return q.explanationHtml + src;
}

// One question: today's card, as it was. Two or more: one at a time, with
// "שאלה X מתוך N" and previous/next; every part of question i has data-q="i".
// Questions edited from past-exam topics end with a line that says so.
function questions(qs, examBased) {
  const many = qs.length > 1;
  const nth = (i) => (many ? ` data-q="${i + 1}"${i ? ' hidden' : ''}` : '');
  const head = [
    '<div class="q-head">',
    // A label for the widget (it names the section via aria-labelledby), not a
    // heading: the page's headings stay h1, then the section h2s.
    `  <p class="q-title" id="q-title">${many ? 'שאלות לדוגמה, נסו לענות' : 'שאלה לדוגמה, נסו לענות'}</p>`,
    ...qs.map((q, i) => `  <span class="q-topic"${nth(i)}>${rich(q.topic)}</span>`),
    '</div>',
  ];
  const body = qs.flatMap((q, i) => {
    const id = many ? `-${i + 1}` : '';
    const lines = [
      `<p class="q-stem" id="q-stem${id}">${rich(q.stem)}</p>`,
      `<div class="q-opts" role="group" aria-labelledby="q-stem${id}">`,
      ...q.options.map((o, k) => '  ' + option(o, k)),
      '</div>',
      `<div class="q-out" id="q-out${id}" aria-live="polite"></div>`,
      `<template class="q-explain-src">${explanation(q)}</template>`,
    ];
    return many ? [`<div class="q-item"${nth(i)}>`, ...lines.map((l) => '  ' + l), '</div>'] : lines;
  });
  const nav = many ? [
    '<div class="q-nav">',
    '  <button type="button" class="q-step q-prev" disabled><i class="ph ph-arrow-right" aria-hidden="true"></i>הקודמת</button>',
    `  <span class="q-count" aria-live="polite">שאלה 1 מתוך ${qs.length}</span>`,
    '  <button type="button" class="q-step q-next">הבאה<i class="ph ph-arrow-left" aria-hidden="true"></i></button>',
    '</div>',
  ] : [];
  const note = !examBased ? [] : many
    ? ['<p class="q-note">השאלות מבוססות על נושאים ממבחני עבר ונערכו על ידי הצוות שלנו.</p>']
    : ['<p class="q-note">השאלה מבוססת על נושא ממבחני עבר ונערכה על ידי הצוות שלנו.</p>'];
  return [
    '<section class="q enter" style="--i:2" aria-labelledby="q-title">',
    ...[...head, ...body, ...nav, ...note].map((l) => '  ' + l),
    '</section>',
  ].join('\n');
}

const states = (list) => list.map((s) =>
  `<div class="state ${s.kind}"><i class="ph ph-${s.icon}" aria-hidden="true"></i><div><h3>${rich(s.title)}</h3><p>${rich(s.text)}</p></div></div>`).join('\n');

const perks = (list) => list.map((p) => {
  const { icon, html } = typeof p === 'string' ? { icon: 'check-circle', html: p } : p;
  return `<li><i class="ph ph-${icon}" aria-hidden="true"></i><span>${html}</span></li>`;
}).join('\n');

// Keep or drop each <!-- if:flag --> block. A marker alone on its line takes
// the line with it.
function keepBlocks(tpl, flags) {
  const re = /^[ \t]*<!-- if:(\w+) -->\n([\s\S]*?)^[ \t]*<!-- \/if:\1 -->\n|<!-- if:(\w+) -->([\s\S]*?)<!-- \/if:\3 -->/gm;
  for (let prev = null; prev !== tpl;) {
    prev = tpl;
    tpl = tpl.replace(re, (m, lineName, lineBody, name, body) => {
      const flag = lineName || name;
      if (!(flag in flags)) throw new Error(`template: unknown flag if:${flag}`);
      return flags[flag] ? (lineName ? lineBody : body) : '';
    });
  }
  const left = /<!-- \/?if:[^>]*-->/.exec(tpl);
  if (left) throw new Error(`template: unbalanced ${left[0]}`);
  return tpl;
}

// One pass, so a value that happens to contain {{…}} is never filled again.
function fill(tpl, view) {
  const get = (k) => {
    const v = lookup(view, k);
    if (v === undefined || v === null) throw new Error(`template: no value for ${k}`);
    return String(v);
  };
  return tpl.replace(/^([ \t]*)\{\{\{([\w.]+)\}\}\}[ \t]*\n|\{\{\{([\w.]+)\}\}\}|\{\{([\w.]+)\}\}/gm,
    (m, indent, lineKey, rawKey, textKey) => {
      if (lineKey) {
        const v = get(lineKey);
        return v ? v.split('\n').map((l) => (l ? indent + l : l)).join('\n') + '\n' : '';
      }
      return rawKey ? get(rawKey) : esc(get(textKey));
    });
}

// Plain text for JSON-LD: drops the {{…}} Latin-run marker used in copy fields.
const plain = (s) => String(s).replace(/\{\{|\}\}/g, '');

// The same dates, prices and answers feed the visible facts and the FAQ schema.
function focusFacts(page, track) {
  if (page.mode !== 'live' || track.status !== 'live' || !FOCUS_TRACKS.includes(track.id)) return null;
  const spec = PRICES.specialties.find((t) => t.id === track.id);
  const level = PRICES.levels[spec?.level];
  if (!level || !page.sourcesHref) throw new Error(`${track.id}: focus tracks need prices and a sources page`);
  const { percent, lastDate } = PRICES.launch;
  const basic = launchPrice(level.basic[0], percent);
  const premium = launchPrice(level.premium[0], percent);
  const price = `ברכישה עד ${dateText(lastDate)}, יותר מ־90 יום לפני הבחינה, מחיר ההשקה הוא ${basic} ש״ח למסלול מומחים ו־${premium} ש״ח למסלול מצטיינים.`;
  const date = track.exam.date ? dateText(track.exam.date) : '';
  const when = date ? `בחינת שלב א׳ ב${track.he.name} מתקיימת ב-${date}, לפי לוח הבחינות של הר״י.` : 'מועד הבחינה טרם פורסם.';
  const year = track.exam.date?.slice(0, 4);
  const sources = track.sources.map((x) => plain(x.title)).join(', ');
  return { date, when, year, price, sources };
}

export function seoFaq(page, track, facts = focusFacts(page, track)) {
  if (!facts) return [];
  const name = track.he.name;
  const { when, year, price, sources } = facts;
  const inYear = year ? ` ב-${year}` : '';
  return [
    { q: `מתי בחינת שלב א׳ ב${name}${inYear}?`, a: `${when} מועדי ההרשמה והזכאות מתפרסמים באתר הר״י, וכדאי לבדוק אותם שם לפני ההרשמה.` },
    { q: `איך מתכוננים לשלב א׳ ב${name}?`, a: `במדוקסה מתכוננים עם שאלות בסגנון הבחינה, הסבר עם ציטוט מהמקור לכל תשובה, מורה AI סוקרטי וחזרה מרווחת. אפשר להתחיל חינם במסלול מתחילים: 30 שאלות בחודש, עד 5 ביום, בלי כרטיס אשראי.` },
    { q: `כמה עולה הכנה לשלב א׳ ב${name}?`, a: `אפשר להתחיל חינם. ${price} התשלום חד־פעמי והגישה פתוחה עד ${PRICES.accessDaysAfterExam} ימים אחרי הבחינה. המחיר לפי הזמן שנותר לבחינה מופיע בעמוד המחירים.` },
    { q: `מה המקורות להסברים בהכנה לשלב א׳ ב${name}?`, a: `ההסברים במדוקסה מצוטטים מהספרות המקצועית, ובה: ${sources}. רשימת המקורות המלאה מופיעה בעמוד המקורות של החבילה.` },
    { q: `האם יש שאלות לדוגמה לשלב א׳ ב${name}?`, a: page.questions.length ? `כן, בעמוד זה יש שאלת דוגמה בסגנון הבחינה עם הסבר וציטוט מהמקור, בלי הרשמה.` : `אפשר להתחיל לתרגל חינם באפליקציה, עם שאלות בסגנון הבחינה והסבר לכל תשובה.` },
    { q: `איפה רואים את כל מועדי בחינות שלב א׳${inYear}?`, a: `בעמוד מועדי הבחינות של מדוקסה מרוכזים מועדי שלב א׳ לפי מקצוע, עם קישור ללוח הבחינות הרשמי של הר״י.` },
  ];
}

function seoFacts(page, track, facts, faq) {
  if (!facts) return '';
  const { date, when, year, price, sources } = facts;
  const yearLabel = year ? ` ${year}` : '';
  const answers = faq.map((f) => `    <div><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join('\n');
  return `<section class="sec" aria-labelledby="t-facts-${esc(page.prefix)}">
  <div class="wrap">
    <div class="sec-head" data-reveal>
      <h2 id="t-facts-${esc(page.prefix)}">${esc(page.heroStage)}${yearLabel} — בקצרה</h2>
      <p>${esc(when)} ההכנה במדוקסה פתוחה עכשיו ואפשר להתחיל חינם.</p>
    </div>
    <ul>
      <li><strong>מועד הבחינה:</strong> ${date || 'טרם פורסם'}. <a href="${esc(track.exam.url)}">מועדי הרשמה וזכאות באתר הר״י</a></li>
      <li><strong>מחיר:</strong> ${esc(price)} <a href="/prices#${esc(track.id)}">לכל המחירים</a></li>
      <li><strong>מקורות:</strong> ${esc(sources)}. <a href="${esc(page.sourcesHref)}">לרשימת המקורות</a></li>
      <li><strong>קישורים:</strong> <a href="/exams">מועדי בחינות שלב א׳${yearLabel}</a> · <a href="/academy/study-plan">תוכנית לימודים לבחינת התמחות</a> · <a href="/prices">מחירי הכנה לשלב א׳</a></li>
    </ul>
    <h2>שאלות נפוצות על שלב א׳ ב${esc(track.he.name)}</h2>
${answers}
  </div>
</section>
`;
}

// schema.org blocks for a specialty page: a WebPage (what the page is), a
// BreadcrumbList (Home › specialty) so search results can show the path, and a
// Course (provider, online instance, and free offer on live tracks). Built
// only from fields the page publishes, including FAQPage where present.
// Escape `<` so a value can never close the script element.
export function jsonLd(page, track, faq = seoFaq(page, track)) {
  const url = SITE + track.href;
  const course = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: plain(page.heroStage),
    description: plain(page.description),
    url,
    inLanguage: 'he',
    provider: { '@type': 'Organization', name: 'MeduXa', url: SITE + '/' },
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', inLanguage: 'he' },
    ...(page.mode === 'live'
      ? { offers: { '@type': 'Offer', category: 'Partially Free', price: '0', priceCurrency: 'ILS', url } }
      : {}),
  };
  const blocks = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': url + '#webpage',
      url,
      name: plain(page.title),
      description: plain(page.description),
      inLanguage: 'he',
      isPartOf: { '@type': 'WebSite', name: 'MeduXa.ai', url: SITE + '/' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MeduXa.ai', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: plain(track.he.name), item: url },
      ],
    },
    ...(page.examInfoOnly ? [] : [course]),
  ];
  if (faq.length) {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    });
  }
  return blocks
    .map((b) => `<script type="application/ld+json">\n${JSON.stringify(b).replace(/</g, '\\u003c')}\n</script>`)
    .join('\n');
}

function otherLive(track, prefix, allTracks) {
  const peers = allTracks.filter((t) => t.status === 'live' && t.id !== track.id);
  const cta = `data-${esc(prefix)}-cta="other_track"`;
  return [
    '<span class="other-tracks-label">מסלולים פתוחים להכנה:</span>',
    ...peers.map((t) => `<a href="${esc(t.href)}" ${cta}>${esc(t.he.name)}</a>`),
    `<a href="/#tracks" data-${esc(prefix)}-cta="all_tracks">כל המסלולים</a>`,
    `<a href="/specialties" data-${esc(prefix)}-cta="all_specialties">כל מקצועות ההתמחות</a>`,
  ].join('\n');
}

// For planned catalog pages, link to the actual IMA notices rather than
// presenting unverified titles as MeduXa sources or a current reading list.
const IMA_READING = {
  'general-surgery': 'https://ima-contentfiles.s3.amazonaws.com/P0079-2025.pdf',
  'endocrinology': 'https://ima-contentfiles.s3.amazonaws.com/P0036-2025new.pdf',
  'clinical-pharmacology': 'https://ima-contentfiles.s3.amazonaws.com/ExaminationofClinicalPharmacology.pdf',
  'rheumatology': 'https://ima-contentfiles.s3.amazonaws.com/examinationofPartAinrheumatology.pdf',
  'hematology': 'https://ima-contentfiles.s3.amazonaws.com/examinationofPartAinhematology.pdf',
  'pediatric-cardiology': 'https://ima-contentfiles.s3.amazonaws.com/examAlCarioKids.pdf',
  'vascular-surgery': 'https://ima-contentfiles.s3.amazonaws.com/P0068-2025.pdf',
  'neurology': 'https://ima-contentfiles.s3.amazonaws.com/P0050-2025.pdf',
  'neurosurgery': 'https://ima-contentfiles.s3.amazonaws.com/P0074-2023.pdf',
  'pathology': 'https://ima-contentfiles.s3.amazonaws.com/SyllabusPathology2021.pdf',
  'radiology': 'https://ima-contentfiles.s3.amazonaws.com/P008-2025.pdf',
  'emergency-medicine': 'https://ima-contentfiles.s3.amazonaws.com/P002-2026.pdf',
  'plastic-surgery': 'https://ima-contentfiles.s3.amazonaws.com/P0078-2024.pdf',
  'allergy-immunology': 'https://ima-contentfiles.s3.amazonaws.com/P0025-2022.pdf',
  'genetics': 'https://ima-contentfiles.s3.amazonaws.com/P0053-2025.pdf',
  'dermatology': 'https://www.ima.org.il/userfiles/image/SyllabusPhaseAUpdatedskinandvenerealdiseases.pdf',
  'gastroenterology': 'https://www.ima.org.il/File.aspx?usf=cc170c59-cf12-4e21-9081-64eb8d953944',
  'pediatric-hematology-oncology': 'https://www.ima.org.il/File.aspx?usf=c3303dbf-8a1d-49b1-bb13-3fe833abd676',
  'intensive-care': 'https://www.ima.org.il/File.aspx?usf=59c1bbc8-e56d-494b-b856-488abd2c125b',
  'pulmonology': 'https://www.ima.org.il/File.aspx?usf=5945ec10-3500-4447-bcf6-a72b00daa991',
  'neonatology': 'https://www.ima.org.il/File.aspx?usf=0a652940-8ec0-476c-82eb-75692fdd07e5',
  'palliative-medicine': 'https://www.ima.org.il/File.aspx?usf=36952fa9-a893-4838-8f97-b6eec9bd8d6a',
  'ophthalmology': 'https://www.ima.org.il/File.aspx?usf=74df6a7a-7b74-4521-9997-f82e7ca20dee',
  'ent': 'https://www.ima.org.il/File.aspx?usf=e52ec911-80f6-4052-9131-6b6a9243ea69',
  'public-health': 'https://www.ima.org.il/File.aspx?usf=74d2865a-a0b4-46c9-8076-01373e52aa5b',
  'urology': 'https://www.ima.org.il/File.aspx?usf=976696a0-9a26-415f-ab4b-0a0a78608e08',
  'child-psychiatry': 'https://www.ima.org.il/File.aspx?usf=0e1875cc-1b41-4899-9ab2-a717a09c8ec1',
  'pediatric-surgery': 'https://www.ima.org.il/File.aspx?usf=77576e3b-b72a-4268-a66d-98ed84ab35fa',
  'cardiothoracic-surgery': 'https://www.ima.org.il/File.aspx?usf=d30cd694-ec9d-43b7-b936-9ead4bc99a11',
  'internal-medicine': 'https://www.ima.org.il/File.aspx?usf=30cb0d3b-cff7-44a2-b711-d926fb054c32',
};
// These highlights come from the linked IMA documents and are not complete
// reading lists or claims about the sources used by MeduXa.
const IMA_BOOK_HIGHLIGHTS = {
  'general-surgery': { scope: 'שלב א׳, מסמך P0079-2025', items: ['Sabiston Textbook of Surgery, 22nd edition — פרקים נבחרים'] },
  'endocrinology': { scope: 'בחינת ינואר 2026', items: ['Williams Textbook of Endocrinology, 15th edition', 'הנחיות ומאמרים נבחרים — לפי המסמך המלא'] },
  'clinical-pharmacology': { scope: 'מסמך P0016-2022', items: ["Rowland and Tozer's Clinical Pharmacokinetics and Pharmacodynamics", "Atkinson's Principles of Clinical Pharmacology", "Goldfrank's Toxicologic Emergencies"] },
  'rheumatology': { scope: 'חלק א׳, מסמך P069-2021', items: ["Hochberg's Rheumatology, 7th edition", 'מאמרים נבחרים — לפי המסמך המלא'] },
  'hematology': { scope: 'חלק א׳, מסמך p051-2021', items: ['Hematology: Basic Principles and Practice (Hoffman)', 'Williams Hematology', "Wintrobe's Clinical Hematology", 'כתבי עת נבחרים — לפי המסמך המלא'] },
  'pediatric-cardiology': { scope: 'חלק א׳, מסמך P067-2021', items: ["Moss & Adams' Heart Disease in Infants, Children, and Adolescents, 10th edition", "Anderson's Pediatric Cardiology, 4th edition", 'Congenital Diseases of the Heart (Rudolph), 3rd edition'] },
  'neurology': { scope: 'שלב א׳, מסמך P0050-2025', items: ["Bradley and Daroff's Neurology in Clinical Practice, 8th edition — גרסה דיגיטלית מורחבת ופרקים נבחרים"] },
  'pathology': { scope: 'שלב א׳, מסמך P103-2020', items: ['Pathologic Basis of Disease, 10th edition — ספרות מומלצת'] },
  'emergency-medicine': { scope: 'שלב א׳ וחלק א׳ על, מסמך P002-2026', items: ["Rosen's Emergency Medicine: Concepts and Clinical Practice, 10th edition", 'מאמרים נבחרים — לפי המסמך המלא'] },
  'allergy-immunology': { scope: 'חלק א׳, מסמך P0025-2022', items: ["Middleton's Allergy: Principles and Practice — מהדורה אחרונה", 'Abbas: Cellular and Molecular Immunology — מהדורה אחרונה', 'נושאים מספרים נוספים ומאמרים נבחרים — לפי המסמך המלא'] },
  'dermatology': { scope: 'שלב א׳, מסמך P111-2020', items: ['Bolognia: Dermatology, 4th edition', 'לבר, מהדורה 11 — פרקים 1–5'] },
  'genetics': { scope: 'חלק א׳ וחלק ב׳, מסמך P0053-2025', items: ['מאמרים והנחיות נבחרים בגנטיקה רפואית — לפי המסמך המלא'] },
  'internal-medicine': { scope: 'שלב א׳, מסמך P063-2026', items: ["Harrison's Principles of Internal Medicine, 22nd edition — למעט פרקים המפורטים במסמך", 'חוק החולה הנוטה למות וחוק זכויות החולה'] },
  'ophthalmology': { scope: 'שלב א׳, מסמך P054-2026', items: ['American Academy of Ophthalmology BCSC, מהדורת 2026–2027 — כרכים 1–13'] },
  'ent': { scope: 'שלב א׳, מסמך P041-2026', items: ['Cummings Otolaryngology Head and Neck Surgery, 8th edition', 'AJCC Cancer Staging, 8th edition', 'הנחיות NCCN לסרטן — הגרסה שפורסמה חצי שנה לפני הבחינה'] },
  'urology': { scope: 'שלב א׳, מסמך P037-2026; מוצג באתר הר״י למועד 2027', items: ['Sabiston Textbook of Surgery, 22nd edition — פרקים נבחרים', 'Campbell, 13th edition — פרקים אי־זוגיים מתוך הטווחים שבמסמך'] },
  'cardiothoracic-surgery': { scope: 'שלב א׳, מסמך P046-2026', items: ['STS Textbook of Cardiothoracic Surgery — ספר מקוון', 'מאמרים שיפורסמו כחלק מהסילבוס'] },
  'pediatric-surgery': { scope: 'שלב א׳ וחלק א׳ על, מסמך P065-2026', items: ['Holcomb and Ashcraft: Pediatric Surgery, 8th edition — למעט פרקים 52–57', 'Sabiston Textbook of Surgery, 21st edition — פרקים 3–6'] },
  'public-health': { scope: 'שלב א׳, מסמך P066-2026', items: ['חקיקה, חוזרים ותדריכים — לפי הפירוט במסמך', 'Gordis: Epidemiology, 6th edition', 'Westreich: Epidemiology by Design', 'מקורות נוספים ומאמרים — לפי המסמך המלא'] },
  'child-psychiatry': { scope: 'שלב א׳, מסמך P024-2026; מוצג באתר הר״י למועד 2027', items: ["Dulcan's Textbook of Child and Adolescent Psychiatry, 3rd edition", 'DSM-5, ICD-11, DC:0–5', 'Synopsis of Psychiatry, 12th edition — פרקים נבחרים', 'חקיקה — לפי הפירוט במסמך'] },
  'gastroenterology': { scope: 'חלק א׳ וחלק ב׳ על, מסמך P0035-2026', items: ["Sleisenger and Fordtran's Gastrointestinal and Liver Disease, 12th edition — בהתאם להערות לגבי פרקים 90 ו־96", 'הנחיות עדכניות ומאמרי מפתח — לפי הפרסום המלא'] },
  'pulmonology': { scope: 'בחינת סיום התמחות, מסמך P0033-2026', items: ["Murray and Nadel's Textbook of Respiratory Medicine, 7th edition — למעט פרקים המפורטים במסמך", 'GOLD 2026 והנחיות ומאמרים נבחרים נוספים — לפי המסמך המלא'] },
  'intensive-care': { scope: 'בחינת סיום התמחות, מסמך P049-2026', items: ["Irwin and Rippe's Intensive Care Medicine, 9th edition — כולל פרקים אלקטרוניים ווידאו; למעט פרקים המפורטים במסמך", 'מאמרים, הנחיות וחוקים — לפי המסמך המלא'] },
  'neonatology': { scope: 'בחינת סיום התמחות, מסמך P038-2026', items: ['Fanaroff — מהדורה 12', 'מאמרי סקירה מ־NeoReviews לתקופה יולי 2025 עד יולי 2026', 'הנחיות האיגוד הנאונטולוגי, NRP ומאמרים נבחרים — לפי המסמך המלא'] },
  'palliative-medicine': { scope: 'בחינת סיום התמחות, מסמך P019-2026', items: ['Oxford Textbook of Palliative Medicine, 6th edition', 'Palliative Care in Pediatric Oncology', 'Textbook of Interdisciplinary Pediatric Palliative Care', 'Palliative Care Formulary (PCF6)', 'חוקים, הנחיות ומאמרים — לפי המסמך המלא'] },
  'pediatric-hematology-oncology': { scope: 'בחינת סיום התמחות, מסמך P045-2026', items: ['Pizzo and Poplack: Principles and Practice of Pediatric Oncology, 8th edition', "Nathan and Oski's Hematology of Infancy and Childhood, 8th edition", 'פרוטוקולים ומאמרים נבחרים — לפי המסמך המלא'] },
};
// Entries that represent guidelines, legislation, journals or articles rather
// than books. Keep the source text intact, and use the same icons as live tracks.
const IMA_DOCUMENT_ITEMS = {
  'endocrinology': [1], 'rheumatology': [1], 'hematology': [3],
  'emergency-medicine': [1], 'allergy-immunology': [2], 'genetics': [0],
  'internal-medicine': [1], 'ent': [2], 'cardiothoracic-surgery': [1],
  'public-health': [0, 3], 'child-psychiatry': [3], 'gastroenterology': [1],
  'pulmonology': [1], 'intensive-care': [1], 'neonatology': [1, 2],
  'palliative-medicine': [4], 'pediatric-hematology-oncology': [2],
};
function officialExamInfo(kind, dual, id) {
  const upper = kind === 'subspecialty';
  const url = upper
    ? 'https://www.ima.org.il/Internship/StaticPage.aspx?Page=14446&spId=74'
    : 'https://www.ima.org.il/Internship/StaticPage.aspx?Page=14444&spId=74';
  const format = upper
    ? 'בחינות במקצועות העל כוללות בדרך כלל חלק בכתב וחלק בעל פה. מבנה הבחינה והדרישות עשויים להשתנות בין מקצועות ומועדים.'
    : 'בחינות התמחות בסיס כוללות בדרך כלל שלב א׳ בכתב ושלב ב׳ בעל פה. מבנה הבחינה והדרישות עשויים להשתנות בין מקצועות ומועדים.';
  const doc = IMA_READING[id];
  const highlights = IMA_BOOK_HIGHLIGHTS[id];
  const books = highlights
    ? `<p>דוגמאות מתוך המסמך המקושר בהר״י (${esc(highlights.scope)}):</p><ul class="src-list src-list--reading">${highlights.items.map((item, index) => `<li><i class="ph ${IMA_DOCUMENT_ITEMS[id]?.includes(index) ? 'ph-file-text' : 'ph-book-open'}" aria-hidden="true"></i><bdi dir="auto">${esc(item)}</bdi></li>`).join('')}</ul>`
    : '<p>לא הצגנו כאן שמות ספרים שלא אומתו. את הרשימה למקצוע אפשר למצוא באתר הר״י בקישור למטה.</p>';
  const readingLink = doc ? `<p class="src-more"><a href="${esc(doc)}">למסמך הספרות שמצאנו בהר״י ↗</a></p>` : '';
  const upperLink = dual ? '<p class="src-more"><a href="https://www.ima.org.il/Internship/StaticPage.aspx?Page=14446&amp;spId=74">לספרות והודעות להתמחות על באתר הר״י ↗</a></p>' : '';
  return `<section class="sources" aria-labelledby="t-sources"><div class="wrap"><div class="sec-head" data-reveal><h2 id="t-sources">מה חשוב לדעת על הבחינה?</h2><p>${format}${dual ? ' במקצוע זה קיימים גם מסלולי התמחות בסיס ועל; יש לבחור את המסלול המתאים.' : ''}</p><h3>ספרות לבחינה*</h3>${books}<p>* רשימת הספרות, המהדורות, הפרקים והמאמרים עשויים להשתנות בין מועדי הבחינה. זו אינה רשימה מלאה; יש לבדוק את הפרסום העדכני של הר״י למקצוע, למסלול ולמועד שלכם.</p>${readingLink}<p class="src-more"><a href="${esc(url)}">לרשימת הספרות וההודעות באתר הר״י ↗</a></p>${upperLink}<p class="src-more"><a href="https://www.ima.org.il/Internship/Events.aspx">ללוח מועדי הבחינות של הר״י ↗</a></p><p class="src-more"><a href="/">לעמוד הבית של MeduXa ←</a></p><p>המסלול במדוקסה בתכנון; מקורות התוכן שלו טרם פורסמו.</p><h3>איך להתחיל להתכונן?</h3><ol><li>בדקו זכאות, תאריך ורשימת ספרות למועד שלכם באתר הר״י.</li><li>חלקו את הנושאים לפי הזמן הפנוי והקדישו זמן קבוע לחזרה.</li><li>תרגלו שאלות או דיון במקרים בהתאם למבנה הבחינה, וחזרו למקור בכל נושא לא ברור.</li></ol></div></div></section>`;
}

export function renderPage(template, page, track, allTracks = DEFAULT_TRACKS) {
  validatePage(page, track);
  const signup = page.signup || {};
  const examYear = track.exam.date?.slice(0, 4);
  const latestYear = allTracks.map((t) => t.exam.date?.slice(0, 4) || '').sort().at(-1);
  // Keep older sittings in the published guide; do not imply a future sitting.
  const label = examYear && examYear === latestYear ? `${page.heroStage} ${examYear}` : page.heroStage;
  const facts = focusFacts(page, track);
  const faq = seoFaq(page, track, facts);
  let title = page.title;
  if (facts) {
    const subject = examYear ? `${page.heroStage} ${examYear}` : page.heroStage;
    title = `${subject}: שאלות, מועד ומחיר | מדוקסה`;
  } else if (label !== page.heroStage) {
    title = `${label}${page.mode === 'soon' ? ', בקרוב' : ': שאלות ומועדים'} | מדוקסה`;
  }
  const examDateClause = track.exam.date ? ` לבחינת ${dateText(track.exam.date)}` : '';
  const description = page.description.replaceAll('{{examDateClause}}', examDateClause);
  const ogDescription = page.ogDescription.replaceAll('{{examDateClause}}', examDateClause);
  const view = {
    ...page,
    description,
    ogDescription,
    title,
    name: track.he.name,
    url: SITE + track.href,
    jsonld: jsonLd({ ...page, title, description, heroStage: label }, track, faq),
    leadHtml: rich(page.mode === 'soon'
      ? `החבילה עדיין לא פתוחה לתרגול. ${page.lead}`
      : page.lead),
    // The h1: a hyphenated compound (מקצוע-על) never breaks at its hyphen.
    heroStageHtml: esc(label).replace(/\S+-\S+/g, (w) => `<span class="nw">${w}</span>`),
    countdown: countdown(track, page),
    nextDateText: page.examGuide && track.partB ? 'מועד חלק א׳ הבא יפורסם בלוח הר״י' : 'מועד הבחינה הבא יפורסם בקרוב',
    sources: page.officialExamInfo ? officialExamInfo(page.officialExamInfo, page.dualExamChoice, track.id) : sources(track, page.mode === 'live' || page.questions.length > 0, page.sourcesHref),
    questions: page.questions.length ? questions(page.questions, page.examBased) : '',
    states: states(page.states),
    perks: signup.perks ? perks(signup.perks) : '',
    paidLine: page.paidLine || 'למי שרוצה יותר יש מסלולים בתשלום.',
    successJs: signup.successText ? jsStr(signup.successText) : '',
    seoFacts: seoFacts(page, track, facts, faq),
    otherLive: otherLive(track, page.prefix, allTracks),
    daysUntilFn: String(daysUntil),
    countdownStateFn: String(countdownState),
  };
  const flags = { learningSections: !page.examInfoOnly, soon: page.mode === 'soon', live: page.mode === 'live', questions: page.questions.length > 0, review: page.cmpReview !== undefined, testimonial: page.testimonial !== undefined, examChoice: page.examChoice === true, noExamChoice: page.examChoice !== true, dualExamChoice: page.dualExamChoice === true, notDualExamChoice: page.dualExamChoice !== true, singleExamChoice: page.examChoice === true && page.dualExamChoice !== true };
  return fill(keepBlocks(template, flags), view);
}

function main() {
  const data = JSON.parse(readFileSync(join(root, 'tracks.json'), 'utf8'));
  validateTracks(data);
  const template = readFileSync(join(root, 'specialty.template.html'), 'utf8');
  const check = process.argv.includes('--check');
  let drift = 0;
  for (const f of readdirSync(join(root, 'specialties')).filter((n) => n.endsWith('.json')).sort()) {
    const page = JSON.parse(readFileSync(join(root, 'specialties', f), 'utf8'));
    const track = data.tracks.find((t) => t.id === page.trackId);
    if (!track || f !== `${track.id}.json`) throw new Error(`specialties/${f}: trackId must name a track in tracks.json and match the file name`);
    if (page.sourcesHref && !existsSync(join(root, page.sourcesHref.slice(1) + '.html'))) throw new Error(`specialties/${f}: sourcesHref ${page.sourcesHref} has no ${page.sourcesHref.slice(1)}.html`);
    const file = track.href.slice(1) + '.html';
    const path = join(root, file);
    const after = renderPage(template, page, track);
    const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (before === after) { console.log(`ok       ${file}`); continue; }
    if (check) { drift++; console.log(`DRIFT    ${file} (run: node scripts/render-specialties.mjs)`); continue; }
    writeFileSync(path, after);
    console.log(`written  ${file}`);
  }
  process.exit(drift ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
