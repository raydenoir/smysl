import { readFile, writeFile } from 'node:fs/promises';
import { objectNames } from '../../server/concepts.mjs';
import { hash } from './calibration.mjs';
import { copyHandler } from './copy.mjs';

const directory = '.cache/evaluation/';
const read = file => readFile(directory + file);
const data = await readFile('tests/fixtures/ideas-transfer.json');
const report = JSON.parse(await read('transfer.json'));
if (hash(data) !== report.split) throw Error('Run npm run study first');
const cases = JSON.parse(data);
const scenes = await Promise.all(['x-083','x-090','x-132'].map(async id => {
  const alt = cases.find(r => r.id === id).text;
  const svg = await read('scenes/transfer/' + id + '.svg');
  return { alt, image:'data:image/svg+xml;base64,' + svg.toString('base64') };
}));
const http = JSON.parse(await read('load.json'));
const { runs, comparisons, confidence } = report;
const compact = Object.fromEntries(Object.entries(runs).map(([system,run]) => [system, {
  ...run, rows: run.rows.map(({keys,background,pass,automatic,violations,roleErrors,missed,extra}) =>
    ({keys,background,pass,automatic,violations,roleErrors,missed,extra})),
}]));
const payload = { cases, runs:compact, comparisons, confidence, names:objectNames, scenes, http };
const template = await readFile(new URL('./report.html',import.meta.url), 'utf8');
const json = JSON.stringify(payload).replaceAll('<', '\\u003c');
await writeFile(directory+'report.html',template.replace('/*COPY*/', () => copyHandler).replace('/*DATA*/', () => json));
console.log('Saved ' + directory + 'report.html');
