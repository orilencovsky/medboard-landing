#!/usr/bin/env node
// Renders /prices (prices.html) from prices.json (amounts, time bands, plan
// contents) and tracks.json (names and exam dates). The page shell is
// prices.template.html; prices.html is committed (no build step at deploy).
//
//   node scripts/render-prices.mjs           rewrite prices.html
//   node scripts/render-prices.mjs --check   exit 1 if prices.html differs
//
// The output never depends on today's date. The served page shows the launch
// price next to the regular one, with the date the launch price ends; the page
// script switches to the regular prices alone once that date has passed in
// Israel, and marks the row that applies today.
//
// Template syntax, as in render-exams.mjs: {{name}} escaped text; {{{name}}}
// HTML as it is.
//
// Plain Node, no dependencies.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, validate as validateTracks } from './render-tracks.mjs';
import { daysUntil } from './countdown.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://meduxa.ai';
const URL_ = SITE + '/prices';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const PAID = ['basic', 'premium'];
// 31.1.2027: day and month without leading zeros.
const dateText = (iso) => iso.split('-').reverse().map(Number).join('.');
const rich = (s) => esc(s).replace(/\{\{(.+?)\}\}/g, '<span class="ltr-iso">$1</span>');
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
// The space before the shekel sign never breaks.
const ils = (n) => `${n}\u00a0₪`;

// The time band for `days` left to the exam, as the app sells it: more than 90,
// 30 to 90 inclusive, fewer than 30; null on exam day and after (no sale).
// ES5 and self-contained: inlined into the page with String(fn).
export function bandFor(days) {
  if (days <= 0) return null;
  if (days > 90) return 'full';
  if (days >= 30) return 'mid';
  return 'late';
}

// The app takes the discount in whole shekels, rounded down.
export const launchPrice = (list, percent) => list - Math.floor((list * percent) / 100);

// "לחודש בממוצע", as the app's cards show it (src/payments/examMonthly.js there): the one payment over the days of access
// (until `accessDays` days after the exam), an average month of 365/12 days, rounded UP to 5 shekels so it is never below
// the true average. Under 60 days of access: null, the card shows the one payment only. ES5, inlined with String(fn).
export function monthlyPrice(total, daysToExam, accessDays) {
  var days = daysToExam + accessDays;
  if (!(days >= 60)) return null;
  return Math.ceil((total * 365) / 12 / days / 5) * 5;
}

// Can anyone buy in this band while the launch price holds? "full" is open from today; the others open 90 and 29 days
// before the exam. A band that opens after the launch price ends is shown at the regular price only.
const BAND_OPENS = { full: Infinity, mid: 90, late: 29 };
export const launchReaches = (band, examDate, lastDate) =>
  (Date.parse(examDate) - Date.parse(lastDate)) / 864e5 <= BAND_OPENS[band];

export function validate(data, tracks) {
  const fail = (msg) => { throw new Error('prices.json: ' + msg); };
  if (!ISO.test(data.launch?.lastDate || '')) fail('launch.lastDate must be YYYY-MM-DD');
  if (!(data.launch.percent > 0 && data.launch.percent < 100)) fail('launch.percent must be between 0 and 100');
  if (data.bands.map((b) => b.id).join() !== 'full,mid,late') fail('bands must be full, mid, late');
  if (data.plans.map((p) => p.id).join() !== 'free,basic,premium') fail('plans must be free, basic, premium');
  if (data.plans.filter((p) => p.recommended).map((p) => p.id).join() !== 'basic') fail('basic is the one recommended plan');
  for (const [k, level] of Object.entries(data.levels)) {
    for (const tier of PAID) {
      const v = level[tier];
      if (!Array.isArray(v) || v.length !== 3 || !v.every((n) => Number.isInteger(n) && n > 0)) fail(`level ${k}.${tier} needs three whole prices`);
      if (!(v[0] > v[1] && v[1] > v[2])) fail(`level ${k}.${tier}: a later band must cost less`);
    }
    if (!level.basic.every((n, i) => n < level.premium[i])) fail(`level ${k}: premium must cost more than basic`);
  }
  const seen = new Set();
  for (const s of data.specialties) {
    const track = tracks.find((t) => t.id === s.id);
    if (!track) fail(`${s.id} is not in tracks.json`);
    if (track.status !== 'live') fail(`${s.id} is not open: only live tracks have prices`);
    if (!data.levels[s.level]) fail(`${s.id}: unknown level ${s.level}`);
    if (seen.has(s.id)) fail(`${s.id} appears twice`);
    seen.add(s.id);
    if (s.estimate && !(ISO.test(s.estimate.after) && ISO.test(s.estimate.date) && s.estimate.text)) fail(`${s.id}: estimate needs after, date and text`);
  }
  for (const t of tracks) if (t.status === 'live' && !seen.has(t.id)) fail(`${t.id} is live and has no prices`);
}

