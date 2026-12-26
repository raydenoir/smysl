import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { Window } from 'happy-dom';
import { renderReport } from '../scripts/revision/report.mjs';

const data = JSON.parse(await readFile(new URL('../benchmarks/revision/results.json', import.meta.url), 'utf8'));

function openReport(t, results = data) {
  const window = new Window({ settings: {
    disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true,
  } });
  t.after(() => window.happyDOM.close());
  const { document } = window;
  document.write(renderReport(results));
  const el = id => document.getElementById(id);
  const navigator = {};
  vm.runInNewContext(document.querySelector('script').textContent, { document, navigator });
  return { document, navigator, copy: el('copy'), feedback: el('copyState'), text: el('resumeText').textContent };
}

test('resume describes full first answers and the two separate synthetic results', t => {
  const { document, text } = openReport(t);
  assert.equal(document.querySelectorAll('tbody tr').length, 5);
  assert.match(text, /синтетических выборках.*полностью верный первый ответ.*парным бутстрэпом/);
  assert.match(text, /150 общих запросов.*131.*128/);
  assert.match(text, /60 заголовках с двумя неявными темами.*с 50 до 54.*60 заголовках с одной темой.*с 29 до 20/);
  assert.match(text, /пользователь включает сам/);
  assert.doesNotMatch(text, /90%|Для резюме|Скопировать/);

  const modified = structuredClone(data);
  const { metrics, vsRules, vsPrevious } = modified.pairs;
  metrics.current.hits++;
  metrics.current.strict = metrics.current.hits / metrics.current.n;
  for (const pair of [vsRules, vsPrevious]) {
    pair.wins++;
    pair.change = (pair.wins - pair.losses) / metrics.current.n;
  }
  assert.match(openReport(t, modified).text, /с 50 до 55/);
});

test('the accessible copy control sends only the standalone paragraph to the clipboard', async t => {
  const { navigator, copy, feedback, text } = openReport(t);
  assert.equal(copy.tagName, 'BUTTON');
  assert.equal(copy.getAttribute('aria-controls'), 'resumeText');
  assert.equal(feedback.getAttribute('role'), 'status');
  const copied = [];
  navigator.clipboard = { writeText: async value => copied.push(value) };
  await copy.onclick();
  assert.deepEqual(copied, [text]);
  assert.match(feedback.textContent, /скопирован/);
});

test('offline copy falls back to selection and reports failures without claiming success', async t => {
  const { document, navigator, copy, feedback, text } = openReport(t);
  const copied = [];
  document.execCommand = command => {
    copied.push([command, document.getSelection().toString()]);
    return true;
  };
  await copy.onclick();
  assert.deepEqual(copied, [['copy', text]]);
  assert.match(feedback.textContent, /скопирован/);
  navigator.clipboard = { writeText: async () => { throw Error('Denied'); } };
  document.execCommand = () => false;
  await copy.onclick();
  assert.match(feedback.textContent, /вручную/);
  assert.equal(document.getSelection().toString(), text);
});
