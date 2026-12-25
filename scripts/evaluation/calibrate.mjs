import { readFile, writeFile } from 'node:fs/promises';
import { createInterpreter, MODEL_REVISION } from '../../server/semantic.mjs';
import { examples } from '../../server/classifier.mjs';
import { judge, validateCases } from './metrics.mjs';
import { chooseThreshold, crossFit, fit, hash, reliability } from './calibration.mjs';

const data = JSON.parse(await readFile('tests/fixtures/ideas-calibration.json', 'utf8'));
validateCases(data, examples.map(r => r.text));
const model = createInterpreter(undefined, { calibrate: false });
const material = [];
for (const row of data) {
  const { result, features } = await model.analyze(row.text);
  if (!result.matches.length) continue;
  const { group, pass } = judge(row, result);
  material.push({ group, pass, features });
}
const predictions = crossFit(material);
const target = .1, min = 20;
const selected = chooseThreshold(predictions, data.length, target, min);
const baseRate = material.filter(r => r.pass).length / material.length;
const sources = ['classifier', 'concepts', 'semantic', 'prompt-objects', 'confidence', 'topics'].map(f => 'server/' + f + '.mjs')
  .concat(['server/training.json','server/collection.json','scripts/evaluation/calibration.mjs','scripts/evaluation/metrics.mjs']);
const files = await Promise.all(sources.map(async f => (await readFile(f, 'utf8')).replaceAll('\r\n', '\n')));
const settings = {
  revision: MODEL_REVISION, pipeline: hash(JSON.stringify(files)), calibration: hash(JSON.stringify(data)),
  n: material.length, total: data.length, baseRate, target, min, threshold: selected.threshold, ...fit(material),
};
const out = JSON.stringify(settings, (_, v) => typeof v === 'number' ? +v.toFixed(9) : v, 2) + '\n';
const path = 'server/calibration.json';
if (process.argv.includes('--check')) {
  const ref = JSON.parse(await readFile(path, 'utf8'));
  if (ref.pipeline !== settings.pipeline || ref.calibration !== settings.calibration || ref.revision !== settings.revision)
    throw Error('Pipeline or split changed. Run npm run calibrate and review the new policy.');
  if (Math.abs(ref.bias - settings.bias) > .02 || Math.abs(ref.threshold - settings.threshold) > .02 ||
    Object.keys(settings.weights).some(k => !(Math.abs(ref.weights[k] - settings.weights[k]) <= .02)))
    throw Error('Calibration drift, inspect CPU and ONNX runtime');
} else await writeFile(path, out);
const { brier, ece } = reliability(predictions, baseRate);
console.log({ proposals: material.length, baseRate, outOfFold: selected, brier, ece });
