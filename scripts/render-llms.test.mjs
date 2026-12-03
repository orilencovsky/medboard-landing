import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './render-llms.mjs';

const track = { id:'x', status:'live', href:'/x', he:{name:'בדיקה'}, en:{name:'Test',stage:'Stage A'}, exam:{date:'2027-06-14'}, sources:[{title:'Source one'}] };
test('summaries follow catalog changes without inventing missing dates or sources', () => {
  const a = render([track]);
  for (const text of Object.values(a)) {
    assert.match(text, /https:\/\/meduxa.ai\/x/);
    assert.match(text, /2027-06-14/);
    assert.match(text, /Source one/);
  }
  const b = render([{...track,status:'soon',exam:{},sources:[]}]);
  for (const text of Object.values(b)) {
    assert.doesNotMatch(text, /2027-06-14|Source one/);
    assert.ok(text.indexOf('https://meduxa.ai/x') > text.indexOf('Upcoming'));
  }
});
test('invalid status or unsafe path fails closed', () => {
  assert.throws(() => render([{...track,status:'unknown'}]));
  assert.throws(() => render([{...track,href:'https://app.meduxa.ai/private'}]));
});

test('exam labels preserve multipart detail and sources links come from specialty metadata', () => {
  const text = render([{...track,exam:{date:'2026-12-15',nameHe:'חלק א׳ (חלק ב׳ למחרת, 16.12.2026)'}}], {x:'/x/sources'});
  for (const output of Object.values(text)) {
    assert.match(output, /חלק ב׳ למחרת, 16\.12\.2026/);
    assert.match(output, /https:\/\/meduxa\.ai\/x\/sources/);
  }
  assert.match(text['llms.txt'], /https:\/\/meduxa\.ai\/llms-full\.txt/);
});

test('scheduled exam-date workflow regenerates summaries', async () => {
  const { readFileSync } = await import('node:fs');
  const workflow = readFileSync(new URL('../.github/workflows/ima-dates.yml', import.meta.url),'utf8');
  assert.match(workflow, /for r in [^\n]*render-llms/);
});

test('the normal catalog renderer updates both summaries after a status change', async () => {
  const { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const root = new URL('../', import.meta.url);
  const dir = mkdtempSync(join(tmpdir(), 'meduxa-llms-'));
  try {
    for (const file of ['scripts','specialties','tracks.json','index.html','en/index.html','llms.txt','llms-full.txt']) {
      cpSync(new URL(file, root), join(dir,file), {recursive:true});
    }
    const path=join(dir,'tracks.json');
    const data=JSON.parse(readFileSync(path,'utf8'));
    const changed=data.tracks.find(t=>t.status==='live');
    changed.status='soon';
    writeFileSync(path,JSON.stringify(data));
    const result=spawnSync(process.execPath,['scripts/render-tracks.mjs'],{cwd:dir,encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    for(const f of ['llms.txt','llms-full.txt']) {
      const body=readFileSync(join(dir,f),'utf8');
      const url=`https://meduxa.ai${changed.href}`;
      assert.ok(body.indexOf(url)>body.indexOf('Upcoming'));
    }
    for (const f of ['llms.txt','llms-full.txt']) {
      const target=join(dir,f);
      writeFileSync(target, 'stale summary');
      const checked=spawnSync(process.execPath,['scripts/render-llms.mjs','--check'],{cwd:dir,encoding:'utf8'});
      assert.equal(checked.status,1);
      assert.equal(readFileSync(target,'utf8'),'stale summary');
      assert.equal(spawnSync(process.execPath,['scripts/render-llms.mjs'],{cwd:dir}).status,0);
      assert.equal(spawnSync(process.execPath,['scripts/render-llms.mjs','--check'],{cwd:dir}).status,0);
    }
  } finally {rmSync(dir,{recursive:true,force:true});}
});
