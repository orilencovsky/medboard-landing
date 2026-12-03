// Generate public AI summaries from the same catalog used by the site.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const origin = 'https://meduxa.ai';
export function render(tracks, sourcePaths = {}) {
  if (!Array.isArray(tracks)) throw new Error('tracks must be an array');
  const seen = new Set();
  for (const t of tracks) {
    if (!['live','soon'].includes(t.status) || !/^\/[a-z0-9-]+$/.test(t.href) || seen.has(t.href) || !t.en?.name || !t.en?.stage || !t.he?.name) throw new Error(`Invalid track: ${t.id}`);
    seen.add(t.href);
  }
  const lines = status => tracks.filter(t => t.status === status).map(t => {
    const sourcePath = sourcePaths[t.id];
    if (sourcePath && !/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(sourcePath)) throw new Error(`Invalid sources path: ${t.id}`);
    const details = [t.exam?.date && `Exam date: ${t.exam.date}${t.exam.nameHe ? ` — ${t.exam.nameHe}` : ''} (verify with the IMA)`, sourcePath && `[Sources page](${origin}${sourcePath})`, t.sources?.length && `Sources: ${t.sources.map(s => s.title).join('; ')}`].filter(Boolean);
    return `- [${t.en.name} — ${t.en.stage} (${t.he.name})](${origin}${t.href})${details.length ? ' — ' + details.join(' | ') : ''}`;
  }).join('\n');
  const intro = '# MeduXa.ai\n\n> MeduXa is a medical education platform for Israeli medical residency and subspecialty board exam preparation.\n\n';
  const footer = '\n\n## Key Pages\n- [Hebrew homepage](https://meduxa.ai/)\n- [English homepage](https://meduxa.ai/en)\n- [Exam dates and syllabi](https://meduxa.ai/exams)\n- [MeduXa Connect](https://meduxa.ai/connect)\n\nFor access and current terms, consult each study track page. Exam dates should be confirmed with the Israeli Medical Association.\n';
  return {
    'llms.txt': intro + '## Live Study Tracks (Open Now)\n' + lines('live') + '\n\n## Upcoming Study Tracks (Early-Access Waitlist)\n' + lines('soon') + footer + '\n[Full AI context](https://meduxa.ai/llms-full.txt)\n',
    'llms-full.txt': intro + '## Study Tracks & Sources\n\n### Live Tracks (Open Now)\n' + lines('live') + '\n\n### Upcoming Tracks (Waitlist Open)\n' + lines('soon') + '\n\n## Frequently Asked Questions (FAQ)\n- **Where can I find exam dates?** See [exam dates](https://meduxa.ai/exams) and confirm with the Israeli Medical Association.\n- **How do I access a study pack?** See the relevant track page for access and terms.\n- **How can I connect an AI assistant?** See [MeduXa Connect](https://meduxa.ai/connect).\n' + footer
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tracks = JSON.parse(readFileSync(new URL('tracks.json', root), 'utf8')).tracks;
  const sourcePaths = Object.fromEntries(tracks.map(t => {
    try { return [t.id, JSON.parse(readFileSync(new URL(`specialties/${t.id}.json`, root), 'utf8')).sourcesHref]; }
    catch (error) { if (error.code === 'ENOENT') return [t.id, undefined]; throw error; }
  }));
  const output = render(tracks, sourcePaths);
  let drift = false;
  for (const [file, content] of Object.entries(output)) {
    const path = new URL(file, root);
    if (process.argv.includes('--check')) {
      if (readFileSync(path, 'utf8') !== content) { console.error(`DRIFT ${file}`); drift = true; }
      else console.log(`ok ${file}`);
    } else { writeFileSync(path, content); console.log(`wrote ${file}`); }
  }
  if (drift) process.exitCode = 1;
}
