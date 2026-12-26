import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { Window } from 'happy-dom';
import { renderReport } from '../scripts/sets/report.mjs';
import { categories, judge, pairedDelta, summarize } from '../scripts/evaluation/metrics.mjs';

// Entirely synthetic. No benchmark inputs or generated files are needed.
function fixture({
  hits = 270, split = 'sets-blind', tie = false, size = split === 'sets-stress' ? 120 : 300,
  sets = [45, 50], cpu = [44, 52], unbalanced = false,
} = {}) {
  const chosen = 'sets', stress = split === 'sets-stress';
  const order = stress ? ['multi', 'figurative'] : categories;
  const cases = Array.from({ length: size }, (_, i) => {
    const category = order[unbalanced && !i ? 1 : i % order.length];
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
  const scores = { lexical: tie ? hits : 213, v3: 218, e5: 225, slots: 228, cpu: 276, sets: hits };
  for (const [key, count] of Object.entries(scores)) {
    const rows = cases.map((item, i) => {
      const byTopic = stress && { cpu, sets }[key];
      const correct = byTopic ? Math.floor(i / 2) < byTopic[i % 2]
        : (i + (key === 'lexical' && !tie ? 12 : 0)) % size < Math.round(count * size / 300);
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

async function openReport(t, results, stress) {
  const html = await renderReport(results, stress);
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

test('only a balanced main split with 270+ hits and a positive lower bound meets the main goal', async t => {
  for (const [settings, expected] of [
    [{}, 'Цель достигнута'],
    [{ hits: 269 }, 'Цель не достигнута'],
    [{ tie: true }, 'Цель не достигнута'],
    [{ split: 'dev' }, 'Вне итоговой проверки'],
    [{ size: 25 }, 'Вне итоговой проверки'],
    [{ unbalanced: true }, 'Вне итоговой проверки'],
  ]) {
    const { el } = await openReport(t, fixture(settings));
    assert.equal(el('target').textContent, expected);
    assert.equal(el('method').textContent, 'Метод sets');
    assert.match(el('ranking').querySelector('.selected').textContent, /Метод sets/);
    assert.equal(el('diagnostic').hidden, true);
    assert.match(el('effect-lexical').textContent, /95%-й интервал/);
    assert.match(el('effect-cpu').textContent, /CPU v5.*95%-й интервал/);
    assert.match(el('conclusionsText').textContent, /E5.*BiGRU.*синтетических запросов.*95%-й интервал/);
  }
});

test('stress requires 45+ pairs, a strict gain on pairs and at most two additional single-topic errors', async t => {
  for (const [settings, expected] of [
    [{}, 'Цель достигнута'],
    [{ sets: [44, 60], cpu: [43, 52] }, 'Цель не достигнута'],
    [{ sets: [45, 60], cpu: [45, 52] }, 'Цель не достигнута'],
    [{ sets: [60, 49] }, 'Цель не достигнута'],
    [{ unbalanced: true }, 'Вне итоговой проверки'],
  ]) {
    const stress = fixture({ split: 'sets-stress', ...settings });
    const { el, document } = await openReport(t, stress);
    assert.equal(el('target').textContent, expected);
    assert.equal(el('breakdown').children.length, 2);
    assert.equal(el('category').options.length, 3);
    assert.equal(el('base').value, 'cpu');
    assert.equal(document.querySelector('#methods span.bar'), null);
    assert.doesNotMatch(el('criterion').textContent, /270|90%/);
    assert.doesNotMatch(el('slices').textContent, /Метафоры/);
    assert.match(el('conclusionsText').textContent, /двумя неявными темами.*CPU v5.*одной темой/);
    const text = el('conclusionsText').textContent;
    assert.match(text, /стресс-тест на 120 синтетических запросах.*Разница с CPU v5/);
    assert.ok(text.includes(el('effect-cpu').querySelector('p').textContent));
    assert.doesNotMatch(text, /исходного словаря|контрольной выборке/);
  }
});

test('the main page keeps both goals and their denominators separate', async t => {
  const stress = fixture({ split: 'sets-stress', sets: [49, 48] });
  const { el, copied } = await openReport(t, fixture(), stress);
  assert.equal(el('target').textContent, 'Цель достигнута');
  assert.equal(el('stressTarget').textContent, 'Цель не достигнута');
  assert.match(el('countSummary').textContent, /270 из 300/);
  assert.match(el('stressRows').textContent, /49 \/ 60.*44 \/ 60.*48 \/ 60.*52 \/ 60/);
  assert.match(el('stressSummary').textContent, /12 .*CPU v5 — 8/);
  assert.equal(el('diagnostic').querySelector('a').getAttribute('href'), 'stress.html');
  assert.equal(el('conclusionsTitle').textContent, 'Для резюме');
  await el('copy').onclick();
  assert.deepEqual(copied, [el('conclusionsText').textContent]);
  assert.match(copied[0], /Разработал.*E5.*BiGRU.*v6.*обучил.*ранжировать/);
  assert.match(copied[0], /300 синтетических запросов.*90,0% против 71,0% у исходного словаря/);
  assert.ok(copied[0].includes(el('effect-lexical').querySelector('p').textContent));
  assert.match(copied[0], /парный бутстрэп по семействам/);
  assert.doesNotMatch(copied[0], /Для резюме|Скопировать текст|стресс-тест|CPU v5/);
});

test('offline controls compare each pair, filter examples, paginate and copy only the paragraph', async t => {
  const results = fixture({ size: 50 });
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
  el('effect-cpu').querySelector('button').onclick();
  assert.equal(el('base').value, 'cpu');
  assert.equal(el('status').value, 'all');
  el('errors').onclick();
  assert.equal(count(), 50 - results.runs.sets.metrics.hits);
  el('status').value = 'roleErrors';
  el('status').onchange();
  assert.equal(count(), results.runs.sets.metrics.roleErrors);
  el('clear').onclick();
  el('query').value = 'елка';
  el('query').oninput();
  assert.equal(count(), 1);
  await el('copy').onclick();
  assert.deepEqual(copied, [el('conclusionsText').textContent]);
  assert.match(copied[0], /BiGRU/);
  assert.match(el('copyState').textContent, /скопирован/);
  navigator.clipboard = undefined;
  document.execCommand = () => false;
  await el('copy').onclick();
  assert.match(el('copyState').textContent, /вручную/);
  assert.equal(document.getSelection().toString(), copied[0]);
});

test('the report rejects inconsistent answers, alignment and pairwise intervals', async () => {
  const invalid = () => fixture({ size: 20 });
  const a = invalid(), b = invalid(), c = invalid(), d = invalid(), e = invalid();
  a.runs.cpu.rows[0].pass = false;
  b.runs.v3.rows[0].group = 'wrong family';
  c.comparisons.slots.interval95[0] = -9;
  d.chosen = 'cpu';
  e.runs.sets.metrics.strict = 0;
  for (const results of [a, b, c, d, e]) await assert.rejects(renderReport(results), assert.AssertionError);
  await assert.rejects(renderReport(invalid(), invalid()), assert.AssertionError);
});

test('the CLI assembles the report with or without the separate diagnostic', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'smysl-sets-report-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const path = join(cwd, '.cache', 'sets');
  await mkdir(path, { recursive: true });
  const data = fixture({ size: 20 });
  await writeFile(join(path, 'results.json'), JSON.stringify(data));
  const script = fileURLToPath(new URL('../scripts/sets/report.mjs', import.meta.url));
  execFileSync(process.execPath, [script], { cwd, windowsHide: true });
  assert.equal(await readFile(join(path, 'report.html'), 'utf8'), await renderReport(data));
  const stress = fixture({ split: 'sets-stress' });
  await writeFile(join(path, 'stress-results.json'), JSON.stringify(stress));
  execFileSync(process.execPath, [script], { cwd, windowsHide: true });
  assert.equal(await readFile(join(path, 'report.html'), 'utf8'), await renderReport(data, stress));
  assert.equal(await readFile(join(path, 'stress.html'), 'utf8'), await renderReport(stress));
  execFileSync(process.execPath, [script, join(path, 'stress-results.json'), 'out.html'], { cwd, windowsHide: true });
  assert.equal(await readFile(join(cwd, 'out.html'), 'utf8'), await renderReport(stress));
});
