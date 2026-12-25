import { mkdirSync,writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { describe, candidates, labels, projection, relevance } from '../../server/learning/features.mjs';
import { encoders } from '../../server/learning/encoder.mjs';
import { embed } from './cache.mjs';
import { corpus, hash, normalized, read } from './data.mjs';

const id=process.argv[2]??'mini';
assert.ok(Object.hasOwn(encoders,id));
const path='.cache/ml/'+id;
mkdirSync(path,{recursive:true});
const save=(name,data)=>writeFileSync(path+'/'+name+'.json',JSON.stringify(data)+'\n');
function train(stage) {
  execFileSync(process.env.PYTHON || 'python',['scripts/learning/fit.py',stage,path],{stdio:'inherit'});
  return read(path+'/'+stage+'.json');
}
const rows=corpus();
const features=rows.map(({text})=>describe(text));
const vectors=await embed(id,features);
const split={
  folds:rows.map(r=>parseInt(hash(normalized(r.text)).slice(0,8),16)%5),
  targets:rows.map(r=>labels.map(key=>+(key==='none' ? r.keys.length===0 : r.keys.includes(key)))),
};
save('split',split);
const values=features.map(({views})=>vectors.get(views[0]));
writeFileSync(path+'/input.f32',Buffer.concat(values.map(v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength))));
const matrices=train('projections');
const score=matrices.slice(0,-1).map(projection);
const pairs={x:[],y:[]};
let retrieved=0, total=0;
for(const [i,row] of rows.entries()) {
  const options=candidates(features[i],vectors,score[split.folds[i]]);
  // Train on plausible confusers from the held-out fold, including strong
  // lexical false positives. Do not spend most of the loss on easy negatives.
  const shortlist=options.sort((a,b)=>b.best-a.best).slice(0,7).map(r=>r.key);
  const pool=new Set([...features[i].lexical,...shortlist]);
  for(const key of row.keys) { total++; retrieved+=+pool.has(key); pool.add(key); }
  for(const item of options) if(pool.has(item.key)) {
    pairs.x.push(item.features);
    pairs.y.push(+row.keys.includes(item.key));
  }
}
save('pairs',pairs);
const {check,...fusion}=train('trees');
const errors=check.map((p,i)=>Math.abs(p-relevance(pairs.x[i],fusion)));
assert.ok(Math.max(...errors)<1e-6,'Portable scorer differs from scikit-learn');
const meta={id, ...encoders[id], training:hash(JSON.stringify(rows)), rows:rows.length, total, retrieved,
  pairs:pairs.y.length, hardNegatives:pairs.y.length-total, folds:5, maxSerializationError:Math.max(...errors)};
console.log(meta);
save('weights',{meta,labels,linear:matrices.at(-1),fusion});
