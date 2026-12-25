import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import assert from 'node:assert/strict';
import { parsePrompt } from '../../server/prompt-objects.mjs';
import { lexicalKeys } from '../../server/topics.mjs';
import { interpreter } from '../../server/semantic.mjs';
import { createRanker } from '../../server/learning/predict.mjs';
import { describe } from '../../server/learning/features.mjs';
import { createInterpretProvider } from '../../server/providers.mjs';
import { createInterpretProvider as active } from '../../server/active.mjs';
import { parse } from '../../server/sets/features.mjs';
import { choose, dictionary } from '../../server/cpu/predict.mjs';
import { scorer } from '../../server/cpu/pool.mjs';
import { makeContextEncoder } from '../../server/cpu/encode.mjs';
import { policy, weights } from './data.mjs';
import { categories, judge, pairedDelta, summarize } from '../evaluation/metrics.mjs';
import { read, hash } from '../learning/data.mjs';
import { home, verify } from './freeze.mjs';
import { file as fixture } from './overlap.mjs';

const {seal,spec}=verify();
const {chosen}=spec;
const replay=process.argv.includes('--replay');
const check=process.argv.includes('--check');
const stress=process.argv.includes('--stress');
assert.ok(!(replay && check));
const split=stress?'sets-stress':'sets-blind';
const file=fixture(stress?'stress':'blind');
const cases=read(file);
const fingerprint=hash(readFileSync(file));
const labels={
  lexical:'Исходные правила',v3:'Гибрид v3',e5:'Прежняя E5',slots:'Правила + BiGRU',
  cpu:'CPU v5',draft:'CPU v5 с новым разбором',sets:'Наборы v6',
};
const out='.cache/sets/';
mkdirSync(out,{recursive:true});
const stem=stress?'stress-':'';
const save=(name,value)=>writeFileSync(out+stem+name+'.json',JSON.stringify(value)+'\n');
async function collect(){
  const controls=read('server/learning/selection.json');
  const old=read('server/learning/e5.json');
  const gru=read('server/cpu/slots.json');
  const score=scorer(weights,old);
  const encode=makeContextEncoder();
  const methods={
    lexical(text){
      const parsed=parsePrompt(text);
      return {matches:lexicalKeys(parsed).map(key=>({key,role:parsed.background.has(key)?'background':'main'}))};
    },
    v3:interpreter.interpret,
    e5:createRanker(old,controls.config.e5).interpret,
    slots:text=>dictionary(parse(text,describe(text),gru)),
    async draft(text){
      const input=describe(text);
      const views=await encode(input.views);
      const ranked=score({input,means:views.map(s=>s.mean),tokens:views[0].tokens});
      return choose(parse(text,input,gru),ranked,policy);
    },
    sets:active({INTERPRET_PROVIDER:'ranker',MODEL_CACHE_DIR:process.env.MODEL_CACHE_DIR}).interpret,
    cpu:createInterpretProvider({INTERPRET_PROVIDER:'ranker',MODEL_CACHE_DIR:process.env.MODEL_CACHE_DIR}).interpret,
  };
  const predictions={};
  // All inference functions receive text alone. Collect the complete
  // response sets before calculating any quality metrics.
  for(const [name,run] of Object.entries(methods)){
    await run('Время читать книги перед сном');
    const replies=[];
    for(const {id,text} of cases){
      const start=performance.now();
      const answer=await run(text);
      const ms=+(performance.now()-start).toFixed(3);
      if(name==='cpu')assert.equal(answer.method,'cpu-v5');
      if(name==='sets')assert.equal(answer.method,'sets-v6');
      const keys=answer.matches.map(m=>(m.role==='background'?'bg:':'')+m.key);
      replies.push({id,keys,ms,automatic:answer.confidence==='confident'});
    }
    predictions[name]=replies;
    console.log(name,replies.length);
  }
  return {seal,split,hash:fingerprint,node:process.version,cpu:cpus()[0].model.trim(),predictions};
}
const reference=()=>read(home+stem+'records.json');
const record=replay?reference():await collect();
assert.equal(record.seal,seal);
assert.equal(record.split,split);
assert.equal(record.hash,fingerprint);
if(!replay)save(check?'repeat':'records',record);
if(check){
  const outputs=r=>Object.fromEntries(Object.entries(r.predictions)
    .map(([k,arr])=>[k,arr.map(({ms,...reply})=>reply)]));
  assert.deepEqual(outputs(record),outputs(reference()),'Response drift');
}
const runs={};
for(const [name,label] of Object.entries(labels)){
  const values=record.predictions[name];
  assert.equal(values.length,cases.length);
  const rows=values.map(({id,keys,ms,automatic},i)=>{
    assert.equal(id,cases[i].id);
    assert.ok(Number.isFinite(ms)&&ms>=0);
    const matches=keys.map(k=>({key:k.replace(/^bg:/,''),role:k.startsWith('bg:')?'background':'main'}));
    return {...judge(cases[i],{matches,confidence:automatic?'confident':'tentative'}),ms};
  });
  const sorted=rows.map(r=>r.ms).sort((a,b)=>a-b);
  const percentile=q=>sorted[Math.ceil(q*rows.length)-1];
  runs[name]={label,metrics:summarize(rows),latency:{p50:percentile(.5),p95:percentile(.95)},
    slices:Object.fromEntries(categories.map(c=>[c,summarize(rows.filter(r=>r.category===c))])),rows};
}
const comparisons=Object.fromEntries(Object.keys(runs).filter(k=>k!==chosen)
  .map(k=>[k,pairedDelta(runs[k].rows,runs[chosen].rows)]));
const slices=runs[chosen].slices;
const achieved=stress ? slices.multi.hits>=45&&slices.multi.hits>runs.cpu.slices.multi.hits&&
  slices.figurative.hits>=runs.cpu.slices.figurative.hits-2 :
  runs[chosen].metrics.strict>=.9&&comparisons.lexical.interval95[0]>0;
const header={chosen,split,hash:fingerprint,achieved,comparisons};
const summary={...header,record:hash(JSON.stringify(record)),
  runs:Object.fromEntries(Object.entries(runs).map(([name,{rows,...run}])=>[name,run]))};
if(replay)assert.deepEqual(summary,read(home+stem+'results.json'));
if(!check){
  writeFileSync(out+stem+'summary.json',JSON.stringify(summary,null,2)+'\n');
  save('results',{...header,cases,runs});
}
console.table(Object.entries(runs).map(([name,r])=>({name,hits:r.metrics.hits,
  ...Object.fromEntries(categories.map(c=>[c,r.slices[c].hits])),...r.latency})));
console.log({chosen,achieved,lexical:comparisons.lexical,cpu:comparisons.cpu,slots:comparisons.slots});
