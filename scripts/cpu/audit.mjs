import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { read, normalized, hash } from '../learning/data.mjs';
import { validateCases, categories } from '../evaluation/metrics.mjs';
import { training } from './data.mjs';
import { testFile, selectionFile, history } from './overlap.mjs';

export const expected='71e6f1ce688ef366a08817edb26cd404fa896be95ca5f184120afa25d1a2bcff';
function prepare(text){
  const key=normalized(text);
  const words=new Set(text.toLowerCase().replaceAll('ё','е').match(/[\p{L}\d]+/gu));
  const trigrams=new Set();
  if(key.length>=12)for(let i=2;i<key.length;i++)trigrams.add(key.slice(i-2,i+1));
  if(words.size<3)words.clear();
  return {key,words,trigrams};
}
function similar(a,b){
  if(!a.size||!b.size||Math.min(a.size,b.size)<.8*Math.max(a.size,b.size))return false;
  let common=0;
  for(const key of a)if(b.has(key))common++;
  return common>=.8*(a.size+b.size-common);
}
function compare(left,right){
  let exact=0,near=0;
  const pool=right.map(prepare);
  for(const item of left.map(prepare))for(const other of pool){
    if(item.key===other.key)exact++;
    else if(similar(item.words,other.words)||similar(item.trigrams,other.trigrams))near++;
  }
  return {exact,near};
}
export function audit(){
  assert.equal(hash(readFileSync(testFile)),expected);
  const cases=read(testFile);
  validateCases(cases);
  const texts=cases.map(r=>r.text);
  const train=training().map(r=>r.text);
  const selection=read(selectionFile).map(r=>r.text);
  const challenge=read('tests/fixtures/ideas-cpu-challenge.json');
  validateCases(challenge);
  for(const c of categories)assert.equal(cases.filter(r=>r.category===c).length,50);
  const report={hash:expected,n:cases.length,groups:new Set(cases.map(r=>r.group)).size,
    training:train.length,selection:selection.length,
    controlVsTraining:compare(texts,train),controlVsPrevious:compare(texts,history()),
    selectionVsTraining:compare(selection,train),
    challengeVsAll:compare(challenge.map(r=>r.text),[...history(),...texts,...train])};
  for(const r of [report.controlVsTraining,report.controlVsPrevious,report.selectionVsTraining,report.challengeVsAll])assert.equal(r.exact,0);
  return report;
}
if(process.argv[1]?.endsWith('audit.mjs')){
  const report=audit();
  mkdirSync('.cache/cpu',{recursive:true});
  writeFileSync('.cache/cpu/audit.json',JSON.stringify(report,null,2)+'\n');
  console.log(report);
}
