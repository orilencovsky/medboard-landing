import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateResponse } from './check-live-discovery.mjs';
const ok=(type,body)=>({status:200,headers:new Headers({'content-type':type}),body});
const page=(path,meta='')=>ok('text/html',`<html lang="${path==='/en'?'en':'he'}"><head><title>MeduXa</title><link href="https://meduxa.ai${path}" rel="canonical">${meta}</head><body><h1>MeduXa</h1></body></html>`);
test('rejects fallback, wrong URL and locale',()=>{
  assert.throws(()=>validateResponse('/',ok('text/plain','temporary fallback')));
  assert.throws(()=>validateResponse('/en',page('/')));
  assert.throws(()=>validateResponse('/cardiology/sources',page('/')));
  assert.doesNotThrow(()=>validateResponse('/en',page('/en')));
  assert.throws(()=>validateResponse('/',ok('text/html',page('/').body.replace('MeduXa</title>', '</title>'))));
  assert.throws(()=>validateResponse('/',ok('text/html',page('/').body.replace('<h1>MeduXa</h1>', '<h1></h1>'))));
  assert.throws(()=>validateResponse('/',ok('text/html',page('/').body.replace('MeduXa</title>', 'Service unavailable</title>'))));
  assert.throws(()=>validateResponse('/',ok('text/html','<html lang=he><head><title>MeduXa</title><!-- <link rel=canonical href=https://meduxa.ai/> --></head></html>')));
  assert.throws(()=>validateResponse('/',page('/','<link rel=canonical href=https://example.com/>')));

});
test('detects noindex directives regardless of attribute order',()=>{
  for(const meta of ['<meta content="none" name="robots">','<meta name="robots" content="noindex">','<meta content="noindex" name="googlebot">','<meta name=robots content=noindex>']) assert.throws(()=>validateResponse('/',page('/',meta)),/noindex meta/);
});
test('robots and sitemap reject inaccessible or malformed responses',()=>{
  assert.throws(()=>validateResponse('/robots.txt',ok('text/plain','User-agent: *\nDisallow: /\nSitemap: https://meduxa.ai/sitemap.xml')));
  assert.throws(()=>validateResponse('/sitemap.xml',ok('application/xml','<urlset><url><loc>https://meduxa.ai/')));
  assert.throws(()=>validateResponse('/sitemap.xml',ok('application/xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://meduxa.ai/</loc></url></urlset>')));
  assert.throws(()=>validateResponse('/sitemap.xml',ok('application/xml','<urlset><url><loc>https://app.meduxa.ai/</loc></url></urlset>')));
  assert.throws(()=>validateResponse('/llms.txt',ok('text/plain','# MeduXa\n## Study Tracks\n## Frequently Asked Questions')));
});
