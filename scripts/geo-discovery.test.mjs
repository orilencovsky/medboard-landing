// Public discovery contract: keep AI-readable summaries aligned with the public catalog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const tracks = JSON.parse(read('tracks.json')).tracks;
const sitemap = read('sitemap.xml');
const origin = 'https://meduxa.ai';
const sections = [
  ['llms.txt','## Live Study Tracks (Open Now)','## Upcoming Study Tracks (Early-Access Waitlist)','## Key Pages'],
  ['llms-full.txt','### Live Tracks (Open Now)','### Upcoming Tracks (Waitlist Open)','## Frequently Asked Questions (FAQ)']
];
for (const [file,live,soon,end] of sections) {
  test(file+' matches public track availability and links',()=>{
    const text=read(file);
    const a=text.indexOf(live), b=text.indexOf(soon), c=text.indexOf(end);
    assert.ok(a>=0 && b>a && c>b,'missing catalog section');
    const blocks={live:text.slice(a,b),soon:text.slice(b,c)};
    for (const [status, block] of Object.entries(blocks)) {
      const links = [...block.matchAll(/\]\((https:\/\/meduxa\.ai\/[^)]+)\)/g)].map(m=>m[1]).filter(url=>!url.endsWith('/sources'));
      assert.deepEqual(links.sort(), tracks.filter(t=>t.status===status).map(t=>origin+t.href).sort(), 'catalog links must match exactly');
    }
    for(const track of tracks){
      assert.ok(Object.hasOwn(blocks,track.status),'unknown status '+track.id);
      const url=origin+track.href;
      const other=track.status==='live'?'soon':'live';
      const contains=(s)=>s.split(/\s|[()|]/).includes(url);
      assert.ok(contains(blocks[track.status]),track.id+' missing from '+track.status);
      assert.ok(!contains(blocks[other]),track.id+' appears in wrong status');
      assert.ok(sitemap.includes('<loc>'+url+'</loc>'),track.id+' missing sitemap');
    }
  });
}
test('public sitemap excludes product app and points to existing pages',()=>{
  for(const [,url] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)){
    const parsed=new URL(url);
    assert.equal(parsed.origin,origin);
    assert.doesNotMatch(parsed.pathname, /(?:template|^\/404(?:\.html)?$)/i);
    const path=parsed.pathname.replace(/^\//,'');
    const options=path?[path+'.html',path+'/index.html']:['index.html'];
    assert.ok(options.some(p=>existsSync(new URL('../'+p,import.meta.url))),url);
  }
});
test('public robots advertises sitemap and permits discovery',()=>{
  const robots=read('robots.txt');
  assert.match(robots,/^Sitemap:\s*https:\/\/meduxa\.ai\/sitemap\.xml\s*$/m);
  assert.match(robots,/^User-agent:\s*\*\s*\nAllow:\s*\/\s*$/m);
  assert.doesNotMatch(robots,/^Disallow:\s*\/\s*$/m);
  const rules = robots.split(/\r?\n/).map(s=>s.replace(/#.*/, '').trim()).filter(Boolean);
  assert.deepEqual(rules, ['User-agent: *','Allow: /','Sitemap: https://meduxa.ai/sitemap.xml']);
});
