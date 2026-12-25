import { writeFileSync } from 'node:fs';
import { read,corpus } from './data.mjs';
import { createRanker,decide,asResult,linearDecision } from '../../server/learning/predict.mjs';
import { describe } from '../../server/learning/features.mjs';
import { interpreter } from '../../server/semantic.mjs';
import { categories, validateCases, judge, summarize } from '../evaluation/metrics.mjs';

const rows=read('tests/fixtures/ideas-selection.json');
validateCases(rows,corpus().map(r=>r.text));
const predictions={};
const inputs=rows.map(r=>describe(r.text));
const evaluate=async (id,callback)=>{
  const decisions=[];
  for(const [i,row] of rows.entries()) decisions.push(judge(row,await callback(row,i)));
  predictions[id]=decisions;
  return summarize(decisions).hits;
};
const totals=[];
function show(name) {
  const relevant=predictions[name];
  totals.push({name,total:summarize(relevant).hits,...Object.fromEntries(categories.map(cat=>[cat,summarize(relevant.filter(r=>r.category===cat)).hits]))});
}
await evaluate('lexical',(_,i)=>asResult(inputs[i],inputs[i].lexical));
await evaluate('v3',r=>interpreter.interpret(r.text));
show('lexical');show('v3');
const options=[];
const details={};
for(const id of ['mini','e5']) {
  const ranker=createRanker(read('.cache/ml/'+id+'/weights.json'));
  const scores=[];
  for(const row of rows) scores.push((await ranker.analyze(row.text)).ranking);
  details[id]=scores;
  if(id==='e5'){
    const linear=[];
    for (const threshold of [.1,.2,.3]) for (const extras of [.2,.3,.4]) for(const keepLiteral of [true,false]){
      const name=['linear',threshold,extras,keepLiteral?'keep':'soft'].join('-');
      const config={threshold,extras,keepLiteral};
      const hits=await evaluate(name,(_,i)=>linearDecision(inputs[i],scores[i],config));
      linear.push({name,hits,config});
    }
    const best=linear.sort((a,b)=>b.hits-a.hits)[0];
    options.push({id:'linear',...best});
    show(best.name);
  }
  const grid=[];
  for(const threshold of [.3,.5,.7]) for(const extras of [.45,.65,.85]) for(const keepLiteral of [true,false]){
    const name=[id, threshold, extras,keepLiteral?'keep':'soft'].join('-');
    const config={threshold,extras,keepLiteral};
    const hits=await evaluate(name,(_,i)=>decide(inputs[i],scores[i],config));
    grid.push({name,hits,config});
  }
  grid.sort((a,b)=>b.hits-a.hits);
  const win=grid[0];
  options.push({id,...win});
  show(win.name);
}
console.table(totals);
const selected=Object.fromEntries(options.map(r=>[r.id,predictions[r.name]]));
writeFileSync('.cache/ml/dev.json',JSON.stringify({options,inputs,details,selected,lexical:predictions.lexical,v3:predictions.v3}));
if(process.argv.includes('--errors')) {
  for(const [i,r] of rows.entries()) if (!selected.e5[i].pass||!selected.mini[i].pass) {
    const report=row=>(row[i].pass?'✓':row[i].keys.join('+')||'∅');
    console.log(r.id,r.text,r.must.map(g=>g.join('|')).join('+')||'∅','→',...[predictions.lexical,predictions.v3,selected.mini,selected.e5].map(report));
  }
}
