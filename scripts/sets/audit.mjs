import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { categories, validateCases } from '../evaluation/metrics.mjs';
import { normalized, read, hash } from '../learning/data.mjs';
import { training } from '../cpu/data.mjs';
import { file, reserved } from './overlap.mjs';
import { examples } from './data.mjs';

const sealed={
  blind:'3eb1aa9a9ad9b8b8441a7938e54ff3cb75cc0e1b38459b08213f7663c569fd61',
  stress:'14c958fe7c8fc01ecdb6c95334d18215bf4c8c588bafbbcadadab5c06945f7d2',
};
export function tokens(text){
  const key=normalized(text);
  const words=new Set(text.toLowerCase().replaceAll('ё','е').match(/[\p{L}\d]+/gu));
  const trigrams=new Set();
  if(key.length>=12)for(let i=2;i<key.length;i++)trigrams.add(key.slice(i-2,i+1));
  if(words.size<3)words.clear();
  return {words,trigrams};
}
export function similar(a,b){
  if(!a.size||!b.size||Math.min(a.size,b.size)<.8*Math.max(a.size,b.size))return false;
  let common=0;
  for(const key of a)if(b.has(key))common++;
  return common>=.8*(a.size+b.size-common);
}
export function audit(){
  const train=examples();
  const prior=reserved();
  const known=[...train.map(r=>r.text),...prior];
  const base=training();
  const old=new Set(prior.map(normalized));
  assert.ok(train.every(r=>!old.has(normalized(r.text))));
  const report={base:base.length,additional:train.length};
  const added=train.map(r=>tokens(r.text));
  for(const name of ['dev','blind','stress']){
    const digest=hash(readFileSync(file(name)));
    if(name!=='dev')assert.equal(digest,sealed[name]);
    const rows=read(file(name));
    validateCases(rows,known);
    const counts=categories.map(c=>rows.filter(r=>r.category===c).length);
    if(name==='blind')assert.deepEqual(counts,[60,60,60,60,60]);
    if(name==='stress')assert.deepEqual(counts,[0,60,60,0,0]);
    const others=known.map(tokens);
    let near=0;
    for(const {text} of rows){
      const a=tokens(text);
      assert.ok(!added.some(b=>similar(a.words,b.words)||similar(a.trigrams,b.trigrams)),'Near duplicate in new supervision');
      if(others.some(b=>similar(a.words,b.words)||similar(a.trigrams,b.trigrams)))near++;
      known.push(text);
    }
    report[name]={digest,n:rows.length,groups:new Set(rows.map(r=>r.group)).size,counts,near};
  }
  return report;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)console.log(audit());
