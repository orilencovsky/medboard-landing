#!/usr/bin/env node
// Renders the homepage's study tracks from tracks.json into index.html and
// en/index.html, between marker comments:
//
//   <!-- tracks:cards -->     … <!-- /tracks:cards -->     the #tracks grid        (required)
//   <!-- tracks:chips -->     … <!-- /tracks:chips -->     the hero chips          (required)
//   <!-- tracks:closing -->   … <!-- /tracks:closing -->   the line under #pilot   (required)
//   <!-- tracks:announce -->  … <!-- /tracks:announce -->  the top bar             (optional: /en has none)
//
// The site has no build step, so the pages stay plain static HTML (crawlers,
// no-JS and first paint all see the cards); this script is the "one list"
// half, run by hand after editing tracks.json:
//
//   node scripts/render-tracks.mjs           rewrite both pages
//   node scripts/render-tracks.mjs --check   exit 1 if either page differs
//
// Plain Node, no dependencies.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ICON_DIR = join(root, 'scripts', 'icons');

// A track's specialty icon (scripts/icons/<icon>.svg, Health Icons, CC0),
// inlined so it takes the card's colour through currentColor. Decorative: the
// specialty name is always written beside it.
export function icon(name, cls) {
  const svg = readFileSync(join(ICON_DIR, `${name}.svg`), 'utf8').trim();
  return svg
    .replace(/\s(width|height)="[^"]*"/g, '')
    .replace(/\sxmlns="[^"]*"/, '')
    .replace('<svg', `<svg class="${cls}" aria-hidden="true" focusable="false"`)
    .replace(/>\s+</g, '><');
}
// Stage A packages featured on /exams, specialty pages and in both llms files.
export const FOCUS_TRACKS = ['obgyn', 'pediatrics', 'family-medicine', 'geriatrics', 'psychiatry', 'anesthesia'];

const PAGES = [
  { file: 'index.html', locale: 'he' },
  { file: 'en/index.html', locale: 'en' },
];

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// Escaped text, with {{…}} turned into an isolated left-to-right run.
export const rich = (s) => esc(s).replace(/\{\{(.+?)\}\}/g, '<span class="ltr-iso">$1</span>');

export function list(items, joiner) {
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join(', ') + joiner + items[items.length - 1];
}

const CHECK = '<svg class="track-pill-icon" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 6.2 5 8.6l4.5-5.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
const CLOCK = '<svg class="hero-track-clock" width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="5.6" stroke="currentColor" stroke-width="1.5"></circle><path d="M7 4.2V7l1.9 1.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
const ARROW = '<svg class="track-arrow" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 7h9M7.5 3.5 11 7l-3.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>';

// Specialties shown as "coming soon" on the homepage whose page still comes from catalog.json: no exam
// date and no sources of their own, only a card, a chip and the closing line.
const shown = (data) => [...data.tracks, ...(data.planned || [])];

