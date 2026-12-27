// The served pages are public, their source included: no working notes in them (a Hebrew comment is always one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const pages = ['', 'en/'].flatMap((d) => readdirSync(new URL(d || './', root)).filter((f) => f.endsWith('.html')).map((f) => d + f));

test('no internal review notes in the page source', () => {
  assert.ok(pages.includes('privacy.html') && pages.includes('en/privacy.html'));
  for (const page of pages) {
    const notes = [...readFileSync(new URL(page, root), 'utf8').matchAll(/<!--[\s\S]*?-->/g)].map((m) => m[0]);
    assert.deepEqual(notes.filter((n) => /\b(owner|counsel|lawyer|accountant|TODO|confirm)\b|[א-ת]/i.test(n)), [], page);
  }
});
