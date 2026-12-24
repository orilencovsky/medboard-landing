import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { renderPage } from './render-specialties.mjs';
import { render } from './render-tracks.mjs';
import { renderExams } from './render-exams.mjs';
const read = p => readFileSync(new URL('../'+p, import.meta.url),'utf8');
const data = JSON.parse(read('tracks.json'));
const cardio = data.tracks.find(t=>t.id==='cardiology');
const page = renderPage(read('specialty.template.html'),JSON.parse(read('specialties/cardiology.json')),cardio);
const exams = renderExams(read('exams.template.html'),data);
const sources = read('cardiology/sources.html');
const served = s => s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
test('cardio and sources serve neutral named dates for both sittings without JS',()=>{
  for(const p of [page,sources]) {
    for(const sitting of [cardio.exam,cardio.partB]) {
      assert.match(served(p),new RegExp('data-published-sitting="'+sitting.date+'"[^>]*>[^<]*מועד שפורסם[^<]*'+sitting.nameHe));
      assert.ok(p.includes('datetime="'+sitting.date+'"'));
    }
    assert.ok(!p.includes('data-exam-date="'+cardio.exam.date+'"'));
  }
});
test('each published sitting is updated independently across Israeli midnight',()=>{
  const script = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('querySelectorAll(\'[data-published-sitting]\')'));
  assert.ok(script,'missing independent sitting script');
  for(const [now,a,b] of [
    ['2026-12-14T10:00:00Z','· מחר','· בעוד 2 ימים'],
    ['2026-12-15T10:00:00Z','· הבחינה היום','· מחר'],
    ['2026-12-15T22:00:00Z','· המועד חלף','· הבחינה היום'],
    ['2026-12-16T22:00:00Z','· המועד חלף','· המועד חלף'],
  ]) {
    const rows=[cardio.exam,cardio.partB].map(s=>({getAttribute:()=>s.date, status:{hidden:true,textContent:''},querySelector(){return this.status}}));
    const ctx=vm.createContext({document:{querySelectorAll:()=>rows}});
    vm.runInContext(`Date = class extends Date {constructor(...a){super(...(a.length?a:[${JSON.stringify(now)}]));}};`,ctx);
    vm.runInContext(script,ctx);
    assert.deepEqual(rows.map(r=>[r.status.textContent,r.status.hidden]),[[a,false],[b,false]]);
  }
});
test('exam hub no-JS fallback is neutral and does not call expired date next',()=>{
  const box=served(exams).match(/<div class="next-exam[^>]*>[\s\S]*?<\/div>/)[0];
  assert.match(box,/מועד שפורסם בלוח הר״י/);
  assert.doesNotMatch(box,/הבחינה הקרובה/);
});
test('homepage card separates invitation-only app from open sample in both locales',()=>{
  for(const [loc,file,action,sample] of [['he','index.html','כניסה או הצטרפות עם קוד','שאלה לדוגמה ללא הרשמה'],['en','en/index.html','Sign in or join with a code','Sample question (Hebrew, no sign-up)']]) {
    const out=render(data,read(file),loc,'test');
    const card=out.match(/<article class="track track--live" id="track-cardiology">[\s\S]*?<\/article>/)[0];
    assert.ok(card.includes(action)); assert.ok(card.includes(sample));
    assert.match(card,/href="\/cardiology#q-title"/);
    assert.match(card,/href="https:\/\/app\.meduxa\.ai\/\?signup=1[^"]*bundle=cardio"/);
  }
});
