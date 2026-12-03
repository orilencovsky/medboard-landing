import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateResponse } from './check-live-discovery.mjs';
const ok=(type,body)=>({status:200,headers:new Headers({'content-type':type}),body});
test('rejects generic responses, robots directives and reordered meta tags',()=>{
  assert.throws(()=>validateResponse('/',ok('text/plain','temporary fallback')));
  assert.throws(()=>validateResponse('/',ok('text/html','<html lang="he"><meta content="none" name="robots"></html>')));
  assert.throws(()=>validateResponse('/',ok('text/html','<html lang="he"><meta content="noindex" name="googlebot"></html>')));
  assert.throws(()=>validateResponse('/robots.txt',ok('text/plain','temporary fallback')));
  assert.throws(()=>validateResponse('/sitemap.xml',ok('text/html','<html></html>')));
});
