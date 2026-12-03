import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Academy pages are indexable Hebrew pages with canonical URLs in the sitemap',()=>{
  const map=read('sitemap.xml');
  for(const [file,path] of [['academy.html','/academy'],['academy/study-plan.html','/academy/study-plan']]){
    const html=read(file);
    assert.match(html,/<html[^>]*lang="he"[^>]*dir="rtl"/);
    assert.ok(html.includes(`rel="canonical" href="https://meduxa.ai${path}"`));
    assert.doesNotMatch(html,/<meta[^>]*name="robots"[^>]*noindex/i);
    assert.ok(map.includes(`<loc>https://meduxa.ai${path}</loc>`));
  }
});
test('Academy links to study guide, official exam information and specialty pages',()=>{
  const page=read('academy.html');
  for(const href of ['/academy/study-plan','/exams','/family-medicine','/pediatrics','/nephrology','/cardiology']) assert.ok(page.includes(`href="${href}"`),href);
  assert.ok(read('academy/study-plan.html').includes('pubmed.ncbi.nlm.nih.gov/37615780/'));
  assert.ok(existsSync(new URL('../academy.css',import.meta.url)));
});
test('both Academy pages expose official syllabi and required footer links',()=>{
  for(const file of ['academy.html','academy/study-plan.html']) {
    const html=read(file);
    for(const href of ['https://www.ima.org.il/Internship/Specializations.aspx','/privacy','/terms','/accessibility']) assert.ok(html.includes(`href="${href}"`),`${file}: ${href}`);
  }
});
test('Academy preserves shared consent, accessibility and catalog integration',()=>{
  const tracks=JSON.parse(read('tracks.json')).tracks;
  const hub=read('academy.html');
  const block=hub.match(/<div class="tracks">([\s\S]*?)<\/div>/)?.[1];
  assert.ok(block, 'specialty links section missing');
  const links=[...block.matchAll(/href="([^"]+)"/g)].map(m=>m[1]).sort();
  assert.deepEqual(links,tracks.map(t=>t.href).sort());
  for(const file of ['academy.html','academy/study-plan.html']) assert.ok(read(file).includes('src="/consent.js"'));
  assert.match(read('en/index.html'),/href="\/academy"[^>]*hreflang="he"/);
  assert.match(read('scripts/check-live-discovery.mjs'),/['"]\/academy['"]/);
  assert.match(read('scripts/check-live-discovery.mjs'),/['"]\/academy\/study-plan['"]/);
  assert.match(read('academy.css'),/prefers-reduced-motion/);
});
