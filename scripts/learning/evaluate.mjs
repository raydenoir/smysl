import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { categories, validateCases, judge, summarize, pairedDelta } from '../evaluation/metrics.mjs';
import { read, hash, corpus } from './data.mjs';
import { home, verify, fixture } from './freeze.mjs';
import { parsePrompt } from '../../server/prompt-objects.mjs';
import { lexicalKeys } from '../../server/topics.mjs';
import { interpreter } from '../../server/semantic.mjs';
import { describe } from '../../server/learning/features.mjs';
import { createRanker, linearDecision } from '../../server/learning/predict.mjs';
import { withReview } from '../../server/learning/pipeline.mjs';
import { reviewer } from '../../server/learning/review.mjs';

const {spec,manifest}=verify();
const split='locked';
const cases=read(fixture);
validateCases(cases,[...corpus(),...read('tests/fixtures/ideas-selection.json')].map(r=>r.text));
for(const c of categories) assert.equal(cases.filter(r=>r.category===c).length,50);
const live=process.argv.includes('--live'), cpu=process.argv.includes('--cpu');
assert.ok(!(live && cpu));
const labels={
  lexical:'Правила', v3:'Гибрид v3', linear:'E5 · линейный отбор',
  mini:'MiniLM + бустинг', e5:'E5 + бустинг',
  standalone:'Qwen3 без черновика', review:(spec.id==='e5'?'E5':'MiniLM')+' + бустинг + Qwen3',
};
const chosen=spec.chosen;
const out='.cache/ml/';
mkdirSync(out,{recursive:true});
function save(name,value) {
  writeFileSync(out+name+'.json',JSON.stringify(value)+'\n');
}
const seal=hash(JSON.stringify(manifest));
async function measure() {
  const systems={
    lexical(text){
      const parsed=parsePrompt(text);
      return {matches:lexicalKeys(parsed).map(key=>({key,role:parsed.background.has(key)?'background':'main'}))};
    },
    v3:interpreter.interpret,
  };
  const encoders={};
  for(const name of ['mini','e5']){
    const model=createRanker(read('server/learning/'+name+'.json'),spec.config[name]);
    encoders[name]=model;
    systems[name]=model.interpret;
  }
  systems.linear=async text=>{
    const {input,ranking}=await encoders.e5.analyze(text);
    return linearDecision(input,ranking,spec.config.linear);
  };
  if(live){
    assert.equal(process.env.QWEN_ID,manifest.model,'Verify local GGUF before live measurement');
    const review=reviewer();
    systems.standalone=text=>review(text,{input:describe(text)});
    const propose=createRanker(read('server/learning/'+spec.id+'.json'),spec.reviewConfig);
    systems.review=withReview(propose,review,spec.route||'always',{strict:true}).interpret;
  }
  const record={seal,node:process.version,cpu:cpus()[0].model,model:live?manifest.model:null,predictions:{}};
  for(const [name,run] of Object.entries(systems)){
    // Only the text crosses the inference boundary. Score after ALL systems finish.
    await run('Время читать книги перед сном');
    const predictions=[];
    for(const {id,text} of cases) {
      const start=performance.now();
      const result=await run(text);
      const ms=+(performance.now()-start).toFixed(3);
      predictions.push({id,ms,keys:result.matches.map(m=>(m.role==='background'?'bg:':'')+m.key),
        automatic:result.confidence==='confident',llm:result.method==='qwen3'});
    }
    record.predictions[name]=predictions;
    console.log(name,predictions.length);
  }
  save(live?'records':'cpu-records',record);
  return record;
}

const record=live||cpu?await measure():read(home+'records.json');
assert.equal(record.seal,seal);
if(!cpu) assert.equal(record.model,manifest.model);
const runs={};
for(const [name,label] of Object.entries(labels)){
  if(cpu&&['standalone','review'].includes(name))continue;
  const predictions=record.predictions[name];
  assert.equal(predictions.length,cases.length);
  const rows=predictions.map(({id,ms,keys,automatic,llm},i)=>{
    assert.equal(id,cases[i].id);
    assert.ok(Number.isFinite(ms)&&ms>=0);
    const matches=keys.map(key=>({key:key.replace(/^bg:/,''),role:key.startsWith('bg:')?'background':'main'}));
    return {...judge(cases[i],{matches,confidence:automatic?'confident':'tentative'}),ms,llm};
  });
  const latency=rows.map(r=>r.ms).sort((a,b)=>a-b);
  const percentile=p=>latency[Math.ceil(p*latency.length)-1];
  runs[name]={label,metrics:summarize(rows),latency:{p50:percentile(.5),p95:percentile(.95)},
    calls:rows.filter(r=>r.llm).length,
    slices:Object.fromEntries(categories.map(c=>[c,summarize(rows.filter(r=>r.category===c))])),rows};
}
console.table(Object.entries(runs).map(([name,r])=>({name,hits:r.metrics.hits,calls:r.calls,
  ...Object.fromEntries(categories.map(c=>[c,r.slices[c].hits])),...r.latency})));
if(cpu) {
  const reference=read(home+'records.json');
  assert.equal(reference.seal,seal);
  for(const name of Object.keys(runs)){
    const predictions=r=>r.predictions[name].map(({id,keys,automatic})=>({id,keys,automatic}));
    assert.deepEqual(predictions(record),predictions(reference),name+' CPU prediction drift');
  }
  console.log('CPU predictions reproduced');
} else {
  const comparisons=Object.fromEntries(Object.keys(runs).filter(k=>k!==chosen)
    .map(name=>[name,pairedDelta(runs[name].rows,runs[chosen].rows)]));
  const achieved=runs[chosen].metrics.strict>=.9 && comparisons.lexical.interval95[0]>0;
  console.log({chosen,achieved,lexical:comparisons.lexical,v3:comparisons.v3});
  const header={chosen,split,hash:manifest.blind,achieved,comparisons};
  const summary={...header,record:hash(JSON.stringify(record)),runs:Object.fromEntries(
    Object.entries(runs).map(([name,{rows,...run}])=>[name,run]))};
  if(!live)assert.deepEqual(summary,read(home+'results.json'));
  writeFileSync(out+'results.json',JSON.stringify(summary,null,2)+'\n');
  save('locked',{...header,cases,runs});
}
