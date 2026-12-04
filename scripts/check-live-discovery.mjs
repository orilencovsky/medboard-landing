// Opt-in production smoke test. Run from a network with public internet access.
// No credentials, writes, or authenticated product requests.
import assert from 'node:assert/strict';
const origin='https://meduxa.ai';
const agents=['Googlebot','bingbot','OAI-SearchBot','ChatGPT-User','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User'];
const paths=['/','/en','/robots.txt','/sitemap.xml','/llms.txt','/llms-full.txt','/nephrology','/family-medicine','/pediatrics','/cardiology','/geriatrics','/obgyn','/psychiatry','/anesthesia','/orthopedics','/exams','/connect'];
let failures=0;
for(const [path,agent] of [...agents.map(a=>['/',a]),...paths.map(p=>[p,'OAI-SearchBot'])]){
  try {
    const r=await fetch(origin+path,{headers:{'user-agent':agent},redirect:'manual',signal:AbortSignal.timeout(15000)});
    assert.equal(r.status,200,'unexpected HTTP status');
    assert.doesNotMatch(r.headers.get('x-robots-tag')||'',/noindex/i);
    const body=await r.text();
    assert.ok(body.trim().length>0,'empty body');
    if((r.headers.get('content-type')||'').includes('text/html')){
      assert.doesNotMatch(body,/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i);
      if(path==='/') assert.match(body,/<html\b[^>]*lang=["']he["']/i);
    }
    console.log('OK',agent,path);
  } catch(e){failures++;console.error('FAIL',agent,path,e.message);}
}
process.exitCode=failures?1:0;
