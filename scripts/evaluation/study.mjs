import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createInterpreter, MODEL_REVISION } from '../../server/semantic.mjs';
import { examples } from '../../server/classifier.mjs';
import { qwenBody } from '../../server/qwen.mjs';
import { parsePrompt } from '../../server/prompt-objects.mjs';
import { lexicalKeys } from '../../server/topics.mjs';
import policy from '../../server/calibration.json' with { type: 'json' };
import { categories, validateCases, judge, pairedDelta, summarize } from './metrics.mjs';
import { hash, reliability, risk } from './calibration.mjs';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const split = process.argv.includes('--transfer') ? 'transfer' : 'blind';
const input = await readFile('tests/fixtures/ideas-' + split + '.json');
const transfer = split === 'transfer';
const path = transfer ? 'benchmarks/transfer/' : 'benchmarks/';
const fresh = process.argv.includes('--fresh');
if (!transfer) assert.equal(hash(input), '56c00385750df7b728168364e9f4b2ec1f4366e8e147900391c5c102058da17b');
else assert.equal(hash(input), 'ed2e6ea49ef99b30dace7c306a3cc4099818ce534a893358d9c3494a6319c0f8');
const data = JSON.parse(input);
const calibration = await read('tests/fixtures/ideas-calibration.json');
assert.equal(hash(JSON.stringify(calibration)), policy.calibration);
validateCases(data, [...examples, ...calibration].map(r => r.text));
const fingerprint = hash(JSON.stringify(data.map(({ id, text }) => [id, text])));
const runs = {};
const latency = rows => {
  const values = rows.map(r => r.ms).sort((a,b) => a-b);
  const q = p => +values[Math.ceil(p * values.length) - 1].toFixed(2);
  return { p50: q(.5), p95: q(.95) };
};
const summarizeRun = rows => ({
  metrics: summarize(rows), latency: rows.every(r => Number.isFinite(r.ms)) ? latency(rows) : null,
  slices: Object.fromEntries(categories.map(c => [c, summarize(rows.filter(r => r.category === c))])),
  rows,
});

const archive = {};
for (const name of ['baseline','direct','rerank', ...(transfer ? ['v2'] : [])]) {
  const { predictions, ...meta } = await read((fresh ? '.cache/records/' + split + '/' : path) + name + '.json');
  assert.equal(meta.method, name);
  assert.equal(meta.input, fingerprint);
  assert.equal(predictions.length, data.length);
  if (name === 'direct' || name === 'rerank') assert.equal(meta.request, hash(JSON.stringify(qwenBody(''))));
  else assert.equal(meta.revision, name === 'v2' ? 'a023a0c' : '0c824b7');
  archive[name] = meta;
  runs[name] = summarizeRun(predictions.map(({ id, keys, automatic, ms, shortlist }, i) => {
    assert.equal(id, data[i].id);
    const matches = keys.map(k => ({ key: k.replace(/^bg:/,''), role: k.startsWith('bg:') ? 'background' : 'main' }));
    if (name === 'rerank') assert.ok(shortlist.length <= 8 && matches.every(m => shortlist.includes(m.key)));
    const reachable = shortlist && data[i].must.every(options => options.some(k => shortlist.includes(k)));
    return { ...judge(data[i], { matches, confidence: automatic ? 'confident' : 'tentative' }), ms, reachable };
  }));
}
assert.equal(archive.direct.model, archive.rerank.model);
const lexical = { async analyze(text) {
  const parsed = parsePrompt(text);
  return { result: { matches: lexicalKeys(parsed).map(key => ({ key, role: parsed.background.has(key) ? 'background' : 'main' })) } };
} };
for (const [name, system] of Object.entries({
  lexical, dense: createInterpreter(undefined, { useCues: false }), hybrid: createInterpreter(),
})) {
  await system.analyze('Открываем кружок вечернего чтения для взрослых');
  const results = [];
  for (const item of data) {
    const start = performance.now();
    const { result, features, legacy, p } = await system.analyze(item.text);
    const ms = +(performance.now() - start).toFixed(2);
    const outcome = { ...judge(item, result), ms };
    if (name === 'hybrid') Object.assign(outcome, { features, legacy, p });
    results.push(outcome);
  }
  runs[name] = summarizeRun(results);
}

const hybrid = runs.hybrid.rows;
const nonempty = hybrid.filter(r => r.keys.length);
const cascade = hybrid.map((r, i) => ({ ...(r.automatic ? r : runs.direct.rows[i]), ms: undefined }));
runs.cascade = summarizeRun(cascade);
const original = new Set(['book','phone','headphones','puzzle','wallet','coin','lamp','flowers','folder','pen','clock','envelope','target']);
const feasible = (_, i) => data[i].must.every(options => options.some(k => original.has(k)));
const before = runs.baseline.rows.filter(feasible), after = hybrid.filter(feasible);
const evidence = {
  split: hash(input), revision: MODEL_REVISION, pipeline: policy.pipeline, node: process.version, archive,
  comparisons: Object.fromEntries(Object.entries(runs).filter(([k]) => k !== 'hybrid').map(([k,r]) => [k, pairedDelta(r.rows,hybrid)])),
  feasible: { baseline: summarize(before), hybrid: summarize(after), delta: pairedDelta(before,after) },
  cascadeCalls: hybrid.filter(r => !r.automatic).length,
  unreachable: runs.rerank.rows.filter(r => r.reachable === false).length,
  confidence: {
    heuristic: summarize(hybrid.map(r => ({ ...r, automatic: !!r.legacy }))),
    calibration: reliability(nonempty, policy.baseRate),
    curve: [...new Set([0, .5, .6, .7, .75, .8, .85, .9, .95, policy.threshold])].sort((a,b) => a-b).map(t => risk(nonempty,t,data.length)),
  },
};
const out = '.cache/evaluation';
await mkdir(out, { recursive: true });
const save = (path, report) => writeFile(out + '/' + path + '.json', JSON.stringify(report, null, 2) + '\n');
await save(split, { ...evidence, runs });
const summary = Object.fromEntries(Object.entries(runs).map(([k, {rows, ...result}]) => [k,result]));
await save(split + '-summary', { ...evidence, runs: summary });
console.table(Object.entries(summary).map(([system,{metrics:m, latency, slices}]) => ({
  system, hits:m.hits, auto:m.automatic, errors:m.automaticErrors, bans:m.violations, roleErrors:m.roleErrors, p95:latency?.p95,
  ...Object.fromEntries(categories.map(c => [c, slices[c].hits])),
})));
console.log('Hybrid vs baseline', evidence.comparisons.baseline, 'vs lexical', evidence.comparisons.lexical);
console.log('Cascade calls', evidence.cascadeCalls, 'unreachable with top-8', evidence.unreachable);
if (process.argv.includes('--gate')) {
  const { checkRegression } = await import('./gate.mjs');
  const reference = await read(path + 'reference.json');
  assert.equal(reference.split, hash(input), 'Reference split changed');
  checkRegression(reference, hybrid);
}
