import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { Window } from 'happy-dom';
import { renderReport } from '../scripts/cpu/report.mjs';
import { categories, judge, pairedDelta, summarize } from '../scripts/evaluation/metrics.mjs';

// Entirely synthetic. No benchmark inputs or generated files are needed.
function fixture({ chosen = 'cpu', hits = 225, split = 'cpu-blind', tie = false, size = 250 } = {}) {
  const cases = Array.from({ length: size }, (_, i) => {
    const category = categories[i % categories.length];
    const keys = category === 'reject' ? [] : category === 'multi' ? ['book','lamp'] : ['book'];
    const restricted = category === 'constraints';
    return {
      id: 'demo-' + String(i).padStart(3,'0'), category, group: 'family-' + Math.floor(i / 2),
      text: i ? 'Тестовый заголовок №' + i : 'Ёлка </script><img src=x> $&',
      must: keys.map(k => [k]), allowed: keys, forbidden: restricted ? ['phone'] : [],
      roles: restricted ? { book: 'background' } : {},
    };
  });
  const runs = {}, comparisons = {};
  const scores = { lexical: tie ? hits : 185, v3: 194, e5: 213, slots: 201, semantic: 230, cpu: 222, [chosen]: hits };
  for (const [key, count] of Object.entries(scores)) {
    const rows = cases.map((item, i) => {
      const correct = (i + (key === 'lexical' && !tie ? 12 : 0)) % size < Math.round(count * size / 250);
      const incorrect = { single: [], figurative: ['book','lamp'], multi: ['book'], constraints: ['book','phone'], reject: ['lamp'] };
      const matches = (correct ? item.allowed : incorrect[item.category])
        .map(key => ({ key, role: correct && item.roles[key] || 'main' }));
      return { ...judge(item, { matches }), debug: 'private internals' };
    });
    runs[key] = { label: 'Метод ' + key, rows, metrics: summarize(rows), latency: { p50: 1, p95: 2 } };
  }
  for (const [key, { rows }] of Object.entries(runs)) {
    if (key !== chosen) comparisons[key] = pairedDelta(rows, runs[chosen].rows);
  }
  runs.e5.rows.reverse(); // The generator must align rows by id before pairing.
  return { chosen, split, hash: '0'.repeat(64), cases, runs, comparisons };
}

async function openReport(t, results) {
  const html = await renderReport(results);
  assert.doesNotMatch(html, /qwen|private internals|<script src=|<link /i);
  const window = new Window({ settings: {
    disableJavaScriptEvaluation: true, disableCSSFileLoading: true,
    disableJavaScriptFileLoading: true, disableIframePageLoading: true,
  } });
  t.after(() => window.happyDOM.close());
  const { document } = window;
  document.write(html);
  const el = id => document.getElementById(id);
  const copied = [];
  const navigator = { clipboard: { writeText: async value => copied.push(value) } };
  vm.runInNewContext(document.querySelector('script:not([type])').textContent, { document, window, navigator });
  assert.equal(document.querySelector('img'), null);
  return { el, document, copied, navigator };
}

test('the chosen method, both acceptance conditions and split govern the headline', async t => {
  for (const [settings, expected] of [
    [{}, 'Цель достигнута'],
    [{ hits: 224 }, 'Цель не достигнута'],
    [{ tie: true }, 'Цель не достигнута'],
    [{ split: 'dev' }, 'Вне итоговой проверки'],
    [{ size: 25 }, 'Вне итоговой проверки'],
  ]) {
    const { el } = await openReport(t, fixture(settings));
    assert.equal(el('target').textContent, expected);
    assert.equal(el('method').textContent, 'Метод cpu');
    assert.match(el('ranking').querySelector('.selected').textContent, /Метод cpu/);
    assert.match(el('effect-lexical').textContent, /95%-й интервал/);
    assert.match(el('conclusionsText').textContent, /E5.*BiGRU.*синтетических запросов.*95%-й интервал/);
  }
});

