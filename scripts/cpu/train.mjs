import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { labels,relevance } from '../../server/learning/features.mjs';
import { revision } from '../../server/cpu/encode.mjs';
import { tokenScores,evidence } from '../../server/cpu/pool.mjs';
import { training } from './data.mjs';
import { embeddings } from './extract.mjs';
import { hash,read } from '../learning/data.mjs';

const path='.cache/cpu';
const rows=training();
const samples=await embeddings(rows);
const split=read(path+'/split.json');
assert.equal(hash(JSON.stringify(rows)),split.training);
const matrices=read(path+'/projections.json');
let maxTokenError=0;
const tokens=read(path+'/token.json').map(({check,...token})=>{
  const logits=tokenScores(token);
  for(const [i,scores] of check.entries()){
    const output=logits(samples[i].tokens).logits;
    for(const [j,z] of output.entries())maxTokenError=Math.max(maxTokenError,Math.abs(z-scores[j]));
  }
  return token;
});
console.log('Token parity error',maxTokenError);
assert.ok(maxTokenError<.00005);
const heads=matrices.slice(0,-1).map((linear,i)=>evidence(linear,tokens[i]));
const pairs={x:[],y:[]};
for(const [i,item] of rows.entries()){
  const pool=heads[split.folds[i]](samples[i]);
  for(const candidate of pool){
    pairs.x.push(candidate.features);
    pairs.y.push(+item.keys.includes(candidate.key));
  }
}
writeFileSync(path+'/pairs.json',JSON.stringify(pairs));
execFileSync(process.env.PYTHON||'python',['scripts/learning/fit.py','trees',path],{stdio:'inherit'});
const {check,...fusion}=read(path+'/trees.json');
const error=Math.max(...check.map((p,i)=>Math.abs(p-relevance(pairs.x[i],fusion))));
assert.ok(error<1e-6);
const positives=pairs.y.reduce((a,b)=>a+b,0);
const meta={training:split.training,rows:rows.length,folds:5,pairs:pairs.y.length,positives,features:pairs.x[0].length};
console.log(meta);
const model={revision,labels,meta,linear:matrices.at(-1),token:tokens.at(-1),fusion};
writeFileSync(path+'/model.json',JSON.stringify(model)+'\n');
