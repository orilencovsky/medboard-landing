#!/usr/bin/env node
// Renders /exams (exams.html): each sitting in date order, from the
// `exam` and optional `partB` objects in tracks.json, the same data behind the
// specialty pages' countdowns, so the two can never disagree. The page shell
// is exams.template.html; this fills it and writes exams.html, which is
// committed (the site has no build step at deploy).
//
//   node scripts/render-exams.mjs           rewrite exams.html
//   node scripts/render-exams.mjs --check   exit 1 if exams.html differs
//
// Template syntax: {{name}} escaped text; {{{name}}} HTML as it is (alone on
// its line, every line of the value gets that line's indentation).
//
// Plain Node, no dependencies.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, FOCUS_TRACKS, validate } from './render-tracks.mjs';
import { daysUntil, countdownState } from './countdown.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://meduxa.ai';
const URL_ = SITE + '/exams';
const IMA = 'https://www.ima.org.il/Internship/Events.aspx';
const dateText = (iso) => iso.split('-').reverse().join('.');

// Dated tracks first, earliest exam first; a track without a date keeps its
// tracks.json place at the end. Array.prototype.sort is stable.
export function ordered(tracks) {
  return tracks.flatMap((t) => t.partB ? [t, { ...t, exam: t.partB }] : [t]).sort((a, b) => {
    const x = a.exam.date, y = b.exam.date;
    if (x && y) return x < y ? -1 : x > y ? 1 : 0;
    return x ? -1 : y ? 1 : 0;
  });
}

// "2026-2027" (a hyphen-minus, not an en dash: between two numbers it keeps
// them one left-to-right run in Hebrew text; an en dash flips them), or one
// year when every dated exam falls in the same one.
export function years(tracks) {
  const ys = tracks.filter((t) => t.exam.date).map((t) => Number(t.exam.date.slice(0, 4)));
  if (!ys.length) throw new Error('tracks.json: no track has an exam date');
  const lo = Math.min(...ys), hi = Math.max(...ys);
  return lo === hi ? String(lo) : `${lo}-${hi}`;
}

function sourcesHref(track) {
  const f = join(root, 'specialties', `${track.id}.json`);
  if (!existsSync(f)) return null;
  const href = JSON.parse(readFileSync(f, 'utf8')).sourcesHref;
  if (href && !existsSync(join(root, href.slice(1) + '.html'))) throw new Error(`${track.id}: sourcesHref ${href} has no page`);
  return href || null;
}

export function row(track, ui, srcHref) {
  const { date, nameHe } = track.exam;
  const id = esc(track.id);
  const cta = (placement) => `data-ex-cta="${placement}" data-track="${id}"`;
  // Date first: each separately timed sitting has its own row.
  const when = date
    ? `<span class="ltr-iso">${esc(dateText(date))}</span> · ${esc(nameHe)}`
    : `${esc(nameHe)} · <a href="${esc(track.exam.url)}" target="_blank" rel="noopener" ${cta('row_ima')}>המועד בלוח הר״י</a>`;
  return [
    date ? `<li class="exam-row" data-exam-date="${esc(date)}">` : '<li class="exam-row">',
    '  <div>',
    // The chip sits beside the heading, not in it: the heading's name is the specialty alone.
    `    <div class="exam-head"><h3><a href="${esc(track.href)}" ${cta('row')}>${esc(track.he.name)}</a></h3><span class="exam-chip exam-chip--${esc(track.status)}">${esc(ui[track.status])}</span></div>`,
    `    <p class="exam-when">${when}</p>`,
    ...(srcHref ? [`    <p class="exam-more"><a href="${esc(srcHref)}" ${cta('row_sources')}>המקורות להכנה</a></p>`] : []),
    '  </div>',
    // Empty and hidden until the script fills it: no-JS readers never see a
    // "days to the exam" line without its number.
    ...(date ? ['  <p class="exam-days" hidden><b data-days></b> <span data-cd-unit></span></p>'] : []),
    '</li>',
  ].join('\n');
}

function jsonLd(view, sortedTracks) {
  const dated = sortedTracks.filter((t) => t.exam.date);
  const blocks = [
    {
      '@context': 'https://schema.org', '@type': 'WebPage', '@id': URL_ + '#webpage', url: URL_,
      name: view.title, description: view.description, inLanguage: 'he',
      isPartOf: { '@type': 'WebSite', name: 'MeduXa.ai', url: SITE + '/' },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MeduXa.ai', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'מועדי בחינות', item: URL_ },
      ],
    },
    {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: view.title,
      itemListElement: dated.map((t, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `${t.he.name} · ${t.exam.nameHe} (${dateText(t.exam.date)})`,
        url: SITE + t.href,
      })),
    },
  ];
  return blocks.map((b) => `<script type="application/ld+json">\n${JSON.stringify(b).replace(/</g, '\\u003c')}\n</script>`).join('\n');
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

