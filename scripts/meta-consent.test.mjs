import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../consent.js', import.meta.url), 'utf8');
function setup({ pixel='123456789012345', analytics='denied', marketing=null, failStorage=false, hostname='meduxa.ai', page='home' } = {}) {
  let failWrites = false;
  const values = new Map([['mx_analytics_consent', analytics]]);
  if (marketing) values.set('mx_marketing_consent', marketing);
  const scripts=[], nodes=[];
  function el(tag) { return {tag, style:{}, children:[], attributes:{}, parentNode:null, setAttribute(k,v){this.attributes[k]=v}, querySelector(){return null}, appendChild(c){c.parentNode=this; this.children.push(c); return c}, removeChild(c){this.children=this.children.filter(x=>x!==c);c.parentNode=null}, addEventListener(k,fn){this[k]=fn}}; }
  const head=el('head');head.appendChild=function(e){scripts.push(e.src);return e};
  const body=el('body');body.appendChild=function(e){nodes.push(e); e.parentNode=this;return e};body.removeChild=function(e){e.parentNode=null};
  const document={getElementById(){return null},documentElement:{lang:'he',getAttribute(){return page}},head,body,createElement:el,createTextNode(text){return {textContent:text}},getElementsByTagName(){return [{parentNode:{insertBefore(e){scripts.push(e.src)}}}]},addEventListener(){}};
  const window={localStorage:{getItem(k){if(failStorage)throw Error();return values.get(k)||null},setItem(k,v){if(failStorage || failWrites)throw Error();values.set(k,v)}},matchMedia(){return {matches:false}},addEventListener(){},removeEventListener(){},location:{hostname,reload(){window.reloads++}},reloads:0};
  runInNewContext(source.replace("var META_PIXEL_ID = '';", `var META_PIXEL_ID = '${pixel}';`),{window,document});
  const banner=()=>nodes.findLast(n=>n.parentNode && n.attributes['aria-label']==='הסכמה למדידת פרסום');
  return {window,values,scripts,banner, failWrites(v){failWrites=v}};
}
test('disabled configuration or absent advertising consent never loads Meta',()=>{
 for(const state of [{pixel:''},{marketing:null},{marketing:'denied'},{marketing:'granted',failStorage:true}]) {
  const p=setup(state); assert.equal(p.scripts.some(x=>/facebook/.test(x||'')),false);
 }
});
test('advertising consent is independent of existing analytics consent',()=>{
 const p=setup({analytics:'granted'});
 assert.ok(p.banner()); assert.equal(p.scripts.some(x=>/facebook/.test(x||'')),false);
 const row=p.banner().children[1]; row.children[0].click();
 assert.equal(p.values.get('mx_marketing_consent'),'granted');
 assert.equal(p.scripts.filter(x=>/connect\.facebook\.net/.test(x||'')).length,1);
});
test('reject and revocation stop Meta on future page loads',()=>{
 let p=setup();p.banner().children[1].children[1].click();assert.equal(p.values.get('mx_marketing_consent'),'denied');
 p=setup({marketing:'granted'});assert.equal(p.scripts.filter(x=>/facebook/.test(x||'')).length,1);
 p.window.mxConsent.openMarketing();p.banner().children[1].children[1].click();assert.equal(p.window.reloads,1);
});

test('stored marketing grant works independently of an undecided analytics choice',()=>{
 const p=setup({analytics:null,marketing:'granted'});
 assert.equal(p.scripts.filter(x=>/connect\.facebook\.net/.test(x||'')).length,1);
});
test('preview hosts and missing pages never send pageviews',()=>{
 for(const params of [{hostname:'preview.vercel.app'}, {page:'not-found'}]) {
  const p=setup({...params,marketing:'granted'});
  assert.equal(p.scripts.some(x=>/facebook/.test(x||'')),false);
 }
});
test('failed denial does not silently close the choice and regrant reloads safely',()=>{
 const p=setup({marketing:'granted'});
 p.window.mxConsent.openMarketing(); p.failWrites(true); p.banner().children[1].children[1].click();
 assert.ok(p.banner()); assert.equal(p.values.get('mx_marketing_consent'),'granted');
 p.failWrites(false); p.banner().children[1].children[0].click();
 assert.equal(p.window.reloads,1); assert.equal(p.scripts.filter(x=>/facebook/.test(x||'')).length,1);
});
