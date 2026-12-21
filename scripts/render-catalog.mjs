#!/usr/bin/env node
// Renders the full Israeli medical board specialty catalog from catalog.json:
//   - /<id>.html for every specialty in catalog.json (via specialty.template.html + renderPage)
//   - /specialties (specialties.html) listing all tracks.json + catalog.json specialties
//   - Updates sitemap.xml with /specialties and every catalog /<id> URL
//
//   node scripts/render-catalog.mjs           write all catalog pages, specialties.html, sitemap.xml
//   node scripts/render-catalog.mjs --check   exit 1 if any file differs
//
// Plain Node, no dependencies.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc } from './render-tracks.mjs';
import { renderPage } from './render-specialties.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://meduxa.ai';
const IMA_URL = 'https://www.ima.org.il/Internship/Events.aspx';

export function validateCatalog(catalog, tracks) {
  if (!Array.isArray(catalog.specialties) || !catalog.specialties.length) {
    throw new Error('catalog.json: specialties must be a non-empty list');
  }
  const trackIds = new Set(tracks.map((t) => t.id));
  const ids = new Set();
  const prefixes = new Set();
  for (const s of catalog.specialties) {
    if (!/^[a-z0-9-]+$/.test(s.id || '')) throw new Error(`catalog.json: invalid id ${JSON.stringify(s.id)}`);
    if (trackIds.has(s.id)) throw new Error(`catalog.json: id ${s.id} already exists in tracks.json`);
    if (ids.has(s.id)) throw new Error(`catalog.json: duplicate id ${s.id}`);
    ids.add(s.id);
    if (!/^[a-z]+$/.test(s.prefix || '')) throw new Error(`catalog.json: ${s.id}: prefix must be lowercase letters`);
    if (prefixes.has(s.prefix)) throw new Error(`catalog.json: duplicate prefix ${s.prefix}`);
    prefixes.add(s.prefix);
    if (s.kind !== 'base' && s.kind !== 'subspecialty') throw new Error(`catalog.json: ${s.id}: kind must be "base" or "subspecialty"`);
    for (const k of ['nameHe', 'nameEn', 'imaSpecialty']) {
      if (!s[k]) throw new Error(`catalog.json: ${s.id}: ${k} is required`);
    }
    if (!Array.isArray(s.topicsHe) || !s.topicsHe.length) throw new Error(`catalog.json: ${s.id}: topicsHe must be non-empty`);
  }
}

