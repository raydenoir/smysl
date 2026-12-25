import { existsSync } from 'node:fs';
import { corpus, normalized, read } from '../learning/data.mjs';
import { validateCases } from '../evaluation/metrics.mjs';

export const testFile='tests/fixtures/ideas-cpu-blind.json';
export const selectionFile='tests/fixtures/ideas-selection.json';
export const previous=['smoke','dev','test','extra','holdout','calibration','blind','transfer','locked','selection'];
export const history=()=>previous.flatMap(name=>read(name==='smoke'?'tests/fixtures/ideas.json':'tests/fixtures/ideas-'+name+'.json').map(r=>r.text??r.prompt));
if(process.argv[1]?.endsWith('overlap.mjs')) {
  const cases=read(testFile);
  validateCases(cases);
  const known=new Set([...history(),...corpus().map(r=>r.text)].map(normalized));
  const collisions=cases.filter(r=>known.has(normalized(r.text))).map(r=>r.id);
  console.log({rows:cases.length,groups:new Set(cases.map(r=>r.group)).size,collisions});
  if(collisions.length)process.exitCode=1;
}