export function validate(data) {
  for (const t of data.planned || []) {
    if (!/^[a-z0-9-]+$/.test(t.id || '') || data.tracks.some((x) => x.id === t.id)) throw new Error(`planned: bad or duplicate id ${JSON.stringify(t.id)}`);
    if (t.status !== 'soon' || !t.href) throw new Error(`planned ${t.id}: status must be "soon" and href is required`);
    if (!existsSync(join(ICON_DIR, `${t.icon}.svg`))) throw new Error(`planned ${t.id}: icon must name a file in scripts/icons/`);
    for (const loc of ['he', 'en']) for (const k of ['name', 'inline', 'stage', 'blurb', 'action']) if (!t[loc]?.[k]) throw new Error(`planned ${t.id}: ${loc}.${k} is required`);
  }
  const ids = new Set();
  for (const t of data.tracks) {
    if (!/^[a-z0-9-]+$/.test(t.id || '')) throw new Error(`track id must be a lowercase slug: ${JSON.stringify(t.id)}`);
    if (ids.has(t.id)) throw new Error(`duplicate track id: ${t.id}`);
    ids.add(t.id);
    if (t.status !== 'live' && t.status !== 'soon') throw new Error(`${t.id}: status must be "live" or "soon"`);
    if (!/^[a-z0-9-]+$/.test(t.icon || '') || !existsSync(join(ICON_DIR, `${t.icon}.svg`))) throw new Error(`${t.id}: icon must name a file in scripts/icons/ (got ${JSON.stringify(t.icon)})`);
    if (!t.href) throw new Error(`${t.id}: href is required`);
    // A live track names the app bundle (courses.id) its sign-up link preselects.
    if (t.status === 'live' && !/^[a-z0-9_]{2,64}$/.test(t.bundle || '')) throw new Error(`${t.id}: a live track needs a bundle (the app course id)`);
    for (const loc of ['he', 'en']) for (const k of ['name', 'inline', 'stage', 'blurb', 'action']) {
      if (!t[loc] || !t[loc][k]) throw new Error(`${t.id}: ${loc}.${k} is required`);
    }
    // exam.date may be absent while the IMA has not published the sitting yet;
    // the page then says so and shows no countdown.
    if (!t.exam) throw new Error(`${t.id}: exam is required`);
    for (const key of t.partB !== undefined ? ['exam', 'partB'] : ['exam']) {
      const sitting = t[key];
      if (!sitting || typeof sitting !== 'object') throw new Error(`${t.id}: ${key} must be an object`);
      if (sitting.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(sitting.date || '')) throw new Error(`${t.id}: ${key}.date must be YYYY-MM-DD or absent`);
      for (const k of ['nameHe', 'url']) if (!sitting[k]) throw new Error(`${t.id}: ${key}.${k} is required`);
      // The checker matches the specialty, event and optional route as the IMA spells them.
      if (!sitting.ima || typeof sitting.ima.specialty !== 'string' || !sitting.ima.specialty || typeof sitting.ima.event !== 'string' || !sitting.ima.event) throw new Error(`${t.id}: ${key}.ima needs specialty and event`);
      if (sitting.ima.route !== undefined && typeof sitting.ima.route !== 'string') throw new Error(`${t.id}: ${key}.ima.route must be a string`);
    }
    if (t.partB && t.partB.ima.event === t.exam.ima.event) throw new Error(`${t.id}: Part B must have its own IMA event`);
    if (!Array.isArray(t.sources) || !t.sources.length) throw new Error(`${t.id}: sources must be a non-empty list`);
    for (const src of t.sources) {
      if (!src || !src.title) throw new Error(`${t.id}: every source needs a title`);
      if (!['book', 'guideline', 'reference'].includes(src.kind)) throw new Error(`${t.id}: source kind must be "book", "guideline" or "reference": ${JSON.stringify(src.title)}`);
    }
  }
}

// The desktop grid has 4 columns: a live card spans 2, a soon card 1. Lay
// the cards out in order (a card that does not fit starts the next row) and,
// if the last row has room left, widen its soon cards to fill it, so the grid
// never ends in empty cells. Returns { [track id]: span } for widened cards.
export const GRID_COLS = 3;
export function fillSpans() {
  return {};
}

// The pack label shown on hover over a card's icon and a hero chip
// ("חבילת גריאטריה · שלב א׳"). Visual only: the same name and stage are
// already in the card's text, so the tooltip is aria-hidden.
export function packLabel(ui, c) {
  return (ui.pack || '{name}').replace('{name}', c.name).replace('{stage}', c.stage);
}

// The app sign-up link for a live track. `pl=card` names the placement; `bundle` is the app
// course id the onboarding wizard offers first (src/bundle in the app repo reads it).
export function signupHref(t) {
  return `https://app.meduxa.ai/?signup=1&src=landing&pl=card&bundle=${t.bundle}`;
}

function cards(data, locale) {
  const ui = data.ui[locale];
  const spans = fillSpans(data.tracks);
  return shown(data).map((t) => {
    const c = t[locale];
    const nameId = `track-${t.id}-name`;
    // A locale may send its card elsewhere (en nephrology goes straight to the
    // app, since /nephrology is Hebrew-only); pageLang then no longer applies.
    // A live card's button is a "start learning" button: it goes straight to app
    // sign-up with this track's bundle preselected, not to the track's page.
    const signup = t.status === 'live' ? signupHref(t) : null;
    const href = c.href || signup || t.href;
    const cta = c.href ? c.cta : signup ? undefined : t.cta;
    const otherLang = !c.href && !signup && t.pageLang && t.pageLang !== locale && ui.otherLang;
    const langId = `track-${t.id}-lang`;
    const live = t.status === 'live';
    const pills = [
      live
        ? `<span class="track-pill track-pill--live">${CHECK}${esc(ui.live)}</span>`
        : `<span class="track-pill">${esc(ui.soon)}</span>`,
    ];
    if (otherLang) pills.push(`<span class="track-pill" id="${langId}">${esc(ui.otherLang)}</span>`);
    const attrs = [
      `class="track-link${live ? '' : ' track-link--soon'}"`,
      `href="${esc(href)}"`,
      `data-track="${t.id}"`,
      'data-track-via="card"',
      cta ? `data-cta="${esc(cta)}"` : '',
      otherLang ? `hreflang="${esc(t.pageLang)}"` : '',
      `aria-describedby="${nameId}${otherLang ? ' ' + langId : ''}"`,
    ].filter(Boolean).join(' ');
    const action = live
      ? `<span class="btn-action btn-action-md track-btn">${esc(c.action)}</span>`
      : `<span class="track-soon-btn">${esc(c.action)}${ARROW}</span>`;
    return [
      `<article class="track track--${t.status}${spans[t.id] ? ` track--span${spans[t.id]}` : ''}" id="track-${t.id}">`,
      `  <div class="track-top"><span class="track-icon" data-pack="${esc(packLabel(ui, c))}">${icon(t.icon, 'track-icon-svg')}</span><div class="track-pills">${pills.join('')}</div></div>`,
      `  <h3 class="track-name" id="${nameId}">${esc(c.name)} <span class="track-stage">${esc(c.stage)}</span></h3>`,
      `  <p class="track-blurb">${rich(c.blurb)}</p>`,
      `  <a ${attrs}>${action}</a>`,
      '</article>',
    ].join('\n');
  }).join('\n');
}

