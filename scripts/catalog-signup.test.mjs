import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

async function submit(choice, statuses, page = 'endocrinology') {
  const html = readFileSync(new URL(`../${page}.html`, import.meta.url), 'utf8');
  const start = html.indexOf('  // "Notify me" → Supabase');
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start);
  let listener;
  const msg = { textContent: '', className: '', lastChild: {} };
  const form = { parentNode: {}, style: {}, addEventListener: (_, cb) => { listener = cb; }, setAttribute() {}, removeAttribute() {} };
  const elements = { notifyForm: form, notifyEmail: { value: 'test@example.test' }, notifyConsent: { checked: true }, notifyExam: { value: choice }, notifySubmit: {}, notifyMsg: msg };
  const requests = [];
  const fetch = async (url, options) => { requests.push({ url, body: JSON.parse(options.body) }); const status = statuses[requests.length - 1] ?? 204; return { ok: status >= 200 && status < 300, status }; };
  const context = { document: { getElementById: id => elements[id] }, window: {}, fetch, swapHeight: (_, fn) => fn(), setTimeout, Date, Promise };
  vm.runInNewContext(html.slice(start, end), context);
  listener({ preventDefault() {} });
  for (let i=0; i<10; i++) await new Promise(resolve => setTimeout(resolve, 0));
  return { requests, msg, form };
}

test('records chosen exam parts for new and existing addresses', async () => {
  for (const [choice, status, expected] of [['a',204,['endocrinology_a']],['b',409,['endocrinology_b']],['both',204,['endocrinology_a','endocrinology_b']]]) {
    const { requests, msg } = await submit(choice, [status]);
    assert.deepEqual(requests.slice(1).map(x => x.body.p_interest).sort(), expected);
    assert.equal(msg.className, 'ok-box');
  }
});

test('does not claim success when saving the exam interest fails', async () => {
  const { msg, form } = await submit('a', [204, 400]);
  assert.equal(msg.className, 'err');
  assert.notEqual(form.style.display, 'none');
});

test('dual-track specialties retain the selected route and both requested parts', async () => {
  const { requests, msg } = await submit('upper_both', [409], 'radiology');
  assert.deepEqual(requests.slice(1).map(x => x.body.p_interest).sort(), ['radiology_upper_a','radiology_upper_b']);
  assert.equal(msg.className, 'ok-box');
});