export function buildSpecialtyInput(s) {
  const isSub = s.kind === 'subspecialty';
  const stageText = isSub ? 'חלק א׳ וחלק ב׳' : 'שלב א׳ ושלב ב׳';
  const prepHeading = `הכנה ל${isSub ? 'חלק' : 'שלב'} א׳ ב${s.nameHe}`;
  const examNameHe = isSub
    ? `בחינה במקצוע-על (${s.imaSpecialty}) — חלק א׳ וחלק ב׳`
    : `בחינות שלב א׳ ושלב ב׳ (${s.imaSpecialty})`;
  const track = {
    id: s.id,
    status: 'soon',
    href: `/${s.id}`,
    he: { name: s.nameHe, inline: s.nameHe, stage: stageText },
    exam: {
      nameHe: examNameHe,
      url: IMA_URL,
      ima: { specialty: s.imaSpecialty, event: isSub ? 'בחינה במקצוע-על' : 'בחינת שלב א׳' },
    },
    sources: [],
  };
  const page = {
    trackId: s.id,
    prefix: s.prefix,
    mode: 'soon',
    ...(s.id === 'internal-medicine' ? { examInfoOnly: true } : {}),
    officialExamInfo: isSub ? 'subspecialty' : 'base',
    examChoice: true,
    dualExamChoice: ['pediatric-surgery', 'rehabilitation', 'emergency-medicine', 'radiology', 'nuclear-medicine'].includes(s.id),
    examChoiceLabel: isSub ? 'חלק' : 'שלב',
    title: `${prepHeading}: הרשמה לעדכון | מדוקסה`,
    description: `מידע על בחינות ${stageText} ב${s.nameHe}, ספרות מומלצת והפניה ללוח הר״י. חבילת התרגול במדוקסה בתכנון; אפשר להירשם לעדכון.`,
    ogDescription: `מידע על בחינות ${stageText} ב${s.nameHe}. חבילת התרגול בתכנון; אפשר להירשם לעדכון.`,
    ogImage: `${SITE}/og-image-he.png`,
    ogImageAlt: `MeduXa.ai: הכנה ל${stageText} ב${s.nameHe}`,
    chip: `בקרוב: ${s.nameHe} · ${stageText}`,
    heroStage: prepHeading,
    lead: `כאן תמצאו מידע על בחינות ${stageText} ב${s.nameHe} וקישורים למקורות הרשמיים.`,
    states: [
      {
        kind: 'done',
        icon: 'check-circle',
        title: 'המנוע קיים ועובד',
        text: 'מתמחים כבר מתכוננים איתו לבחינות שלב א׳ ומקצועות־על.',
      },
      {
        kind: 'build',
        icon: 'hammer',
        title: `ההכנה ל${s.nameHe} (${stageText}) בתכנון`,
        text: 'השאירו מייל ונעדכן ברגע שההרשמה תיפתח.',
      },
    ],
    statementHtml: s.id === 'internal-medicine'
      ? 'חבילת התרגול ברפואה פנימית בתכנון. בינתיים אפשר לבדוק את המועדים, ההרשמה והספרות לבחינה במקורות הרשמיים.'
      : `הכנה ממוקדת לבחינות <strong>${esc(stageText)} ב${esc(s.nameHe)}</strong> (${esc(s.topicsHe.join(' · '))}), עם <em>הסבר שמגובה בציטוט מילה במילה מהמקור</em> שממנו התשובה נלקחה.`,
    featuresLead: `כל מה שמתמחים כבר משתמשים בו באפליקציה, מותאם לבחינות ${stageText} ב${s.nameHe} (בלוח הר״י: ${s.imaSpecialty}).`,
    cmpStyle: {
      label: `שאלות בסגנון ${stageText}`,
      full: `שאלות בפורמט ${stageText}, עם הסבר מלא`,
    },
    signup: {
      source: `landing_${s.prefix}`,
      interest: s.id.replace(/-/g, '_'),
      consentText: `אני מאשר/ת שתשלחו לי עדכון במייל כשההכנה לבחינה שבחרתי ב${s.nameHe} תיפתח.`,
      successText: `בקשתכם לעדכון על הבחינה שבחרתם ב${s.nameHe} התקבלה.`,
      perks: [
        {
          icon: 'envelope-simple',
          html: `נכתוב לכם ברגע שההכנה ב${esc(s.nameHe)} (${esc(stageText)}) תיפתח.`,
        },
      ],
    },
    questions: [],
  };
  return { track, page };
}