test('the CV paragraph distinguishes the diagnostic split and keeps its paired comparison', async t => {
  const { el, copied } = await openReport(t, fixture({ split: 'cpu-challenge', size: 60, tie: true }));
  assert.equal(el('conclusionsTitle').textContent, 'Для резюме');
  await el('copy').onclick();
  assert.deepEqual(copied, [el('conclusionsText').textContent]);
  assert.match(copied[0], /Разработал.*CPU v5.*E5.*BiGRU.*диагностической выборке из 60 синтетических запросов/);
  assert.match(copied[0], /90,0% против 90,0% у исходных правил.*Разница 0,0 п\. п\./);
  assert.ok(copied[0].includes(el('effect-lexical').querySelector('p').textContent));
  assert.match(copied[0], /парный бутстрэп по семействам/);
  assert.doesNotMatch(copied[0], /Для резюме|Скопировать текст|контрольной|v6/);
});

test('offline controls compare each pair, filter examples, paginate and copy only the paragraph', async t => {
  const results = fixture({ size: 50, chosen: 'semantic' });
  const { el, copied, navigator, document } = await openReport(t, results);
  assert.equal(el('ranking').children.length, 6);
  assert.equal(el('breakdown').children.length, 5);
  assert.equal(el('base').options.length, 5);
  assert.equal(el('base').value, 'lexical');
  assert.equal(el('results').children.length, 10);
  assert.equal(el('results').querySelector('h3').textContent, results.cases[0].text);
  const count = () => {
    for (let i = 0; i < 5 && !el('more').hidden; i++) el('more').onclick();
    assert.equal(el('more').hidden, true);
    return el('results').children.length;
  };
  for (const [base, pair] of Object.entries(results.comparisons)) {
    el('base').value = base;
    el('base').onchange();
    assert.match(el('contrast').textContent, /95%-й интервал/);
    for (const [status, expected] of [['all', 50], ['win', pair.wins], ['loss', pair.losses]]) {
      el('status').value = status;
      el('status').onchange();
      assert.equal(count(), expected, base + ' / ' + status);
    }
  }
  el('effect-e5').querySelector('button').onclick();
  assert.equal(el('base').value, 'e5');
  assert.equal(el('status').value, 'all');
  el('errors').onclick();
  assert.equal(count(), 50 - results.runs.semantic.metrics.hits);
  el('status').value = 'roleErrors';
  el('status').onchange();
  assert.equal(count(), results.runs.semantic.metrics.roleErrors);
  el('clear').onclick();
  el('query').value = 'елка';
  el('query').oninput();
  assert.equal(count(), 1);
  await el('copy').onclick();
  assert.deepEqual(copied, [el('conclusionsText').textContent]);
  assert.doesNotMatch(copied[0], /BiGRU/);
  assert.match(el('copyState').textContent, /скопирован/);
  navigator.clipboard = undefined;
  document.execCommand = () => false;
  await el('copy').onclick();
  assert.match(el('copyState').textContent, /вручную/);
  assert.equal(document.getSelection().toString(), copied[0]);
});

test('the report rejects inconsistent answers, alignment and pairwise intervals', async () => {
  const invalid = () => fixture({ size: 20 });
  const a = invalid(), b = invalid(), c = invalid();
  a.runs.cpu.rows[0].pass = false;
  b.runs.v3.rows[0].group = 'wrong family';
  c.comparisons.slots.interval95[0] = -9;
  for (const results of [a, b, c]) await assert.rejects(renderReport(results), assert.AssertionError);
});

test('the CLI assembles the report with or without the separate diagnostic', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'smysl-cpu-report-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const path = join(cwd, '.cache', 'cpu');
  await mkdir(path, { recursive: true });
  const data = fixture({ chosen: 'slots', size: 20 });
  await writeFile(join(path, 'results.json'), JSON.stringify(data));
  const script = fileURLToPath(new URL('../scripts/cpu/report.mjs', import.meta.url));
  execFileSync(process.execPath, [script], { cwd, windowsHide: true });
  assert.equal(await readFile(join(path, 'report.html'), 'utf8'), await renderReport(data));
  const challenge = fixture({ chosen: 'slots', size: 60, split: 'cpu-challenge' });
  await writeFile(join(path, 'challenge-results.json'), JSON.stringify(challenge));
  execFileSync(process.execPath, [script], { cwd, windowsHide: true });
  assert.equal(await readFile(join(path, 'report.html'), 'utf8'), await renderReport(data, challenge));
});
