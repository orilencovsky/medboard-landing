import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateCatalog, buildSpecialtyInput, renderSpecialtiesHub, updateSitemap } from './render-catalog.mjs';
import { renderPage } from './render-specialties.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const tracks = JSON.parse(read('tracks.json')).tracks;
const catalog = JSON.parse(read('catalog.json'));

test('catalog.json validates cleanly against tracks.json with no duplicate ids or prefixes', () => {
  validateCatalog(catalog, tracks);
  const allIds = new Set([...tracks.map((t) => t.id), ...catalog.specialties.map((s) => s.id)]);
  assert.equal(allIds.size, tracks.length + catalog.specialties.length);
});

test('every catalog specialty page is in sync, indexable, and targets Stage A & B', () => {
  const tpl = read('specialty.template.html');
  for (const s of catalog.specialties) {
    const { track, page } = buildSpecialtyInput(s);
    const expected = renderPage(tpl, page, track, tracks);
    const actual = read(`${s.id}.html`);
    assert.equal(actual, expected, `${s.id}.html drifted from catalog.json`);
    assert.match(actual, /<meta name="robots" content="index, follow" \/>/);
    assert.match(actual, new RegExp(`<link rel="canonical" href="https://meduxa\\.ai/${s.id}" />`));
    const stageText = s.kind === 'subspecialty' ? 'חלק א׳ וחלק ב׳' : 'שלב א׳ ושלב ב׳';
    assert.ok(actual.includes(stageText), `${s.id}.html missing ${stageText}`);
    assert.ok(actual.includes(s.nameHe), `${s.id}.html missing ${s.nameHe}`);
    assert.equal(actual.includes('"@type":"Course"'), s.id !== 'internal-medicine', `${s.id}.html missing Course JSON-LD`);
  }
});

test('specialties.html is in sync and links to every specialty in tracks.json and catalog.json', () => {
  const hubTpl = read('specialties.template.html');
  const expected = renderSpecialtiesHub(hubTpl, tracks, catalog);
  const actual = read('specialties.html');
  assert.equal(actual, expected, 'specialties.html drifted');
  for (const t of tracks) {
    assert.ok(actual.includes(`href="${t.href}"`), `specialties.html missing ${t.href}`);
  }
  for (const s of catalog.specialties) {
    assert.ok(actual.includes(`href="/${s.id}"`), `specialties.html missing /${s.id}`);
  }
});

test('specialty index identifies availability and leads visitors to choose a specialty', () => {
  const html = renderSpecialtiesHub(read('specialties.template.html'), tracks, catalog);
  assert.match(html, /href="#t-featured" data-sp-cta="hero_tracks">בחירת מקצוע/);
  for (const track of tracks) {
    const item = html.split(`href="${track.href}" data-sp-cta="featured"`)[1]?.split('</a>')[0];
    assert.ok(item?.includes(track.status === 'live' ? 'פתוח לתרגול' : 'בבנייה'), track.id);
  }
  for (const specialty of catalog.specialties) {
    const item = html.split(`href="/${specialty.id}" data-sp-cta="${specialty.kind === 'base' ? 'base' : 'subspecialty'}"`)[1]?.split('</a>')[0];
    assert.ok(item?.includes('בתכנון'), specialty.id);
  }
});

test('sitemap.xml includes /specialties and every catalog specialty URL', () => {
  const sm = read('sitemap.xml');
  assert.equal(sm, updateSitemap(sm, catalog), 'sitemap.xml is not normalized');
  assert.ok(sm.includes('<loc>https://meduxa.ai/specialties</loc>'));
  for (const s of catalog.specialties) {
    assert.ok(sm.includes(`<loc>https://meduxa.ai/${s.id}</loc>`), `sitemap.xml missing /${s.id}`);
  }
});

test('sitemap preserves existing single-line and multiline entries and remains idempotent', () => {
  const single = '  <url><loc>https://meduxa.ai/academy</loc></url>';
  const multi = '  <url>\n    <loc>https://meduxa.ai/contact</loc>\n    <xhtml:link rel="alternate" hreflang="en" href="https://meduxa.ai/en/contact"/>\n  </url>';
  const out = updateSitemap(`<urlset>\n${single}\n${multi}\n</urlset>`, catalog);
  assert.ok(out.includes(single));
  assert.ok(out.includes(multi));
  assert.equal(updateSitemap(out, catalog), out);
});