// The sitting the prices are for: the later part when one sitting has two
// dates (purchase terms 3.7), or the estimate while the published one is over.
export function sitting(spec, track) {
  const date = track.partB?.date || track.exam.date;
  if (spec.estimate && !(date > spec.estimate.after)) return { date: spec.estimate.date, text: spec.estimate.text };
  if (!date) throw new Error(`${spec.id}: no exam date and no estimate`);
  const text = track.partB?.date
    ? `המחירים כאן הם למועד ${dateText(track.exam.date)} ו-${dateText(date)}, לפי לוח הר״י.`
    : `המחירים כאן הם לבחינה ב-${dateText(date)}, לפי לוח הר״י.`;
  return { date, text };
}

const appLink = (pl, bundle) => esc(`https://app.meduxa.ai/?signup=1&src=landing&pl=${pl}${bundle ? `&bundle=${bundle}` : ''}`);

function panel(spec, track, data, index) {
  const s = sitting(spec, track);
  const level = data.levels[spec.level];
  const names = Object.fromEntries(data.plans.map((p) => [p.id, p]));
  // An estimated date is sold only when marked onSale; otherwise regular prices only (the launch price may be over by
  // then), and no "today's price" row.
  const onSale = !(spec.estimate && s.date === spec.estimate.date) || spec.estimate.onSale === true;
  const cell = (tier, i) => {
    const list = level[tier][i];
    if (!onSale || !launchReaches(data.bands[i].id, s.date, data.launch.lastDate)) return `<td${names[tier].recommended ? ' class="rec"' : ''}><b>${ils(list)}</b></td>`;
    return `<td${names[tier].recommended ? ' class="rec"' : ''}>` +
      `<b class="on-launch">${ils(launchPrice(list, data.launch.percent))}</b> <span class="was on-launch">רגיל: ${ils(list)}</span> ` +
      `<b class="after-launch" hidden>${ils(list)}</b></td>`;
  };
  const head = (tier) => `<th scope="col"${names[tier].recommended ? ' class="rec"' : ''}>${esc(names[tier].name)}${names[tier].recommended ? ' <span class="rec-pill">מומלץ</span>' : ''}</th>`;
  // Cards first. Served: the one payment for buying early, at the launch price. The page script puts in the price of
  // today's band and the monthly average, and takes the launch lines away once the launch is over.
  const card = (plan) => {
    const rec = plan.recommended ? ' plan--rec' : '';
    const list = level[plan.id]?.[0];
    const launch = onSale && list !== undefined && launchReaches('full', s.date, data.launch.lastDate);
    const price = plan.id === 'free'
      ? ['  <div class="price">', `    <p class="price-big"><b>${ils(0)}</b></p>`, '    <p class="price-sub">בלי כרטיס אשראי</p>', '  </div>']
      : [
        `  <div class="price"${onSale ? ` data-list="${level[plan.id].join()}"` : ''}>`,
        ...(launch ? [`    <p class="price-tag on-launch">מחיר השקה: ${data.launch.percent}% פחות</p>`] : []),
        '    <p class="price-big" data-monthly hidden><b></b> לחודש בממוצע</p>',
        `    <p class="price-total"><b data-total>${ils(launch ? launchPrice(list, data.launch.percent) : list)}</b> בתשלום אחד</p>`,
        ...(launch ? [`    <p class="price-sub on-launch">המחיר הרגיל אחרי ההשקה: <span data-regular>${ils(list)}</span></p>`] : []),
        `    <p class="price-sub">הגישה פתוחה עד ${dateText(addDays(s.date, data.accessDaysAfterExam))}</p>`,
        '  </div>',
      ];
    return [
      `<li class="plan plan--${plan.id}${rec}">`,
      `  <h4>${esc(plan.name)}${plan.recommended ? ' <span class="rec-pill">מומלץ</span>' : ''}</h4>`,
      ...price,
      `  <p class="plan-tag">${esc(plan.id === 'free' ? 'כולל' : plan.tagline)}</p>`,
      '  <ul>',
      ...plan.features.map((f) => `    <li><i class="ph ph-check" aria-hidden="true"></i><span>${rich(f)}</span></li>`),
      '  </ul>',
      `  <a class="plan-cta" href="${appLink('hero', track.bundle)}" data-pr-cta="card_${plan.id}" data-track="${esc(spec.id)}">התחילו ללמוד</a>`,
      '</li>',
    ].map((l) => '    ' + l).join('\n');
  };
  return [
    `<section class="price-panel${index === 0 ? ' is-on' : ''}" id="${esc(spec.id)}" data-price-date="${s.date}" aria-labelledby="h-${esc(spec.id)}">`,
    `  <h3 id="h-${esc(spec.id)}">${esc(track.he.name)} <span class="stage">${esc(track.he.stage)}</span></h3>`,
    `  <p class="sitting">${esc(s.text)}</p>`,
    '  <ul class="plans">',
    // The app's order: free, Experts in the middle, Excellent. On a phone the page script moves free to the end.
    ...['free', ...PAID].map((id) => card(names[id])),
    '  </ul>',
    `  <p class="under">${esc(data.footnote)}</p>`,
    '  <h4 class="table-h">המחיר לפי הזמן שנשאר עד הבחינה</h4>',
    '  <table class="price-table">',
    `    <caption class="sr">מחירי המסלולים ב${esc(track.he.inline)} לפי הזמן שנשאר עד הבחינה</caption>`,
    `    <thead><tr><th scope="col">מתי קונים</th>${PAID.map(head).join('')}</tr></thead>`,
    '    <tbody>',
    ...data.bands.map((b, i) => `      <tr data-band="${b.id}"><th scope="row">${esc(b.label)}${onSale ? ' <span class="today" data-today hidden>המחיר היום</span>' : ''}</th>${PAID.map((t) => cell(t, i)).join('')}</tr>`),
    '    </tbody>',
    '  </table>',
    '</section>',
  ].join('\n');
}

