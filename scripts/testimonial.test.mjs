// Dr. Dvir Shalem approved this exact wording and being named: do not edit it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const QUOTE = '"התכוננתי עם מדוקסה לשלב א׳ ולשלב ב׳ בקרדיולוגיה, ועברתי את שניהם. מה שהכי עזר לי הוא השילוב של הספרייה עם מאגר השאלות, שמעודכן לפי המאמרים החדשים ביותר. אני ממליץ על מדוקסה לכל מתמחה שמתכונן לבחינות."';
const BY = 'ד״ר דביר שלם, קרדיולוג';

test('cardiology shows the approved testimonial verbatim, once', () => {
  const html = read('cardiology.html').replace(/&quot;/g, '"');
  assert.equal(html.split(`<blockquote><p>${QUOTE}</p></blockquote>`).length, 2);
  assert.equal(html.split(`<figcaption>${BY}</figcaption>`).length, 2);
});

test('a page without a testimonial has no testimonial section', () => {
  assert.doesNotMatch(read('nephrology.html'), /testimonial/);
});
