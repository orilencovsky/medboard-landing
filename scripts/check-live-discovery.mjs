// Read-only production smoke test. Results depend on the network vantage point.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const origin = 'https://meduxa.ai';
const agents = ['Googlebot','bingbot','OAI-SearchBot','ChatGPT-User','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User'];
const paths = ['/en','/robots.txt','/sitemap.xml','/llms.txt','/llms-full.txt','/nephrology','/family-medicine','/pediatrics','/cardiology','/geriatrics','/obgyn','/psychiatry','/anesthesia','/orthopedics','/exams','/connect', ...['nephrology','family-medicine','pediatrics','cardiology','geriatrics','obgyn','psychiatry','anesthesia'].map(id=>`/${id}/sources`)];
const blocked = /(?:^|[\s,:;])(?:noindex|none)(?:$|[\s,;])/i;
export function validateResponse(path, {status,headers,body}) {
  assert.equal(status, 200, 'unexpected HTTP status');
  assert.doesNotMatch(headers.get('x-robots-tag') || '', blocked, 'noindex header');
  const type = headers.get('content-type') || '';
  if (path === '/robots.txt') {
    assert.match(type,/text\/plain/i); assert.match(body,/^user-agent:\s*\*/im); assert.match(body,/^sitemap:\s*https:\/\/meduxa\.ai\/sitemap\.xml\s*$/im);
  } else if (path === '/sitemap.xml') {
    assert.match(type,/(?:xml|text\/plain)/i); assert.match(body,/<urlset\b/i); assert.match(body,/<loc>https:\/\/meduxa\.ai\//i);
  } else if (path.startsWith('/llms')) {
    assert.match(type,/text\/plain/i); assert.match(body,/# MeduXa/i); assert.match(body,/Study Tracks/i);
    if(path==='/llms-full.txt') assert.match(body,/Frequently Asked Questions/i);
  } else {
    assert.match(type,/text\/html/i); assert.match(body,/<html\b/i); assert.match(body,/<title[^>]*>[^<]*MeduXa/i);
    const tags = body.match(/<meta\b[^>]*>/gi) || [];
    for (const tag of tags) {
      const attrs = Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map(m=>[m[1].toLowerCase(),m[2]]));
      if (/^(?:robots|googlebot|bingbot)$/i.test(attrs.name || '')) assert.doesNotMatch(attrs.content || '',blocked,'noindex meta');
    }
    if (path === '/') assert.match(body,/<html\b[^>]*lang=["']he["']/i);
    assert.match(body, /<link\b[^>]*rel=["']canonical["'][^>]*href=["']https:\/\/meduxa\.ai\//i, 'canonical missing');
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
