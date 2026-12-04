// Guards the IndexNow verification key file and payload builder.
// Run: node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDEXNOW_KEY, HOST, KEY_LOCATION, buildPayload } from './submit-indexnow.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');

test('IndexNow key file exists, is 32-char hex, and is not excluded from Vercel deploy', () => {
  assert.match(INDEXNOW_KEY, /^[0-9a-f]{32}$/);
  assert.equal(read(`${INDEXNOW_KEY}.txt`).trim(), INDEXNOW_KEY);
  const vercelIgnore = read('.vercelignore');
  assert.doesNotMatch(vercelIgnore, new RegExp(INDEXNOW_KEY));
  assert.doesNotMatch(vercelIgnore, /^\*\.txt$/m);
});

test('IndexNow payload includes every sitemap.xml URL for meduxa.ai', () => {
  const payload = buildPayload();
  assert.equal(payload.host, HOST);
  assert.equal(payload.key, INDEXNOW_KEY);
  assert.equal(payload.keyLocation, KEY_LOCATION);
  assert.ok(payload.urlList.length >= 29);
  assert.ok(payload.urlList.includes('https://meduxa.ai/'));
  assert.ok(payload.urlList.includes('https://meduxa.ai/orthopedics/sources'));
  assert.ok(payload.urlList.every((u) => u.startsWith('https://meduxa.ai/')));
});