export function renderSpecialtiesHub(template, tracks, catalog) {
  const title = 'הכנה לשלב א׳ ושלב ב׳ ברפואה לפי התמחות | מדוקסה';
  const description = 'מתכוננים לשלב א׳ או שלב ב׳ ברפואה? בחרו את מקצוע ההתמחות, מצאו מידע על הבחינה, שאלות לדוגמה במסלולים שבהם הן זמינות והרשמה לעדכון במסלולים שטרם נפתחו.';
  const lead = 'גלו מסלולים הפתוחים לתרגול ומקצועות שההכנה אליהם מתוכננת. בכל עמוד תוכלו לראות מידע על הבחינה ועל האפשרויות הזמינות למקצוע שלכם.';
  const allItems = [
    ...tracks.map((t) => ({ name: `${t.he.name} (${t.he.stage})`, url: `${SITE}${t.href}` })),
    ...catalog.specialties.map((s) => ({
      name: `${s.nameHe} (${s.kind === 'subspecialty' ? 'חלק א׳ וחלק ב׳' : 'שלב א׳ ושלב ב׳'})`,
      url: `${SITE}/${s.id}`,
    })),
  ];
  const jsonld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': `${SITE}/specialties#webpage`,
      url: `${SITE}/specialties`,
      name: title,
      description,
      inLanguage: 'he',
      isPartOf: { '@type': 'WebSite', name: 'MeduXa.ai', url: `${SITE}/` },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MeduXa.ai', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'כל מקצועות ההתמחות', item: `${SITE}/specialties` },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: title,
      itemListElement: allItems.map((item, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: item.name,
        url: item.url,
      })),
    },
  ].map((b) => `<script type="application/ld+json">\n${JSON.stringify(b).replace(/</g, '\\u003c')}\n</script>`).join('\n');

  const featuredList = tracks
    .map((t) => `<li><a href="${esc(t.href)}" data-sp-cta="featured">${esc(t.he.name)} · ${esc(t.he.stage)} <span class="track-status">${t.status === 'live' ? 'פתוח לתרגול' : 'בבנייה'}</span></a></li>`)
    .join('\n');
  const baseList = catalog.specialties
    .filter((s) => s.kind === 'base')
    .map((s) => `<li><a href="/${esc(s.id)}" data-sp-cta="base">${esc(s.nameHe)} · שלב א׳ ושלב ב׳ <span class="track-status">בתכנון</span></a></li>`)
    .join('\n');
  const subspecialtyList = catalog.specialties
    .filter((s) => s.kind === 'subspecialty')
    .map((s) => `<li><a href="/${esc(s.id)}" data-sp-cta="subspecialty">${esc(s.nameHe)} · חלק א׳ וחלק ב׳ <span class="track-status">בתכנון</span></a></li>`)
    .join('\n');

  const view = { title, description, lead, jsonld, featuredList, baseList, subspecialtyList };
  return template.replace(/^([ \t]*)\{\{\{([\w.]+)\}\}\}[ \t]*\n|\{\{\{([\w.]+)\}\}\}|\{\{([\w.]+)\}\}/gm,
    (m, indent, lineKey, rawKey, textKey) => {
      const k = lineKey || rawKey || textKey;
      const v = view[k];
      if (v === undefined) throw new Error(`specialties.template.html: missing value for ${k}`);
      if (lineKey) return v.split('\n').map((l) => (l ? indent + l : l)).join('\n') + '\n';
      return rawKey ? v : esc(v);
    });
}

export function updateSitemap(xml, catalog) {
  const catalogLocs = new Set([
    `${SITE}/specialties`,
    ...catalog.specialties.map((s) => `${SITE}/${s.id}`),
  ]);
  const existingBlocks = [...xml.matchAll(/  <url>\s*[\s\S]*?<\/url>/g)].map((m) => m[0]);
  const kept = existingBlocks.filter((block) => {
    const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1];
    return loc && !catalogLocs.has(loc);
  });
  const added = [...catalogLocs].map((loc) => `  <url>\n    <loc>${loc}</loc>\n  </url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...kept,
    ...added,
    '</urlset>',
    '',
  ].join('\n');
}

function main() {
  const check = process.argv.includes('--check');
  const tracks = JSON.parse(readFileSync(join(root, 'tracks.json'), 'utf8')).tracks;
  const catalog = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'));
  validateCatalog(catalog, tracks);

  const specTpl = readFileSync(join(root, 'specialty.template.html'), 'utf8');
  const hubTpl = readFileSync(join(root, 'specialties.template.html'), 'utf8');
  const drift = [];

  for (const s of catalog.specialties) {
    const { track, page } = buildSpecialtyInput(s);
    const out = renderPage(specTpl, page, track, tracks);
    const file = `${s.id}.html`;
    const abs = join(root, file);
    if (check) {
      if (!existsSync(abs) || readFileSync(abs, 'utf8') !== out) drift.push(file);
    } else {
      writeFileSync(abs, out);
    }
  }

  const hubOut = renderSpecialtiesHub(hubTpl, tracks, catalog);
  const hubAbs = join(root, 'specialties.html');
  if (check) {
    if (!existsSync(hubAbs) || readFileSync(hubAbs, 'utf8') !== hubOut) drift.push('specialties.html');
  } else {
    writeFileSync(hubAbs, hubOut);
  }

  const smAbs = join(root, 'sitemap.xml');
  const smOut = updateSitemap(readFileSync(smAbs, 'utf8'), catalog);
  if (check) {
    if (readFileSync(smAbs, 'utf8') !== smOut) drift.push('sitemap.xml');
  } else {
    writeFileSync(smAbs, smOut);
  }

  if (check && drift.length) {
    console.error(`drift in: ${drift.join(', ')} (run: node scripts/render-catalog.mjs)`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
