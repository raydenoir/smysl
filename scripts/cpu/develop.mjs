import { writeFileSync } from 'node:fs';
import { read, hash } from '../learning/data.mjs';
import { judge, summarize, validateCases, categories } from '../evaluation/metrics.mjs';
import { selectionFile } from './overlap.mjs';
import { training } from './data.mjs';
import { embeddings } from './extract.mjs';
import { scorer } from '../../server/cpu/pool.mjs';
import { structure, dictionary, choose } from '../../server/cpu/predict.mjs';
import { createRanker } from '../../server/learning/predict.mjs';
import { interpreter } from '../../server/semantic.mjs';

const rows=read(selectionFile);
const train=training();
validateCases(rows,train.map(r=>r.text));
const model=read('.cache/cpu/model.json');
if(model.meta.training!==hash(JSON.stringify(train)))throw Error('Training fingerprint mismatch');
const gru=read('.cache/cpu/slots.json');
const samples=await embeddings(rows);
const score=scorer(model,read('server/learning/e5.json'));
const inputs=samples.map(s=>s.input);
const tagged=inputs.map((input,i)=>structure(rows[i].text,input,gru));
const lists=samples.map(score);
const candidates=[];
function add(name,answers,config){
  const judgments=answers.map((answer,i)=>judge(rows[i],answer));
  const result={name,hits:summarize(judgments).hits,
    ...Object.fromEntries(categories.map(c=>[c,summarize(judgments.filter(r=>r.category===c)).hits]))};
  candidates.push({result,judgments,config});
}
add('lexical',inputs.map(dictionary));
const previous=createRanker(read('server/learning/e5.json'),read('server/learning/selection.json').config.e5);
for(const [name,provider] of [['v3',interpreter],['e5',previous]]){
  const results=[];
  for(const {text} of rows)results.push(await provider.interpret(text));
  add(name,results);
}
add('slots',tagged.map(dictionary));
for(const [name,values] of [['semantic',inputs],['cpu',tagged]]){
  for(const relations of [false,true,'semantic']) for(const blend of [0,.5])for(const guard of [false,true])for(const countWeight of [0,.5])for(const threshold of [.5,.3,.7])for(const extra of [.6,.4,.7,.8])for(const literal of [.2,0,.5]){
    const config={threshold,extra,literal,countWeight,guard,blend,relations};
    add(name,values.map((input,i)=>choose(input,lists[i],config)),config);
  }
}
const best=Object.keys(Object.groupBy(candidates,c=>c.result.name)).map(name=>
  candidates.filter(c=>c.result.name===name).sort((a,b)=>b.result.hits-a.result.hits)[0]);
const winner=best.toSorted((a,b)=>b.result.hits-a.result.hits)[0];
console.table(best.map(c=>({...c.result,config:JSON.stringify(c.config)})));
if(!best.some(c=>c.config?.countWeight))delete model.heads;
writeFileSync('.cache/cpu/ranker.json',JSON.stringify(model)+'\n');
const spec={chosen:winner.result.name,trials:candidates.length,models:best.map(c=>({...c.result,config:c.config})),
  weights:hash(JSON.stringify(model)),slots:hash(JSON.stringify(gru)),training:model.meta.training};
writeFileSync('.cache/cpu/selection.json',JSON.stringify(spec,null,2)+'\n');
writeFileSync('.cache/cpu/dev.json',JSON.stringify({best,inputs,tagged,lists}));
if(process.argv.includes('--errors')){
  for(const [i,r] of rows.entries()){
    if(winner.judgments[i].pass)continue;
    console.log(r.id, r.text, r.must.map(opts=>opts.join('|')).join('/')||'-','=>',
      winner.judgments[i].keys.join('/')||'-', lists[i].slice(0,3).map(k=>k.key+' '+k.p.toFixed(2)).join(', '));
  }
}
