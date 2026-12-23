// Claims the site must not make (owner 2026-12-24): that every question was checked or passed an expert's review
// (true for few courses), and duels, which the product does not have. Reads every served page and text file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(`${root}${p}`, 'utf8');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*.html', '*.txt', 'tracks.json', 'specialties/*.json'], { cwd: root, encoding: 'utf8' })
  .split('\n').filter((f) => f && !/^(design-system|\.design-sync|docs)\//.test(f));
// Legal pages describe the service in their own approved words (the privacy page names a duel feature's data).
const LEGAL = /^(en\/)?(privacy|terms|purchase-terms|accessibility)\.html$/;
const BANNED = [/ביקורת מומחה/, /כל השאלות נבדקו/, /רופא מומחה עבר/, /מקור מצוטט ומאומת/, /דו.?קרב/, /\bduels?\b/i,
  /expert[- ]review/i, /specialist (physician )?review/i, /\bvetted\b/i, /all questions have been checked/i, /verified source/i];

test('no served page claims an expert review of every question, or mentions duels', () => {
  assert.ok(files.length > 60, `only ${files.length} files scanned`);
  const hits = files.filter((f) => !LEGAL.test(f)).flatMap((f) => BANNED.filter((re) => re.test(read(f))).map((re) => `${f}: ${re}`));
  assert.deepEqual(hits, []);
});

test('no specialty turns the review claim back on through cmpReview', () => {
  const on = readdirSync(`${root}specialties`).filter((f) => f.endsWith('.json') && JSON.parse(read(`specialties/${f}`)).cmpReview);
  assert.deepEqual(on, []);
});
