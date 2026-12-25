import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { training } from '../cpu/data.mjs';
import { normalized, read } from '../learning/data.mjs';
import { validateCases } from '../evaluation/metrics.mjs';

// Include the archived benchmark suites, with no dependency on their predictions.
export const file = name => 'tests/fixtures/ideas-sets-'+name+'.json';
export function reserved() {
  const prior=['','-dev','-test','-extra','-holdout','-calibration','-blind','-transfer','-locked','-selection','-cpu-blind','-cpu-challenge'];
  return [...training().map(r=>r.text),...prior.flatMap(s=>read('tests/fixtures/ideas'+s+'.json').map(r=>r.text??r.prompt))];
}
export function check(name) {
  const earlier = ['blind','stress','dev'];
  if (!earlier.includes(name)) throw Error('Expected blind, stress or dev');
  const known = new Set(reserved().map(normalized));
  for (const prior of earlier.slice(0,earlier.indexOf(name))) {
    if(existsSync(file(prior))) for(const row of read(file(prior))) known.add(normalized(row.text));
  }
  const rows=read(file(name));
  validateCases(rows);
  const collisions=rows.filter(r=>known.has(normalized(r.text))).map(r=>r.id);
  console.log({name,n:rows.length,groups:new Set(rows.map(r=>r.group)).size,collisions});
  if(collisions.length)process.exitCode=1;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)check(process.argv[2]);
