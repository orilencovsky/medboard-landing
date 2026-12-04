import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const code = readFileSync(new URL('../academy-theme.js', import.meta.url), 'utf8');
function page(saved, storageAvailable = true) {
  const store = new Map(saved ? [['meduxa-academy-theme', saved]] : []);
  const localStorage = { getItem(key) { if (!storageAvailable) throw Error(); return store.get(key); }, setItem(key, value) { if (!storageAvailable) throw Error(); store.set(key, value); } };
  let ready, click, button, pageshow;
  const root = { dataset: {} };
  const nav = { parentNode: { insertBefore(element) { button = element; } } };
  const document = { documentElement: root, addEventListener(_event, fn) { ready = fn; }, querySelector() { return nav; }, createElement() { return { setAttribute(name, value) { this[name] = value; }, addEventListener(_event, fn) { click = fn; } }; } };
  runInNewContext(code, { document, localStorage, window: { addEventListener(_event, fn) { pageshow = fn; } } });
  ready();
  return { root, store, button, click: () => click(), restore: () => pageshow({ persisted: true }) };
}
test('appearance choice persists and is restored across Academy pages', () => {
  const first = page();
  assert.equal(first.root.dataset.theme, 'dark');
  assert.equal(first.button['aria-label'], 'מעבר למצב בהיר');
  first.click();
  assert.equal(first.root.dataset.theme, 'light');
  assert.equal(first.store.get('meduxa-academy-theme'), 'light');
  const next = page(first.store.get('meduxa-academy-theme'));
  assert.equal(next.root.dataset.theme, 'light');
  next.click();
  assert.equal(next.root.dataset.theme, 'dark');
  assert.equal(next.store.get('meduxa-academy-theme'), 'dark');
});
test('appearance control works when browser storage is unavailable', () => {
  const p = page(null, false);
  p.click();
  assert.equal(p.root.dataset.theme, 'light');
  assert.equal(p.button['aria-label'], 'מעבר למצב כהה');
});
test('every Academy page loads the shared theme before its stylesheet', () => {
  for (const path of ['../academy.html', '../academy/study-plan.html', '../academy/wellbeing.html']) {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.ok(html.indexOf('/academy-theme.js') >= 0 && html.indexOf('/academy-theme.js') < html.indexOf('/academy.css'), path);
  }
});

test('history restoration picks up a change made on another page', () => {
  const p = page('light');
  p.store.set('meduxa-academy-theme', 'dark');
  p.restore();
  assert.equal(p.root.dataset.theme, 'dark');
  assert.equal(p.button['aria-label'], 'מעבר למצב בהיר');
});