function jsonLd(view) {
  return [
    {
      '@context': 'https://schema.org', '@type': 'WebPage', '@id': URL_ + '#webpage', url: URL_,
      name: view.title, description: view.description, inLanguage: 'he',
      isPartOf: { '@type': 'WebSite', name: 'MeduXa.ai', url: SITE + '/' },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MeduXa.ai', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'מחירים', item: URL_ },
      ],
    },
  ].map((b) => `<script type="application/ld+json">\n${JSON.stringify(b).replace(/</g, '\\u003c')}\n</script>`).join('\n');
}

function fill(tpl, view) {
  const get = (k) => {
    if (!(k in view)) throw new Error(`template: no value for ${k}`);
    return String(view[k]);
  };
  return tpl.replace(/^([ \t]*)\{\{\{(\w+)\}\}\}[ \t]*\n|\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/gm, (m, indent, lineKey, rawKey, textKey) => {
    if (lineKey) return get(lineKey).split('\n').map((l) => (l ? indent + l : l)).join('\n') + '\n';
    return rawKey ? get(rawKey) : esc(get(textKey));
  });
}

export function renderPrices(template, data, tracks) {
  validate(data, tracks);
  const rows = data.specialties.map((s) => [s, tracks.find((t) => t.id === s.id)]);
  const view = {
    title: 'מחירים: הכנה לשלב א׳ ולמקצועות־על | MeduXa.ai',
    description: 'מתחילים במסלול חינמי. המחירים של מומחים ומצטיינים לפי מקצוע ולפי הזמן שנשאר עד הבחינה, בתשלום אחד ובלי חידוש אוטומטי.',
    percent: data.launch.percent,
    launchLast: data.launch.lastDate,
    launchLastText: dateText(data.launch.lastDate),
    cutoff: data.upgradeCutoffDays,
    accessDays: data.accessDaysAfterExam,
    chips: rows.map(([s, t], i) => `<li><a href="#${esc(s.id)}" data-pick="${esc(s.id)}"${i === 0 ? ' class="is-on"' : ''}>${esc(t.he.name)}</a></li>`).join('\n'),
    panels: rows.map(([s, t], i) => panel(s, t, data, i)).join('\n'),
    monthlyFn: String(monthlyPrice),
    daysUntilFn: String(daysUntil),
    bandForFn: String(bandFor),
  };
  view.jsonld = jsonLd(view);
  return fill(template, view);
}

function main() {
  const tracks = JSON.parse(readFileSync(join(root, 'tracks.json'), 'utf8'));
  validateTracks(tracks);
  const data = JSON.parse(readFileSync(join(root, 'prices.json'), 'utf8'));
  const after = renderPrices(readFileSync(join(root, 'prices.template.html'), 'utf8'), data, tracks.tracks);
  const path = join(root, 'prices.html');
  const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (before === after) { console.log('ok       prices.html'); return; }
  if (process.argv.includes('--check')) { console.log('DRIFT    prices.html (run: node scripts/render-prices.mjs)'); process.exit(1); }
  writeFileSync(path, after);
  console.log('written  prices.html');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
