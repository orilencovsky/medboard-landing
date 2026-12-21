import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderExams } from './render-exams.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const data = JSON.parse(read('tracks.json'));
const html = renderExams(read('exams.template.html'), data, () => null);
const year = data.tracks.flatMap((t) => [t.exam.date, t.partB?.date])
  .filter(Boolean).sort().at(-1).slice(0, 4);

test('exam snippet mentions the latest sourced year, Stage A and Stage B', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.includes(year) && title.includes('מועדי') && title.includes('שלב א') && title.includes('שלב ב'));
  assert.match(html, /<meta name="description" content="[^"]+שלב ב׳ ברפואה פנימית/);
});

test('the specialty index links exactly once to each existing track', () => {
  const links = [...html.matchAll(/<a href="([^"]+)" data-ex-cta="specialty_index"/g)].map((m) => m[1]);
  assert.deepEqual(links, data.tracks.map((t) => t.href));
  assert.equal(new Set(links).size, links.length);
});

test('the Stage B section links to IMA without inventing a primary-specialty date', () => {
  assert.match(html, /href="#stage-b"/);
  const section = html.split('id="stage-b"', 2)[1].split('</section>', 1)[0];
  assert.match(section, /רפואה פנימית/);
  assert.match(section, /https:\/\/www\.ima\.org\.il\/Internship\/Events\.aspx/);
  const dates = [...section.matchAll(/<time[^>]+datetime="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(dates, data.tracks.map((t) => t.partB?.date).filter((d) => d?.startsWith(year + '-')));
});

test('the date page links readers to the existing preparation catalog', () => {
  assert.match(html, /href="\/specialties" data-ex-cta="prep_catalog">להכנה לשלב א׳ ושלב ב׳ לפי התמחות/);
});

test('homepage offers the specialty preparation catalog before the track cards', () => {
  const html = read('index.html');
  const tracks = html.slice(html.indexOf('<section id="tracks"'));
  const grid = tracks.indexOf('<div class="tracks-grid">');
  assert.ok(grid > 0, 'specialty card grid exists');
  assert.ok(tracks.slice(0, grid).includes('<a href="/specialties">הכנה לשלב א׳ לפי התמחות</a>'));
  assert.equal((html.match(/href="\/specialties"/g) || []).length, 1);
});
