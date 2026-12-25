import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { read } from '../learning/data.mjs';
import { training } from './data.mjs';
import { embeddings } from './extract.mjs';
import { countFeatures } from '../../server/cpu/count.mjs';
import { relevance } from '../../server/learning/features.mjs';

const path='.cache/cpu';
const rows=training();
const samples=await embeddings(rows);
const pairs=read(path+'/pairs.json');
assert.equal(pairs.x.length,rows.length*30);
const x=samples.map(({input},i)=>countFeatures(input,pairs.x.slice(i*30,i*30+30).map(features=>({features}))));
const heads=[];
for(const k of [1,2,3]){
  const dir=path+'/count-'+k;
  mkdirSync(dir,{recursive:true});
  writeFileSync(dir+'/pairs.json',JSON.stringify({x,y:rows.map(r=>+(r.keys.length>=k))}));
  execFileSync(process.env.PYTHON||'python',['scripts/learning/fit.py','trees',dir],{stdio:'inherit'});
  const {check,...head}=read(dir+'/trees.json');
  assert.ok(Math.max(...check.map((p,i)=>Math.abs(p-relevance(x[i],head))))<1e-6);
  heads.push(head);
}
const model={...read(path+'/model.json'),heads};
writeFileSync(path+'/model.json',JSON.stringify(model)+'\n');