function chips(data, locale) {
  const ui = data.ui[locale];
  return shown(data).map((t) => {
    // Coming soon is never colour alone: the words on wide screens, a clock
    // where the row is too narrow for them (CSS swaps the two at 600px).
    const soon = t.status === 'soon' ? `${CLOCK}<span class="hero-track-soon">${esc(ui.chipSoon)}</span>` : '';
    // Hebrew chips open the specialty page itself. /en has no specialty pages,
    // so its chips jump to the card, which says where it leads.
    const href = locale === 'he' ? t.he.href || t.href : `#track-${t.id}`;
    return `<a class="hero-track hero-track--${t.status}" href="${esc(href)}" data-track="${t.id}" data-track-via="chip" data-pack="${esc(packLabel(ui, t[locale]))}">${icon(t.icon, 'hero-track-icon')}${esc(t[locale].name)}${soon}</a>`;
  }).join('\n');
}

const soonTracks = (data) => shown(data).filter((t) => t.status === 'soon');
const fill = (tpl, name) => tpl.replace('{name}', esc(name));

function closing(data, locale) {
  const ui = data.ui[locale];
  const soon = soonTracks(data);
  if (!soon.length) return '';
  const names = soon.map((t) => fill(ui.closingItem, t[locale].inline));
  return `<p class="pilot-tracks">${ui.closing.replace('{list}', list(names, ui.or))}</p>`;
}

// The launch-price bar names only the soon tracks that carry the offer.
function announce(data, locale) {
  const ui = data.ui[locale];
  const soon = soonTracks(data).filter((t) => t.launchOffer);
  if (!soon.length) return '';
  const names = soon.map((t) => fill(ui.announceItem, t[locale].inline));
  return [
    '<a href="#tracks" class="announce">',
    `  <span class="announce-pill">${esc(ui.soon)}</span>${ui.announce.replace('{list}', list(names, ui.and))}`,
    '</a>',
  ].join('\n');
}

const BLOCKS = { cards, chips, closing, announce };
const REQUIRED = new Set(['cards', 'chips', 'closing']);

export function render(data, html, locale, file) {
  for (const name of Object.keys(BLOCKS)) {
    const re = new RegExp(`^([ \\t]*)<!-- tracks:${name} -->\\n[\\s\\S]*?^[ \\t]*<!-- /tracks:${name} -->`, 'm');
    const m = re.exec(html);
    if (!m) {
      if (REQUIRED.has(name)) throw new Error(`${file}: missing <!-- tracks:${name} --> … <!-- /tracks:${name} --> markers`);
      continue;
    }
    const indent = m[1];
    const body = BLOCKS[name](data, locale).split('\n').filter((l) => l !== '').map((l) => indent + l).join('\n');
    const block = `${indent}<!-- tracks:${name} -->\n${body ? body + '\n' : ''}${indent}<!-- /tracks:${name} -->`;
    html = html.slice(0, m.index) + block + html.slice(m.index + m[0].length);
  }
  return html;
}

function main() {
  const data = JSON.parse(readFileSync(join(root, 'tracks.json'), 'utf8'));
  validate(data);
  const check = process.argv.includes('--check');
  let drift = 0;
  for (const { file, locale } of PAGES) {
    const path = join(root, file);
    const before = readFileSync(path, 'utf8');
    const after = render(data, before, locale, file);
    if (before === after) { console.log(`ok       ${file}`); continue; }
    if (check) { drift++; console.log(`DRIFT    ${file} (run: node scripts/render-tracks.mjs)`); continue; }
    writeFileSync(path, after);
    console.log(`written  ${file}`);
  }
  process.exit(drift ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
