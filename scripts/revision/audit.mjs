import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { normalized, read, hash } from '../learning/data.mjs';
import { validateCases } from '../evaluation/metrics.mjs';
import { file, reserved } from '../sets/overlap.mjs';
import { examples } from '../sets/data.mjs';
export const splits=['pairs','single','main'];
export const fixture=name=>'tests/fixtures/ideas-revision-'+name+'.json';
export function audit(name){
  if(!splits.includes(name))throw Error('Unknown split');
  const old=[...reserved(),...examples().map(r=>r.text),
    ...['dev','blind','stress'].flatMap(n=>read(file(n)).map(r=>r.text))];
  for(const n of splits.slice(0,splits.indexOf(name))){
    if(existsSync(fixture(n))) old.push(...read(fixture(n)).map(r=>r.text));
  }
  const known=new Set(old.map(normalized)),rows=read(fixture(name));
  validateCases(rows);
  const collisions=rows.filter(r=>known.has(normalized(r.text))).map(r=>r.id);
  if(collisions.length)throw Error('Collisions: '+collisions.join(','));
  return {name,n:rows.length,groups:new Set(rows.map(r=>r.group)).size,hash:hash(readFileSync(fixture(name)))};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)console.log(audit(process.argv[2]));
