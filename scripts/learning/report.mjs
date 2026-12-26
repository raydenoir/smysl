import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { objectNames } from '../../server/concepts.mjs';
import { copyHandler } from '../evaluation/copy.mjs';
import { categories, summarize, pairedDelta } from '../evaluation/metrics.mjs';

const [input = '.cache/ml/locked.json', output = '.cache/ml/report.html'] = process.argv.slice(2);
assert.notEqual(resolve(input), resolve(output), 'Choose a separate HTML output path');
const { chosen, split, hash, cases, runs, comparisons } = JSON.parse(await readFile(input, 'utf8'));
assert.ok(cases.length && runs[chosen] && runs.lexical && comparisons.lexical, 'Missing results for the primary comparison');

// Keep paired examples in the same order and exclude any raw model output from the page.
const compact = {};
for (const [key, { label, rows, metrics, latency }] of Object.entries(runs)) {
  assert.equal(rows.length, cases.length, key);
  const indexed = new Map(rows.map(row => [row.id, row]));
  const ordered = cases.map(item => {
    const row = indexed.get(item.id);
    assert.ok(row && row.category === item.category && row.group === item.group, key + ' / ' + item.id);
    return row;
  });
  const totals = summarize(ordered);
  assert.equal(totals.hits, metrics.hits, key);
  compact[key] = {
    label: label || key, metrics: totals, latency,
    slices: Object.fromEntries(categories.map(category =>
      [category, summarize(ordered.filter(row => row.category === category))])),
    rows: ordered.map(({ keys, background, pass, missed, extra, violations, roleErrors }) =>
      ({ keys, background, pass, missed, extra, violations, roleErrors })),
  };
}
const cpu = chosen === 'review' && runs.e5 && comparisons.e5 ? {
  difference: pairedDelta(runs.lexical.rows, runs.e5.rows),
  calls: runs.review.rows.filter(row => row.llm).length,
} : null;
const payload = { chosen, split, hash, cases, runs: compact, comparisons, cpu, names: objectNames };
const template = await readFile(new URL('./report.html', import.meta.url), 'utf8');
const data = JSON.stringify(payload).replaceAll('<', '\\u003c');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, template.replace('/*COPY*/', () => copyHandler).replace('/*DATA*/', () => data));
console.log('Готово · ' + output);