// The search snippet: the dates themselves, so a searcher sees the answer before clicking.
// Stage A first (most searches are for it), then the sub-specialty part A sittings; part B
// sittings stay on the page only, to keep the snippet short. Sittings on one day share it
// ("14.6.2027 רפואת ילדים, רפואת משפחה"). Built from tracks.json like the rows, never from
// today's date, so the committed page stays exactly what the renderer makes.
const shortDate = (iso) => iso.split('-').reverse().map((p, i) => (i < 2 ? String(Number(p)) : p)).join('.');
export function snippetDates(sorted) {
  const groups = { a: new Map(), sub: new Map() };
  for (const t of sorted) {
    if (!t.exam.date || t.exam === t.partB) continue;
    const g = /שלב א/.test(t.exam.nameHe) ? groups.a : groups.sub;
    if (!g.has(t.exam.date)) g.set(t.exam.date, []);
    g.get(t.exam.date).push(t.he.name);
  }
  const list = (g) => [...g].map(([d, names]) => `${shortDate(d)} ${names.join(', ')}`).join(' · ');
  return [groups.a.size && `שלב א׳: ${list(groups.a)}.`, groups.sub.size && `מקצוע-על: ${list(groups.sub)}.`]
    .filter(Boolean).join(' ');
}

function focusTable(sorted) {
  const focus = sorted.filter((t) => t.status === 'live' && t.exam !== t.partB && FOCUS_TRACKS.includes(t.id));
  if (!focus.length) return '';
  const period = focus.some((t) => t.exam.date) ? ` <span class="ltr-iso">${years(focus)}</span>` : '';
  const rows = focus.map((t) => {
    const date = t.exam.date
      ? `<time class="ltr-iso" datetime="${esc(t.exam.date)}">${dateText(t.exam.date)}</time>`
      : 'טרם פורסם';
    return `      <tr><th scope="row">${esc(t.he.name)}</th><td>${esc(t.he.stage)}</td><td>${date}</td><td><a href="${esc(t.exam.url)}">לוח הר״י</a></td><td><a href="${esc(t.href)}">הכנה לשלב א׳ ב${esc(t.he.inline)}</a></td></tr>`;
  });
  return `<div class="focus-dates" role="region" aria-labelledby="focus-caption" tabindex="0">
  <table>
    <caption id="focus-caption">מועדי בחינות שלב א׳${period} במקצועות המיקוד</caption>
    <thead><tr><th scope="col">מקצוע</th><th scope="col">שלב</th><th scope="col">מועד</th><th scope="col">הרשמה</th><th scope="col">הכנה</th></tr></thead>
    <tbody>
${rows.join('\n')}
    </tbody>
  </table>
</div>`;
}

export function renderExams(template, data, srcOf = sourcesHref) {
  const tracks = data.tracks;
  const sorted = ordered(tracks);
  const year = years(sorted).split('-').at(-1);
  const stageB = tracks.filter((t) => t.partB?.date?.startsWith(year + '-'))
    .map((t) => `<li><a href="${esc(t.href)}" data-ex-cta="stage_b_track" data-track="${esc(t.id)}">${esc(t.he.name)}</a>: ${esc(t.partB.nameHe)}, <time class="ltr-iso" datetime="${esc(t.partB.date)}">${esc(dateText(t.partB.date))}</time></li>`)
    .join('\n');
  // Served fallback for the next-exam box (no-JS readers and crawlers): the first dated
  // sitting as rendered. The page script replaces it with the first one still upcoming.
  const next = sorted.find((t) => t.exam.date);
  const view = {
    year,
    title: `מועדי בחינות התמחות ${year}: שלב א ושלב ב | מדוקסה`,
    description: `מועדי בחינות התמחות ${year} לפי מקצוע: שלב א׳ וחלקי א׳ וב׳ במקצועות־על. לעמודי ההכנה וללוח הרשמי של הר״י למועדי שלב ב׳ ברפואה פנימית ובמקצועות נוספים.`,
    specialtyLinks: tracks.map((t) => `<li><a href="${esc(t.href)}" data-ex-cta="specialty_index" data-track="${esc(t.id)}">${esc(t.he.name)}</a></li>`).join('\n'),
    stageB: stageB ? `<p>מועדי חלק ב׳ במקצועות־על שמופיעים כאן:</p>\n<ul>\n${stageB}\n</ul>` : '',
    nextName: next.he.name,
    nextHref: next.href,
    nextTrack: next.id,
    nextExamName: next.exam.nameHe,
    nextDate: dateText(next.exam.date),
    lead: `מועדי שלב א׳ ובחינות מקצועות־על לפי תאריך, עם קישורים ל-${tracks.length} דפי המקצוע של מדוקסה. למועדי שלב ב׳ ברפואה פנימית ובמקצועות נוספים, ראו את לוח הר״י.`,
    focusTable: focusTable(sorted),
    list: sorted.map((t) => row(t, data.ui.he, srcOf(t))).join('\n'),
    daysUntilFn: String(daysUntil),
    countdownStateFn: String(countdownState),
  };
  view.jsonld = jsonLd(view, sorted);
  return fill(template, view);
}

function main() {
  const data = JSON.parse(readFileSync(join(root, 'tracks.json'), 'utf8'));
  validate(data);
  const template = readFileSync(join(root, 'exams.template.html'), 'utf8');
  const path = join(root, 'exams.html');
  const after = renderExams(template, data);
  const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (before === after) { console.log('ok       exams.html'); return; }
  if (process.argv.includes('--check')) { console.log('DRIFT    exams.html (run: node scripts/render-exams.mjs)'); process.exit(1); }
  writeFileSync(path, after);
  console.log('written  exams.html');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
