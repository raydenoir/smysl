import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const window = new Window({ settings: {
  disableJavaScriptEvaluation: true, disableCSSFileLoading: true,
  disableJavaScriptFileLoading: true, disableIframePageLoading: true,
} });
try {
  const { document } = window;
  document.write(readFileSync('.cache/ml/report.html', 'utf8'));
  const el = id => document.getElementById(id);
  const data = JSON.parse(el('data').textContent);
  let copied;
  const navigator = { clipboard: { writeText: async value => { copied = value; } } };
  vm.runInNewContext(document.querySelector('script:not([type])').textContent, { document, window, navigator });
  assert.equal(el('ranking').children.length, 7);
  assert.equal(el('base').options.length, 6);
  assert.equal(el('tradeoff').hidden, false);
  assert.equal(data.cases.length, 250);
  const errors = data.cases.length - data.runs[data.chosen].metrics.hits;
  for (const [name, stats] of Object.entries(data.comparisons)) {
    el('base').value = name;
    el('base').onchange();
    const counts = { all: data.cases.length, error: errors, win: stats.wins, loss: stats.losses };
    for (const [status, count] of Object.entries(counts)) {
      el('status').value = status;
      el('status').onchange();
      for (let i = 0; i < 30 && !el('more').hidden; i++) el('more').onclick();
      assert.equal(el('results').querySelectorAll('article').length, count, name + ' / ' + status);
    }
  }
  el('clear').onclick();
  el('query').value = data.cases[0].id;
  el('query').oninput();
  assert.equal(el('results').querySelectorAll('article').length, 1);
  await el('copy').onclick();
  assert.equal(el('conclusionsTitle').textContent, 'Для резюме');
  assert.equal(copied, el('conclusionsText').textContent);
  assert.match(copied, /[Ээ]ксперимент.*обучил.*E5.*выборочную проверку.*Qwen3-8B/);
  assert.match(copied, /250 синтетических запросов.*85,2% против 76,0% у правил/);
  assert.match(copied, /\+9,2 п\. п\., 95%-й интервал от \+4,0 до \+14,9 п\. п\..*парный бутстрэп/);
  assert.doesNotMatch(copied, /Для резюме|Скопировать текст|CPU v5|v6/);
  console.log('Report filters, pagination, search and copy passed.');
} finally {
  await window.happyDOM.close();
}
