import { writeFileSync } from 'node:fs';
import { read, hash } from '../learning/data.mjs';
import { judge, categories } from '../evaluation/metrics.mjs';
import { path, development, prepare } from './data.mjs';
import { decide, rankSets } from '../../server/sets/predict.mjs';
import { asResult } from '../../server/learning/predict.mjs';
import { projection } from '../../server/learning/features.mjs';

const rows=development(), model=read(path+'model.json');
const contexts=await prepare(rows,Array(rows.length).fill(projection(model.auxiliary)));
const ranks=contexts.map(sample=>rankSets(sample,model));
const runs=[];
function evaluate(config,pick){
  const results=contexts.map((s,i)=>judge(rows[i],asResult(s.input,pick(s,i))));
  const hits=results.filter(r=>r.pass);
  const summary={hits:hits.length,...Object.fromEntries(categories.map(c=>[c,hits.filter(r=>r.category===c).length])),
    selection:results.slice(0,150).filter(r=>r.pass).length,dev:results.slice(150).filter(r=>r.pass).length};
  runs.push({config,summary,results});
}
evaluate(null,s=>s.draft);
for(const context of [0,1.5,3,5])for(const cost of [0,.5,-.5,1])for(const anchor of [0,.5]){
  const config={cost,anchor,context};
  evaluate(config,(s,i)=>decide(s,ranks[i],config));
}
console.table(runs.map(r=>({...r.config,...r.summary})));
const selected=runs.slice(1).sort((a,b)=>b.summary.hits-a.summary.hits)[0];
const spec={chosen:'sets',config:selected.config,development:hash(JSON.stringify(rows)),model:hash(JSON.stringify(model)),
  trials:runs.map(({config,summary})=>({config,...summary}))};
writeFileSync(path+'selection.json',JSON.stringify(spec,null,2)+'\n');
writeFileSync(path+'dev.json',JSON.stringify({contexts,ranks,results:selected.results}));
if(process.argv.includes('--errors')){
  for(const [i,r] of selected.results.entries()){
    if(r.pass)continue;
    const c=contexts[i],truth=rows[i].must.map(v=>v.join('|')).join(',');
    const top=c.rows.slice(0,3).map(v=>v.key+' '+v.mean.toFixed(2)+'/'+v.strength.toFixed(2));
    console.log(i,rows[i].text,truth||'-','=>',r.keys.join(',')||'-','draft',c.draft.join(',')||'-',top.join(' '));
  }
}
