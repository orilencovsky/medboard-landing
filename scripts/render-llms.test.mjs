import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './render-llms.mjs';

const track = { id:'x', status:'live', href:'/x', he:{name:'בדיקה'}, en:{name:'Test',stage:'Stage A'}, exam:{date:'2027-06-14'}, sources:[{title:'Source one'}] };
test('summaries follow catalog changes without inventing missing dates or sources', () => {
  const a = render([track]);
  for (const text of Object.values(a)) {
    assert.match(text, /https:\/\/meduxa.ai\/x/);
    assert.match(text, /2027-06-14/);
    assert.match(text, /Source one/);
  }
  const b = render([{...track,status:'soon',exam:{},sources:[]}]);
  for (const text of Object.values(b)) {
    assert.doesNotMatch(text, /2027-06-14|Source one/);
    assert.ok(text.indexOf('https://meduxa.ai/x') > text.indexOf('Upcoming'));
  }
});
test('invalid status or unsafe path fails closed', () => {
  assert.throws(() => render([{...track,status:'unknown'}]));
  assert.throws(() => render([{...track,href:'https://app.meduxa.ai/private'}]));
});
