#!/usr/bin/env node
// Refreshes the Hebrew focus-track section in both llms files. The remaining
// editorial copy stays in the files. --check detects stale generated output.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchPrice } from './render-prices.mjs';

const FOCUS_TRACKS = ['obgyn', 'pediatrics', 'family-medicine', 'geriatrics', 'psychiatry', 'anesthesia'];
const FILES = ['llms.txt', 'llms-full.txt'];
const HEADING = '### חבילות מיקוד פתוחות ומועדי שלב א׳';
const SECTION = /(^### חבילות מיקוד פתוחות ומועדי שלב א׳\n)[\s\S]*?(?=^### קישורים רשמיים$)/m;
const dateText = (iso) => iso.split('-').reverse().join('.');

export function renderFocusTracks(text, tracks, prices) {
  if (!SECTION.test(text)) throw new Error(`Missing section: ${HEADING}`);
  const { percent, lastDate } = prices.launch;
  const rows = [];
  for (const id of FOCUS_TRACKS) {
    const track = tracks.find((item) => item.id === id);
    if (!track) throw new Error(`Missing focus track: ${id}`);
    if (track.status !== 'live') continue;
    const spec = prices.specialties.find((item) => item.id === id);
    const level = prices.levels[spec?.level];
    if (!level) throw new Error(`Missing focus-track prices: ${id}`);
    const exam = track.exam.date ? `בחינה ${dateText(track.exam.date)}` : 'מועד הבחינה טרם פורסם';
    const amounts = [level.basic[0], level.premium[0]].map((amount) => `${launchPrice(amount, percent)}₪`);
    rows.push(`- ${track.he.name} — ${exam} — ${amounts.join(' / ')}: https://meduxa.ai${track.href}`);
  }
  const note = `מחירי השקה עד ${dateText(lastDate)} (${percent}% פחות מהמחיר הרגיל) לקנייה יותר מ־90 יום לפני הבחינה (מומחים / מצטיינים).`;
  return text.replace(SECTION, (_, heading) => [heading.trimEnd(), '', note, ...rows, '', ''].join('\n'));
}

function main() {
  const path = (name) => new URL(`../${name}`, import.meta.url);
  const read = (name) => readFileSync(path(name), 'utf8');
  const { tracks } = JSON.parse(read('tracks.json'));
  const prices = JSON.parse(read('prices.json'));
  for (const file of FILES) {
    const before = read(file);
    const after = renderFocusTracks(before, tracks, prices);
    if (before === after) {
      console.log(`ok       ${file}`);
    } else if (process.argv.includes('--check')) {
      console.error(`DRIFT    ${file} (run: node scripts/render-llms.mjs)`);
      process.exitCode = 1;
    } else {
      writeFileSync(path(file), after);
      console.log(`written  ${file}`);
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
