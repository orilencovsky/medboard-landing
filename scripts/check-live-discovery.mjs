// Read-only production smoke test. Results depend on the network vantage point.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const origin = 'https://meduxa.ai';
const agents = ['Googlebot','bingbot','OAI-SearchBot','ChatGPT-User','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User'];
const paths = ['/en','/academy','/academy/study-plan','/academy/wellbeing','/robots.txt','/sitemap.xml','/llms.txt','/llms-full.txt','/nephrology','/family-medicine','/pediatrics','/cardiology','/geriatrics','/obgyn','/psychiatry','/anesthesia','/orthopedics','/exams','/connect', ...['nephrology','family-medicine','pediatrics','cardiology','geriatrics','obgyn','psychiatry','anesthesia'].map(id=>`/${id}/sources`)];
const blocked = /(?:^|[\s,:;])(?:noindex|none)(?:$|[\s,;])/i;
function parseDocument(path,body) {
  const sitemap=readFileSync(new URL('../sitemap.xml',import.meta.url),'utf8');
  const expected=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  const result=spawnSync('python3',[fileURLToPath(new URL('./validate-discovery-document.py',import.meta.url))],{input:JSON.stringify({path,body,expected}),encoding:'utf8'});
  assert.equal(result.status,0,(result.stderr||result.error?.message||'document parser failed').trim());
}
export function validateResponse(path, {status,headers,body}) {
  assert.equal(status, 200, 'unexpected HTTP status');
  assert.doesNotMatch(headers.get('x-robots-tag') || '', blocked, 'noindex header');
  const type = headers.get('content-type') || '';
  if (path === '/robots.txt') {
    assert.match(type,/text\/plain/i);
    const rules=body.split(/\r?\n/).map(line=>line.replace(/#.*/, '').trim()).filter(Boolean);
    assert.deepEqual(rules,['User-agent: *','Allow: /','Sitemap: https://meduxa.ai/sitemap.xml'], 'unexpected robots policy');
  } else if (path === '/sitemap.xml') {
    assert.match(type,/(?:xml|text\/plain)/i);
    parseDocument(path,body);
  } else if (path.startsWith('/llms')) {
    assert.match(type,/text\/plain/i); assert.match(body,/# MeduXa/i); assert.match(body,/Study Tracks/i);
    if(path==='/llms-full.txt') assert.match(body,/^### Live Tracks \(Open Now\)/m);
    else assert.match(body,/^## Live Study Tracks \(Open Now\)/m);
  } else {
    assert.match(type,/text\/html/i);
    parseDocument(path,body);
  }
}
async function main() {
  let failures=0;
  for(const [path,agent] of [...agents.map(a=>['/',a]),...paths.map(p=>[p,'OAI-SearchBot'])]) {
    try {
      const response=await fetch(origin+path,{headers:{'user-agent':agent},redirect:'manual',signal:AbortSignal.timeout(15000)});
      validateResponse(path,{status:response.status,headers:response.headers,body:await response.text()});
      console.log('OK',agent,path);
    } catch(e) {failures++;console.error('FAIL',agent,path,e.message);}
  }
  process.exitCode=failures?1:0;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
