#!/usr/bin/env node
// Submits all meduxa.ai sitemap URLs to IndexNow (Bing, ChatGPT Search, Yandex).
// Usage:
//   node scripts/submit-indexnow.mjs --dry-run
//   node scripts/submit-indexnow.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const INDEXNOW_KEY = '126a6007324a4b1cb83326f495208416';
export const HOST = 'meduxa.ai';
export const KEY_LOCATION = `https://${HOST}/${INDEXNOW_KEY}.txt`;
export const ENDPOINT = 'https://api.indexnow.org/indexnow';

export function buildPayload(read = (p) => readFileSync(join(root, p), 'utf8')) {
  const keyText = read(`${INDEXNOW_KEY}.txt`).trim();
  if (keyText !== INDEXNOW_KEY) {
    throw new Error(`Key file ${INDEXNOW_KEY}.txt does not match expected INDEXNOW_KEY`);
  }
  const sitemap = read('sitemap.xml');
  const urlList = [...sitemap.matchAll(/<loc>(https:\/\/meduxa\.ai[^<]*)<\/loc>/g)].map((m) => m[1]);
  if (!urlList.length) throw new Error('No meduxa.ai URLs found in sitemap.xml');
  return {
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList,
  };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const payload = buildPayload();
  if (dryRun) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error(`IndexNow failed: HTTP ${res.status}\n${body}`);
    process.exit(1);
  }
  console.log(`IndexNow accepted ${payload.urlList.length} URLs (HTTP ${res.status}).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
