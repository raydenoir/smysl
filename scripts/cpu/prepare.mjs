import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { labels } from '../../server/learning/features.mjs';
import { hash, normalized } from '../learning/data.mjs';
import { training } from './data.mjs';
import { embeddings } from './extract.mjs';

const rows=training();
const samples=await embeddings(rows);
const bytes=arrays=>Buffer.concat(arrays.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)));
const path='.cache/cpu';
const split={
  training:hash(JSON.stringify(rows)),
  folds:rows.map(r=>parseInt(hash(normalized(r.text)).slice(0,8),16)%5),
  targets:rows.map(r=>labels.map(key=>+(key==='none' ? r.keys.length===0 : r.keys.includes(key)))),
  lengths:samples.map(s=>s.tokens.length/s.means[0].length),
};
writeFileSync(path+'/split.json',JSON.stringify(split));
writeFileSync(path+'/tokens.f32',bytes(samples.map(s=>s.tokens)));
writeFileSync(path+'/input.f32',bytes(samples.map(s=>s.means[0])));
const run=(file,...args)=>execFileSync(process.env.PYTHON||'python',['scripts/'+file,...args],{stdio:'inherit'});
run('learning/fit.py','projections',path);
run('cpu/fit_tokens.py');
