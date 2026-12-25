import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { hash, normalized, read } from '../learning/data.mjs';
import { embeddings } from '../cpu/extract.mjs';
import { labels, projection } from '../../server/learning/features.mjs';
import { examples, path, prepare, vocab } from './data.mjs';
import { proposals, setFeatures } from '../../server/sets/features.mjs';
import { explicit, logit } from '../../server/sets/predict.mjs';

const rows=examples();
mkdirSync(path,{recursive:true});
const data={x:[],y:[],sizes:[]};
const samples=await embeddings(rows);
const folds=rows.map(r=>parseInt(hash(normalized(r.text)).slice(0,8),16)%5);
const targets=rows.map(r=>labels.map(k=>+(k==='none'?!r.keys.length:r.keys.includes(k))));
writeFileSync(path+'split.json',JSON.stringify({folds,targets}));
writeFileSync(path+'input.f32',Buffer.concat(samples.map(({means:[v]})=>Buffer.from(v.buffer,v.byteOffset,v.byteLength))));
execFileSync(process.env.PYTHON||'python',['scripts/learning/fit.py','projections',path],{stdio:'inherit'});
const matrices=read(path+'projections.json');
const heads=matrices.slice(0,5).map(projection);
const contexts=await prepare(rows,folds.map(i=>heads[i]));
let unreachable=0, literal=0;
for(const [i,sample] of contexts.entries()){
  if(explicit(sample.input)){literal++;continue;}
  const choices=proposals(sample);
  const gold=rows[i].keys;
  const target=choices.findIndex(keys=>keys.length===gold.length&&keys.every(k=>gold.includes(k)));
  // Never inject a gold candidate that could not be retrieved at inference.
  if(target<0){unreachable++;continue;}
  if(choices.length<2)continue;
  data.sizes.push(choices.length);
  for(const [j,keys] of choices.entries()){
    const x=setFeatures(sample,keys);
    assert.ok(x.every(Number.isFinite));
    data.x.push(x);
    data.y.push(+(j===target));
  }
}
writeFileSync(path+'train.json',JSON.stringify(data));
execFileSync(process.env.PYTHON||'python',['scripts/sets/fit.py'],{stdio:'inherit'});
const {check,trees}=read(path+'trees.json');
const error=Math.max(...check.map((p,i)=>Math.abs(p-logit({trees},data.x[i*13]))));
assert.ok(error<1e-6);
const meta={source:hash(JSON.stringify(rows)),n:rows.length,literal,unreachable,groups:data.sizes.length,
  sets:data.x.length,features:data.x[0].length};
writeFileSync(path+'model.json',JSON.stringify({meta,vocab,trees,auxiliary:matrices.at(-1)})+'\n');
console.log(meta,'Parity error',error);
