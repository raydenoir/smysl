import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { read, hash, corpus } from './data.mjs';
import { judge, summarize, categories } from '../evaluation/metrics.mjs';
import { decide } from '../../server/learning/predict.mjs';
import { needsReview } from '../../server/learning/pipeline.mjs';

const rows=read('tests/fixtures/ideas-selection.json');
const dev=read('.cache/ml/dev.json');
const broad={threshold:.3,extras:.45,keepLiteral:true};
const direct=read('.cache/ml/standalone-dev.json');
const config=Object.fromEntries(dev.options.map(m=>[m.id,m.config]));
const {id}=dev.options.filter(m=>m.id!=='linear').toSorted((a,b)=>b.hits-a.hits)[0];
const scores=[];
function add(name,results,calls,route) {
  scores.push({name,hits:summarize(results).hits,calls,route,
    ...Object.fromEntries(categories.map(c=>[c,summarize(results.filter(r=>r.category===c)).hits]))});
}
add('lexical',dev.lexical,0);
add('v3',dev.v3,0);
for(const option of dev.options) add(option.id,dev.selected[option.id],0);
add('standalone',rows.map((r,i)=>{
  assert.equal(direct[i].id,r.id);
  return judge(r,direct[i].response);
}),rows.length);
for(const proposal of ['review','broad']){
 const drafts=read('.cache/ml/'+proposal+'-dev.json');
 const policy=proposal==='broad'?broad:config[id];
 for(const route of ['always','nonempty','uncertain']){
  let calls=0;
  const results=rows.map((r,i)=>{
    const input=dev.inputs[i], ranking=dev.details[id][i];
    const result=decide(input,ranking,policy);
    assert.equal(drafts[i].id,r.id);
    assert.deepEqual(result.matches.map(m=>[m.key,m.role]),drafts[i].draft);
    if(!needsReview({input,ranking,result},route))return judge(r,result);
    calls++;
    return judge(r,drafts[i].response);
  });
  add(proposal+'-'+route,results,calls,route);
 }
}
// Compare total strict hits. For ties use fewer calls to the 8B model,
// then the first listed system (rules and lightweight alternatives first).
const winner=scores.toSorted((a,b)=>b.hits-a.hits||a.calls-b.calls)[0];
console.table(scores);
const training=hash(JSON.stringify(corpus()));
const weights={};
for(const name of ['mini','e5']){
  const model=read('.cache/ml/'+name+'/weights.json');
  assert.equal(model.meta.training,training);
  weights[name]=hash(JSON.stringify(model));
}
const reviewConfig=winner.name.startsWith('broad-')?broad:config[id];
const selected={chosen:winner.route?'review':winner.name,route:winner.route,id,config,reviewConfig,scores,weights,training};
writeFileSync('.cache/ml/selection.json',JSON.stringify(selected,null,2)+'\n');
