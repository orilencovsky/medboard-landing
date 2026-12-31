import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const profiles = {
  LinkedIn: 'https://www.linkedin.com/company/meduxaai/',
  Facebook: 'https://www.facebook.com/profile.php?id=61596874968012',
  Instagram: 'https://www.instagram.com/meduxaai/',
};

for (const [path, label] of [
  ['../index.html', 'מדוקסה ברשתות החברתיות'],
  ['../en/index.html', 'MeduXa on social media'],
]) {
  test(`${path} footer links to the three official social profiles`, () => {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    const footer = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1];
    const nav = footer?.match(/<nav\b[^>]*aria-label="([^"]+)"[^>]*>([\s\S]*?)<\/nav>/);
    assert.equal(nav?.[1], label, 'footer social navigation is present and localized');
    const links = Array.from(nav[2].matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g));
    assert.deepEqual(links.map(([, url, markup]) => [markup.replace(/<[^>]*>/g, '').trim(), url]), Object.entries(profiles));
    for (const [, , markup] of links) {
      assert.match(markup, /<svg\b[^>]*aria-hidden="true"[^>]*focusable="false"/);
    }
  });
}

for (const file of ['llms.txt', 'llms-full.txt']) {
  test(`${file} uses the official Facebook link from the site footer`, () => {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(text.split('\n').includes(`- פייסבוק: ${profiles.Facebook}`));
  });
}
