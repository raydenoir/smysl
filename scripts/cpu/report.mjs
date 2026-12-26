import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { objectNames } from '../../server/concepts.mjs';
import { copyHandler } from '../evaluation/copy.mjs';
import { categories, judge, pairedDelta, summarize, validateCases } from '../evaluation/metrics.mjs';

function prepare({ chosen, split, hash, cases, runs, comparisons }) {
  validateCases(cases);
  assert.ok(chosen !== 'lexical' && Object.hasOwn(runs, chosen) && runs.lexical, 'Missing primary comparison');
  const ordered = {}, compact = {};
  for (const [key, { label, latency, metrics, rows }] of Object.entries(runs)) {
    assert.equal(rows.length, cases.length, key);
    const index = new Map(rows.map(row => [row.id, row]));
    ordered[key] = cases.map(item => {
      const row = index.get(item.id);
      assert.ok(row && row.category === item.category && row.group === item.group, key + ' / ' + item.id);
      const matches = row.keys.map(key => ({ key, role: row.background.includes(key) ? 'background' : 'main' }));
      const result = judge(item, { matches, confidence: row.automatic ? 'confident' : 'tentative' });
      assert.equal(result.pass, row.pass, key + ' / ' + item.id);
      return result;
    });
    const totals = summarize(ordered[key]);
    assert.equal(totals.hits, metrics.hits, key);
    compact[key] = {
      label: label || key, metrics: totals, latency: { p50: latency?.p50, p95: latency?.p95 },
      slices: Object.fromEntries(categories.map(category =>
        [category, summarize(ordered[key].filter(row => row.category === category))])),
      rows: ordered[key].map(({ keys, background, pass, missed, extra, violations, roleErrors }) =>
        ({ keys, background, pass, missed, extra, violations, roleErrors })),
    };
  }
  // The chosen method is fixed upstream. Sorting the table must never select a winner.
  const pairs = {};
  for (const [key, rows] of Object.entries(ordered)) {
    if (key === chosen) continue;
    pairs[key] = pairedDelta(rows, ordered[chosen]);
    assert.deepEqual(comparisons[key], pairs[key], 'Inconsistent comparison with ' + key);
  }
  return {
    chosen, split, hash, names: objectNames, runs: compact, comparisons: pairs,
    cases: cases.map(({ id, text, category, must, allowed, forbidden, roles }) =>
      ({ id, text, category, must, allowed, forbidden, roles })),
  };
}

export async function renderReport(results, diagnostic) {
  const primary = prepare(results);
  if (diagnostic) {
    const additional = prepare(diagnostic);
    assert.equal(additional.chosen,primary.chosen);
    assert.equal(additional.split,'cpu-challenge');
    primary.diagnostic = Object.fromEntries([primary.chosen,'lexical','e5'].map(name => {
      const {metrics,slices}=additional.runs[name];
      return [name,{metrics,multi:slices.multi}];
    }));
  }
  const data = JSON.stringify(primary).replaceAll('<', '\\u003c');
  const [template, shared] = await Promise.all(['./report.html', '../learning/report.html']
    .map(file => readFile(new URL(file, import.meta.url), 'utf8')));
  // Reuse the archived report's tables, query explorer and offline copy controls
  // at build time. Its experiment-specific calculations and text stay out.
  function part(start, end) {
    const from = shared.indexOf(start), to = shared.indexOf(end, from);
    assert.ok(from !== -1 && to > from, 'Missing report fragment ' + start);
    return shared.slice(from, to);
  }
  return template
    .replace('<!--STYLES-->', () => part('<style>', '</head>'))
    .replace('<!--TABLES-->', () => part('<section id="methods">', '</main>'))
    .replace('/*FORMAT*/', () => part('const categories =', 'const locked ='))
    .replace('/*CONTROLS*/', () => part("el('copy').onclick", '</script>'))
    .replace('/*COPY*/', () => copyHandler)
    .replace('/*DATA*/', () => data);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input = '.cache/cpu/results.json', output = '.cache/cpu/report.html'] = process.argv.slice(2);
  assert.notEqual(resolve(input), resolve(output), 'Choose a separate HTML output path');
  const diagnostic = process.argv.length===2 && existsSync('.cache/cpu/challenge-results.json')
    ? JSON.parse(await readFile('.cache/cpu/challenge-results.json', 'utf8')) : undefined;
  const html = await renderReport(JSON.parse(await readFile(input, 'utf8')),diagnostic);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, html);
  console.log('Готово · ' + output);
}
