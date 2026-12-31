// Keeps AI-discovery files (llms.txt, llms-full.txt), /connect structured data,
// and live-track cross-linking on specialty pages in step with tracks.json and
// specialties/*.json.
// Run: node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderFocusTracks } from './render-llms.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');

const tracks = JSON.parse(read('tracks.json')).tracks;
const specs = readdirSync(join(root, 'specialties'))
  .filter((n) => n.endsWith('.json'))
  .sort()
  .map((n) => JSON.parse(read(`specialties/${n}`)));

test('llms.txt and llms-full.txt list every track under its current live/soon section and include its sources page', () => {
  for (const [file, liveHeader, soonHeader] of [
    ['llms.txt', '## Live Study Tracks (Open Now)', '## Upcoming Study Tracks (Early-Access Waitlist)'],
    ['llms-full.txt', '### Live Tracks (Open Now)', '### Upcoming Tracks (Waitlist Open)'],
  ]) {
    const doc = read(file);
    const liveIdx = doc.indexOf(liveHeader);
    const soonIdx = doc.indexOf(soonHeader);
    assert.ok(liveIdx >= 0 && soonIdx > liveIdx, `${file}: expected live section before upcoming section`);
    const livePart = doc.slice(liveIdx, soonIdx);
    const soonPart = doc.slice(soonIdx);

    for (const t of tracks) {
      const url = `https://meduxa.ai${t.href}`;
      if (t.status === 'live') {
        assert.ok(livePart.includes(url), `${file}: live track ${t.id} missing from live section`);
        assert.ok(!soonPart.includes(url), `${file}: live track ${t.id} still listed in upcoming section`);
      } else {
        assert.ok(soonPart.includes(url), `${file}: upcoming track ${t.id} missing from upcoming section`);
        assert.ok(!livePart.includes(url), `${file}: upcoming track ${t.id} listed in live section`);
      }
    }

    for (const s of specs) {
      if (s.sourcesHref) {
        assert.ok(doc.includes(`https://meduxa.ai${s.sourcesHref}`), `${file}: missing sources URL ${s.sourcesHref}`);
      }
    }
    assert.ok(doc.includes('https://meduxa.ai/exams'), `${file}: missing /exams`);
    assert.ok(doc.includes('https://meduxa.ai/specialties'), `${file}: missing /specialties`);
    assert.ok(doc.includes('https://meduxa.ai/connect'), `${file}: missing /connect`);
    const catalog = JSON.parse(read('catalog.json')).specialties;
    for (const c of catalog) {
      assert.ok(doc.includes(`https://meduxa.ai/${c.id}`), `${file}: missing catalog URL /${c.id}`);
    }
  }
});

test('the Hebrew focus section follows changes to exam dates and availability', () => {
  const prices = JSON.parse(read('prices.json'));
  const updated = structuredClone(tracks);
  updated.find((t) => t.id === 'obgyn').exam.date = '2027-06-09';
  updated.find((t) => t.id === 'pediatrics').status = 'soon';
  delete updated.find((t) => t.id === 'anesthesia').exam.date;
  for (const file of ['llms.txt', 'llms-full.txt']) {
    const text = read(file);
    assert.equal(renderFocusTracks(text, tracks, prices), text, file);
    const rendered = renderFocusTracks(text, updated, prices);
    const section = rendered.split('### חבילות מיקוד פתוחות ומועדי שלב א׳')[1].split('### קישורים רשמיים')[0];
    assert.match(section, /בחינה 09\.06\.2027[^\n]*\/obgyn/);
    assert.match(section, /מועד הבחינה טרם פורסם[^\n]*\/anesthesia/);
    assert.doesNotMatch(section, /\/pediatrics|\/orthopedics/);
    assert.doesNotMatch(rendered, /כל ההכנות פתוחות/);
  }
});

test('/connect and /en/connect carry valid WebPage + BreadcrumbList JSON-LD and Open Graph tags', () => {
  for (const [file, url, lang, homeUrl] of [
    ['connect.html', 'https://meduxa.ai/connect', 'he', 'https://meduxa.ai/'],
    ['en/connect.html', 'https://meduxa.ai/en/connect', 'en', 'https://meduxa.ai/en'],
  ]) {
    const html = read(file);
    assert.ok(html.includes(`<meta property="og:url" content="${url}" />`), file);
    assert.ok(html.includes('<meta property="og:image:width" content="1200" />'), file);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(blocks.map((b) => b['@type']), ['WebPage', 'BreadcrumbList'], file);
    assert.equal(blocks[0].url, url, file);
    assert.equal(blocks[0].inLanguage, lang, file);
    assert.deepEqual(blocks[1].itemListElement.map((i) => i.item), [homeUrl, url], file);
  }
});

test('every specialty page cross-links to every other live track and /#tracks', () => {
  const live = tracks.filter((t) => t.status === 'live');
  for (const t of tracks) {
    const html = read(`${t.href.slice(1)}.html`);
    const m = html.match(/<section class="other-tracks"[\s\S]*?<\/section>/);
    assert.ok(m, `${t.id}: missing .other-tracks section`);
    const band = m[0];
    assert.ok(!band.includes(`href="${t.href}"`), `${t.id}: .other-tracks must not link to itself`);
    for (const peer of live) {
      if (peer.id === t.id) continue;
      assert.ok(band.includes(`href="${peer.href}"`), `${t.id}: missing cross-link to live peer ${peer.id}`);
    }
    assert.ok(band.includes('href="/#tracks"'), `${t.id}: missing /#tracks link`);
  }
});
