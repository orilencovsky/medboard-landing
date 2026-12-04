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
  assert.match(read('academy.css'),/prefers-reduced-motion/);
});
test('expanded learning and wellbeing guides remain discoverable and source-backed',()=>{
  const guide=read('academy/study-plan.html'), wellbeing=read('academy/wellbeing.html'), hub=read('academy.html');
  for(const text of ['מעדיפים לקרוא','ממוקד שאלות','מאוזן','High Yield','שליפה','חזרה']) assert.ok(guide.includes(text), text);
  assert.ok(hub.includes('href="/academy/wellbeing"'));
  assert.ok(guide.includes('href="/academy/wellbeing"'));
  for(const url of ['https://www.who.int/europe/news-room/fact-sheets/item/physical-activity','https://www.cdc.gov/sleep/about/']) assert.ok(wellbeing.includes(url),url);
  for (const range of ['18–60','150–300','75–150']) assert.ok(wellbeing.includes(`<bdi dir="ltr">${range}</bdi>`),range);
  for(const text of ['פעילות גופנית','שינה','תורנות']) assert.ok(wellbeing.includes(text),text);
  for(const value of ['lang="he"','dir="rtl"','src="/consent.js"','src="/attribution.js"','href="/accessibility"','href="https://meduxa.ai/academy/wellbeing"']) assert.ok(wellbeing.includes(value),value);
  assert.ok(read('sitemap.xml').includes('<loc>https://meduxa.ai/academy/wellbeing</loc>'));
});
test('sample weekly schedule includes duties, rest, review and movement',()=>{
 const text=read('academy/study-plan.html');
 assert.match(text,/דוגמה לשבוע במהלך העבודה/);
 const block=text.match(/<div class="week-plan">([\s\S]*?)<\/div>/)?.[1];
 assert.ok(block);
 const headers=[...block.matchAll(/<h3>(.*?)<\/h3>/g)].map(m=>m[1]);
 assert.deepEqual(headers,['יום א׳','יום ב׳ · תורנות','יום ג׳ · התאוששות','יום ד׳','יום ה׳','יום ו׳','יום שבת']);
 for (const term of ['תורנות','התאוששות','חזרה','פעילות גופנית']) assert.ok(block.includes(term),term);
 assert.match(block,/<bdi dir="ltr">19:00–20:00<\/bdi>/);
});
test('study guide gives concrete specialty topics and distinct preparation phases',()=>{
 const text=read('academy/study-plan.html');
 for(const term of ['רפואה פנימית','נפרולוגיה','אי־ספיקת לב','סוכרת','פגיעה כלייתית חריפה','הפרעות נתרן','דיאליזה','כמה חודשים לפני','חודש לפני','שבוע לפני','יום לפני']) assert.ok(text.includes(term),term);
 for(const href of ['https://www.ima.org.il/Internship/Syllabus.aspx?SpId=1','https://www.ima.org.il/Internship/Syllabus.aspx?SpId=3']) assert.ok(text.includes(`href="${href}"`),href);
});
test('personal study method preserves the author’s stated sequence',()=>{
 const text=read('academy/study-plan.html');
 const block=text.match(/<section class="personal-method"[\s\S]*?<\/section>/)?.[0];
 assert.ok(block);
 const steps=['קרדיולוגיה','זיהומיות','קריאה מעמיקה','שאלות כבר מההתחלה','מעבר שני','סיכומים','נקודות החלשות','סימולציות מלאות'];
 let previous=-1;
 for(const part of steps) { const current=block.indexOf(part); assert.ok(current>previous,part); previous=current; }
 assert.ok(text.includes('href="#personal-method"'));
});
test('overall example provides four accessible calendar tables covering sixteen weeks',()=>{
 const text=read('academy/study-plan.html');
 const block=text.match(/<section class="overall-plan"[\s\S]*?<\/section>/)?.[0];
 assert.ok(block);
 assert.equal((block.match(/<table class="plan-calendar">/g)||[]).length,4);
 const weeks=[...block.matchAll(/scope="row">שבוע <bdi dir="ltr">(\d+)<\/bdi>/g)].map(m=>Number(m[1]));
 assert.deepEqual(weeks,Array.from({length:16},(_,i)=>i+1));
 assert.ok(block.includes("קרדיולוגיה + שאלות"));
 for (const value of ['קרדיולוגיה','זיהומיות','מעבר שני','חולשות','סימולציה','תורנות','התאוששות']) assert.ok(block.includes(value),value);
 assert.ok(text.includes('href="#overall-plan"'));
});
test('calendar gives concrete learning subtopics and simulation follow-up',()=>{
 const block=read('academy/study-plan.html').match(/<section class="overall-plan"[\s\S]*?<\/section>/)?.[0];
 assert.ok(block);
 assert.ok((block.match(/class="cal-detail"/g)||[]).length>=48);
 for(const part of ['פרפור פרוזדורים','דלקת ריאות','נוגדי חיידקים','סוכרת','פגיעה כלייתית חריפה','הפרעות נתרן','ניהול זמן','ניחושים']) assert.ok(block.includes(part),part);
});
test('the final month illustrates dedicated study leave and realistic simulation review',()=>{
 const text=read('academy/study-plan.html');
 const month=text.match(/<div class="calendar-block"><h3>חודש רביעי[\s\S]*?<\/table><\/div><\/div>/)?.[0];
 assert.ok(month);
 assert.match(month,/חופשת לימודים/);
 assert.doesNotMatch(month,/תורנות|התאוששות אחרי תורנות/);
 assert.ok((month.match(/סימולציה מלאה/g)||[]).length>=3);
 assert.match(month,/תחקור/);
 assert.match(month,/יום לפני הבחינה/);
 assert.match(month,/יום הבחינה/);
 assert.match(text,/דוגמה לשבוע במהלך העבודה/);
 assert.match(text,/חופשת לימודים.*לדוגמה|לדוגמה.*חופשת לימודים/);
});
test('calendar demonstrates broad internal-medicine study with reading and question targets',()=>{
 const text=read('academy/study-plan.html');
 const block=text.match(/<section class="overall-plan"[\s\S]*?<\/section>/)?.[0];
 for(const subject of ['קרדיולוגיה','זיהומיות','נפרולוגיה','ריאות','המטולוגיה','ראומטולוגיה','אנדוקרינולוגיה','אונקולוגיה','רפואת חירום','גסטרואנטרולוגיה','אימונולוגיה']) assert.ok(block.includes(subject),subject);
 assert.match(block,/נתוני הדגמה/);
 assert.match(block,/10 שאלות/);
 assert.match(block,/20 שאלות/);
 assert.match(block,/קריאה מעמיקה/);
 assert.match(block,/מעבר שני/);
});
test('guides connect study advice to MeduXa features without claiming personal product use',()=>{
 const guide=read('academy/study-plan.html');
 for(const term of ['לוח הלמידה של MeduXa','מורה ה־AI','מפת החום','מצב בחינה','הסבר לשאלה']) assert.ok(guide.includes(term),term);
 assert.ok(read('academy/wellbeing.html').includes('לוח הלמידה של MeduXa'));
 assert.ok(guide.includes('זמינות הכלים והתכנים משתנה בין מסלולים'));
});
test('smart planner is described distinctly from the illustrative calendar',()=>{
 const guide=read('academy/study-plan.html');
 assert.match(guide,/בונה לוח הזמנים החכם/);
 for (const term of ['מועד הבחינה','שעות הלימוד','תקופות','ימי מנוחה','מעדיפים לקרוא','ממוקד שאלות','מאוזן']) assert.ok(guide.includes(term),term);
 assert.match(guide,/אינה תוכנית שנוצרה בחשבון|אינם תוכנית שנוצרה בחשבון/);
 assert.match(guide,/href="#smart-planner"/);
});
