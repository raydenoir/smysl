import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createInterpreter, MODEL, MODEL_REVISION } from '../../server/semantic.mjs';
import { examples } from '../../server/classifier.mjs';
import { concepts } from '../../server/concepts.mjs';
import { parsePrompt } from '../../server/prompt-objects.mjs';
import { lexicalKeys } from '../../server/topics.mjs';
import { previousInterpreter } from './previous.mjs';
import { categories, validateCases, judge, summarize, pairedDelta } from './metrics.mjs';

const split = process.argv[2] ?? 'dev';
if (!['dev', 'test', 'extra', 'holdout'].includes(split)) throw Error('Expected dev, test, extra or holdout');
const read = name => readFile(new URL(`../../tests/fixtures/ideas${name}.json`, import.meta.url), 'utf8');
const source = await read('-' + split);
const cases = JSON.parse(source);
const reserved = examples.map(r => r.text).concat(JSON.parse(await read('')).map(r => r.prompt));
if (split !== 'dev') reserved.push(...JSON.parse(await read('-dev')).map(r => r.text));
if (split === 'extra' || split === 'holdout') reserved.push(...JSON.parse(await read('-test')).map(r => r.text));
if (split === 'holdout') reserved.push(...JSON.parse(await read('-extra')).map(r => r.text));
validateCases(cases, reserved);
const report = {
  split, sha256: createHash('sha256').update(source).digest('hex'),
  model: MODEL, revision: MODEL_REVISION, node: process.version, training: examples.length, runs: {},
};
const originalCatalog = new Set(concepts.map(c => c.key));
const systems = {
  ...(split === 'extra' ? {} : {
    previous: previousInterpreter(),
    hybrid10: createInterpreter(undefined, { catalog: originalCatalog }),
  }),
  lexical: { interpret: text => ({ matches: lexicalKeys(parsePrompt(text)).map(key => ({ key })), confidence: 'tentative' }) },
  dense: createInterpreter(undefined, { useCues: false }),
  hybrid: createInterpreter(),
};

const pct = n => n == null ? '—' : (100 * n).toFixed(1) + '%';
const fraction = (n, d) => d ? n + '/' + d : '—';
for (const [name, system] of Object.entries(systems)) {
  // Warm up outside the measured set. Never prime the result cache with benchmark inputs.
  const warmup = 'Как найти общий язык в коллективе при смене профессии';
  if (cases.some(c => c.text === warmup)) throw Error('Warm-up overlaps with evaluation');
  await system.interpret(warmup);
  const rows = [];
  for (const row of cases) {
    const start = performance.now();
    const result = await system.interpret(row.text);
    const ms = performance.now() - start;
    rows.push({ ...judge(row, result), ms });
  }
  const times = rows.map(r => r.ms).sort((a, b) => a - b);
  const quantile = p => +times[Math.ceil(p * times.length) - 1].toFixed(2);
  report.runs[name] = {
    metrics: summarize(rows), latencyMs: { p50: quantile(.50), p95: quantile(.95) },
    slices: Object.fromEntries(categories.map(c => [c, summarize(rows.filter(r => r.category === c))])),
    rows,
  };
}
const { hybrid } = report.runs;
report.comparisons = {};
for (const [name, run] of Object.entries(report.runs)) {
  if (name !== 'hybrid') report.comparisons[name] = pairedDelta(run.rows, hybrid.rows);
}
console.log(`${MODEL}@${MODEL_REVISION} · ${split} · ${report.sha256}`);
console.table(Object.entries(report.runs).map(([system, { metrics: m, latencyMs }]) => ({
  system, strict: fraction(m.hits, m.n), precision: pct(m.precision), recall: pct(m.recall),
  reject: fraction(m.rejected, m.negatives), violations: fraction(m.violations, m.prohibitions),
  'auto errors': fraction(m.automaticErrors, m.automatic), review: m.review, ...latencyMs,
})));
console.table(Object.entries(report.runs).map(([system, r]) => ({
  system, ...Object.fromEntries(categories.map(c => [c, fraction(r.slices[c].hits, r.slices[c].n)])),
})));
for (const [name, { groups, change, wins, losses, interval95 }] of Object.entries(report.comparisons)) {
  console.log(`Hybrid vs ${name}: Δ ${(100 * change).toFixed(1)} pp, 95% CI [${interval95.map(n => (100 * n).toFixed(1)).join(', ')}] · ${groups} families · +${wins} / −${losses}`);
}
if (process.argv.includes('--errors')) {
  for (const [i, r] of hybrid.rows.entries()) if (!r.pass) {
    console.log(r.id, cases[i].text, '→', r.keys.join(',') || '∅', 'missed', r.missed, 'extra', r.extra);
  }
}
if (report.runs.previous) {
  // Select by annotations alone. No credit for adding a missing symbol to
  // the library when estimating progress on the original retrieval task.
  const comparable = (_, i) => cases[i].must.every(options => options.some(k => originalCatalog.has(k)));
  const before = report.runs.previous.rows.filter(comparable);
  const after = report.runs.hybrid10.rows.filter(comparable);
  report.sameCatalog = {
    previous: summarize(before), hybrid10: summarize(after), delta: pairedDelta(before, after),
    slices: Object.fromEntries(categories.map(c => [c, [before, after].map(rows => summarize(rows.filter(r => r.category === c)))])),
  };
  console.log(`Same catalog (10 objects): ${report.sameCatalog.previous.hits}/${before.length} → ${report.sameCatalog.hybrid10.hits}/${after.length}`, report.sameCatalog.delta);
}
await mkdir('.cache/evaluation', { recursive: true });
await writeFile(`.cache/evaluation/${split}.json`, JSON.stringify(report, null, 2) + '\n');