test('exam reading highlights name the source and link clearly to home and official guidance', () => {
  const tpl = read('specialty.template.html');
  const make = (id) => {
    const { track, page } = buildSpecialtyInput(catalog.specialties.find((s) => s.id === id));
    return renderPage(tpl, page, track, tracks);
  };
  const endocrinology = make('endocrinology');
  assert.match(endocrinology, /Williams Textbook of Endocrinology, 15th edition/);
  assert.match(endocrinology, /בחינת ינואר 2026/);
  assert.match(endocrinology, /זו אינה רשימה מלאה/);
  assert.match(endocrinology, /class="src-more"><a href="\/">לעמוד הבית של MeduXa/);
  assert.match(endocrinology, /class="src-more"><a href="https:\/\/www\.ima\.org\.il\/Internship\/StaticPage/);
  assert.match(make('internal-medicine'), /Harrison&#39;s Principles of Internal Medicine, 22nd edition/);
  assert.match(make('gastroenterology'), /Gastrointestinal and Liver Disease, 12th edition/);
  assert.match(make('gastroenterology'), /class="ph ph-book-open" aria-hidden="true"><\/i><bdi dir="auto">Sleisenger/);
  assert.match(make('gastroenterology'), /class="ph ph-file-text" aria-hidden="true"><\/i><bdi dir="auto">הנחיות עדכניות/);
  assert.match(make('ophthalmology'), /2026–2027/);
  assert.match(make('pediatric-surgery'), /פרקים 52–57/);
  assert.match(make('intensive-care'), /Intensive Care Medicine, 9th edition/);
  assert.match(make('neonatology'), /Fanaroff — מהדורה 12/);
  assert.match(make('urology'), /פרקים אי־זוגיים/);
  assert.match(make('radiology'), /לא הצגנו כאן שמות ספרים שלא אומתו/);
});

test('waitlist pages lead with the written exam and make availability clear', () => {
  const tpl = read('specialty.template.html');
  for (const s of catalog.specialties) {
    const { track, page } = buildSpecialtyInput(s);
    const html = renderPage(tpl, page, track, tracks);
    const stage = s.kind === 'subspecialty' ? 'חלק' : 'שלב';
    const heading = `הכנה ל${stage} א׳ ב${s.nameHe}`;
    assert.ok(html.includes(`<title>${heading}: הרשמה לעדכון | מדוקסה</title>`), s.id);
    assert.ok(html.includes(`">${heading}</h1>`), s.id);
    assert.match(html, /החבילה עדיין לא פתוחה לתרגול/);
    assert.ok(html.includes(`${stage} א׳ ו${stage} ב׳`), s.id);
  }
});

test('the existing catalog targets preparation queries and keeps its canonical URL', () => {
  const html = renderSpecialtiesHub(read('specialties.template.html'), tracks, catalog);
  assert.ok(html.includes('<title>הכנה לשלב א׳ ושלב ב׳ ברפואה לפי התמחות | מדוקסה</title>'));
  assert.match(html, /<h1[^>]*>הכנה לשלב א׳ ושלב ב׳ ברפואה לפי התמחות<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/meduxa\.ai\/specialties"/);
  assert.match(html, /שאלות לדוגמה במסלולים שבהם הן זמינות/);
});

test('internal medicine shows official exam links without promising an available course', () => {
  const tpl = read('specialty.template.html');
  const build = (id) => {
    const { track, page } = buildSpecialtyInput(catalog.specialties.find((s) => s.id === id));
    return renderPage(tpl, page, track, tracks);
  };
  const html = build('internal-medicine');
  assert.match(html, /href="https:\/\/www\.ima\.org\.il\/Internship\/Events\.aspx"[^>]*>מועדי שלב א׳ ושלב ב׳ בלוח הר״י/);
  assert.match(html, /href="\/exams#stage-b"/);
  assert.match(html, /החבילה עדיין לא פתוחה לתרגול/);
  assert.match(html, /id="signup"/);
  assert.doesNotMatch(html, /מועד הבחינה טרם פורסם|data-exam-date=|"@type":"Course"|id="t-(how|what|cmp)"/);
  assert.match(build('neurology'), /"@type":"Course"|id="t-cmp"/);
  const exams = read('exams.html');
  assert.match(exams, /id="stage-b"[\s\S]*?<a href="\/internal-medicine"[^>]*>מידע לבחינות ברפואה פנימית/);
  assert.match(exams, /id="stage-b"[\s\S]*?בדקו גם את הזימון האישי/);
});
