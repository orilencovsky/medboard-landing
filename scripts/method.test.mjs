// The method page (/method): its links, its media, and the launch guard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const page = read('method.html');
const STEPS = ['plan', 'read', 'practice', 'deepen', 'review', 'gaps'];

/** What must be true of the page once search engines may index it. */
export function launchProblems(html, sitemap) {
  if (/<meta name="robots" content="noindex/.test(html)) return [];
  const out = [];
  if (html.includes('shot--soon"')) out.push('a step screen is still a reserved place');
  if (!sitemap.includes('https://meduxa.ai/method<')) out.push('/method is missing from sitemap.xml');
  return out;
}

test('the page cannot become indexable with a reserved place or without its sitemap line', () => {
  assert.deepEqual(launchProblems(page, read('sitemap.xml')), []);
  const live = page;
  assert.equal(launchProblems(live, '').length, 1);
  assert.equal(launchProblems(live.replace('class="shot"', 'class="shot shot--soon"'), '').length, 2);
});

test('six steps in order, each with one figure', () => {
  assert.deepEqual([...page.matchAll(/<li class="step" id="step-(\w+)"/g)].map((m) => m[1]), STEPS);
  assert.deepEqual([...page.matchAll(/<figure class="shot[^"]*" data-shot="(\w+)"/g)].map((m) => m[1]), STEPS);
});

test('every local file the page points at exists', () => {
  const refs = [...page.matchAll(/(?:src|poster)="(\/[^"]+)"/g)].map((m) => m[1]).filter((p) => !p.startsWith('/_vercel/'));
  assert.ok(refs.length >= 8);
  assert.deepEqual(refs.filter((p) => !existsSync(new URL(`..${p}`, import.meta.url))), []);
});

test('no exam-result promise, and the copy carries no dash separators', () => {
  const copy = page.slice(page.indexOf('<main')).replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
  assert.doesNotMatch(copy, /שיטה מוכחת|מבטיחים הצלחה|מעלה את הציון/);
  assert.doesNotMatch(copy.slice(0, copy.indexOf('</main>')), /[—–]/);
});

test('the page says the schedule is part of the paid plans', () => {
  assert.match(page, /הלו״ז החכם כלול במסלולים בתשלום/);
  assert.match(page, /href="\/prices"/);
});

test('the homepage and every course page link to the method', () => {
  for (const f of ['index.html', 'nephrology.html', 'anesthesia.html', 'orthopedics.html']) assert.match(read(f), /href="\/method"/, f);
});

test('step 4 shows Socrates himself above his real reply, on both pages', () => {
  for (const [f, cls] of [['method.html', 'shot'], ['index.html', 'mm-shot']]) {
    const fig = read(f).match(new RegExp(`<figure class="${cls} ${cls}--soc"[^>]*>([\\s\\S]*?)</figure>`))?.[1] ?? '';
    assert.match(fig, /<img class="soc" src="\/method\/socrates\.webp" width="440" height="629" alt="סוקרטס[^"]+"/, f);
    assert.match(fig, /<span class="soc-reply"><span class="soc-crop"><img src="\/method\/deepen\.webp" width="640" height="1231" alt="סוקרטס מסביר[^"]+"/, f);
  }
});
