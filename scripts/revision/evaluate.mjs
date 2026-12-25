import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { categories, judge, pairedDelta, summarize } from '../evaluation/metrics.mjs';
import { read, hash } from '../learning/data.mjs';
import { verify } from '../sets/freeze.mjs';
import { file } from '../sets/overlap.mjs';
import { audit, fixture, splits } from './audit.mjs';
import { createEditorProvider, livePolicy } from '../../server/editor-provider.mjs';
import { createInterpretProvider as previous } from '../../server/active.mjs';
import { parsePrompt } from '../../server/prompt-objects.mjs';
import { lexicalKeys } from '../../server/topics.mjs';

const home='benchmarks/revision/';
const out='.cache/revision/';
mkdirSync(out,{recursive:true});
const save=(name,data,flag='w')=>writeFileSync(name,JSON.stringify(data,null,2)+'\n',{flag});
const frozen={previous:verify().seal,policy:livePolicy,checks:splits.map(audit),
  code:Object.fromEntries([home+'protocol.md','server/editor-provider.mjs','scripts/revision/audit.mjs',
    'scripts/revision/evaluate.mjs'].map(p=>[p,hash(readFileSync(p,'utf8').replaceAll('\r\n','\n'))]))};
if(process.argv.includes('--freeze')){
  save(home+'freeze.json',frozen,'wx');
  console.log(hash(JSON.stringify(frozen)));
  process.exit(0);
}
assert.deepEqual(frozen,read(home+'freeze.json'));
const record=process.argv.includes('--record'),check=process.argv.includes('--check');
const config={INTERPRET_PROVIDER:'ranker',MODEL_CACHE_DIR:process.env.MODEL_CACHE_DIR};
const models={
  rules(text){
    const parsed=parsePrompt(text);
    return {matches:lexicalKeys(parsed).map(key=>({key,role:parsed.background.has(key)?'background':'main'}))};
  },
  previous:previous(config).interpret,
  current:createEditorProvider(config).interpret,
};
const fromResponse=({matches})=>matches.map(m=>(m.role==='background'?'bg:':'')+m.key);
const rowsBySplit={};
const report={};
for(const name of [...splits,'blind','stress']){
  const cases=read(splits.includes(name)?fixture(name):file(name));
  if(name==='main')for(const c of categories)assert.equal(cases.filter(r=>r.category===c).length,30);
  if(name==='single'||name==='pairs'){
    assert.equal(cases.length,60);
    assert.ok(cases.every(c=>c.must.length===(name==='single'?1:2)));
  }
  const old=splits.includes(name)?null:read('benchmarks/sets/'+(name==='stress'?'stress-':'')+'records.json').predictions;
  const path=home+name+'.json';
  const records=record?[]:read(path);
  if(record||check){
    for(const [i,{id,text}] of cases.entries()){
      const answers={id};
      for(const [key,run] of Object.entries(models)){
        if(old&&key!=='current'){
          const row=old[key==='rules'?'lexical':'sets'][i];
          assert.equal(row.id,id);
          answers[key]=row.keys;
        }else answers[key]=fromResponse(await run(text));
      }
      if(record)records.push(answers);
      else assert.deepEqual(answers,records[i]);
    }
    if(record)save(out+name+'.json',records);
  }
  assert.equal(records.length,cases.length);
  const runs=Object.fromEntries(Object.keys(models).map(k=>[k,records.map((answer,i)=>{
    assert.equal(answer.id,cases[i].id);
    const matches=answer[k].map(s=>({key:s.replace(/^bg:/,''),role:s.startsWith('bg:')?'background':'main'}));
    return judge(cases[i],{matches});
  })]));
  const metrics=Object.fromEntries(Object.entries(runs).map(([k,arr])=>[k,summarize(arr)]));
  const slices=Object.fromEntries(Object.entries(Object.groupBy(runs.current,r=>r.category))
    .map(([c,group])=>[c,group.filter(r=>r.pass).length]));
  report[name]={metrics,slices,vsRules:pairedDelta(runs.rules,runs.current),vsPrevious:pairedDelta(runs.previous,runs.current)};
  rowsBySplit[name]={cases,runs};
  console.log(name,metrics.rules.hits,metrics.previous.hits,metrics.current.hits,slices,report[name].vsPrevious.interval95);
}
if(!record)assert.deepEqual(report,read(home+'results.json'));
save(out+'results.json',report);
save(out+'details.json',rowsBySplit);
