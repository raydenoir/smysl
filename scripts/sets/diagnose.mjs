import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { read } from '../learning/data.mjs';
import { judge } from '../evaluation/metrics.mjs';
import { prepare, path } from './data.mjs';
import { file } from './overlap.mjs';
import { verify, home } from './freeze.mjs';
import { projection } from '../../server/learning/features.mjs';
import { asResult } from '../../server/learning/predict.mjs';
import { rankSets, decide, explicit } from '../../server/sets/predict.mjs';
import { alternatives, createEditorProvider } from '../../server/editor-provider.mjs';

const {spec}=verify();
const model=read('server/sets/model.json');
const project=projection(model.auxiliary);
const report={};
// This command reconstructs the original v6 experiment, including its policy.
const served=process.argv.includes('--live') ? createEditorProvider({INTERPRET_PROVIDER:'ranker'},undefined,spec.config) : null;
for(const name of ['blind','stress']){
  const rows=read(file(name));
  const records=read(home+(name==='stress'?'stress-':'')+'records.json').predictions.sets;
  const samples=await prepare(rows,Array(rows.length).fill(project));
  const observations=[];
  for(const [i,row] of rows.entries()){
    const sample=samples[i];
    const {input}=sample;
    const fixed=explicit(input);
    let list=rankSets(sample,model);
    const chosen=decide(sample,list,spec.config);
    const answer=asResult(input,chosen,'sets-v6');
    assert.deepEqual(answer.matches.map(m=>(m.role==='background'?'bg:':'')+m.key),records[i].keys);
    const actual=judge(row,answer);
    const options=alternatives(input,answer,list);
    if(served){
      assert.deepEqual(await served.interpret(row.text),answer);
      assert.deepEqual(await served.variants(row.text),options);
    }
    // Post-hoc decomposition only. Never feed any label to the model.
    if(fixed)list=[{keys:fixed}];
    const valid=({keys})=>judge(row,asResult(input,keys)).pass;
    const at=list.findIndex(valid);
    observations.push({pass:actual.pass,reachable:at>=0,top:at===0,shortlist:at>=0&&at<3,
      offered:options.length>0,withOptions:actual.pass||options.some(option=>judge(row,option).pass),
      missing:!!actual.missed.length,excess:!!actual.extra.length,category:row.category});
  }
  const count=group=>Object.fromEntries(['pass','reachable','top','shortlist','offered','withOptions','missing','excess']
    .map(k=>[k,group.filter(r=>r[k]).length]));
  report[name]=Object.fromEntries(Object.entries(Object.groupBy(observations,r=>r.category))
    .map(([k,group])=>[k,{n:group.length,...count(group)}]));
  console.table(report[name]);
}
writeFileSync(path+'diagnosis.json',JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--check'))assert.deepEqual(report,read(home+'diagnosis.json'));
