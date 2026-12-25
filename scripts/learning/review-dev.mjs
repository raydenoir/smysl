import { writeFileSync } from 'node:fs';
import { read } from './data.mjs';
import { decide } from '../../server/learning/predict.mjs';
import { reviewer } from '../../server/learning/review.mjs';
import { judge, summarize, categories } from '../evaluation/metrics.mjs';

const rows=read('tests/fixtures/ideas-selection.json');
const dev=read('.cache/ml/dev.json');
const {id,config}=dev.options.filter(m=>m.id!=='linear').toSorted((a,b)=>b.hits-a.hits)[0];
const broad=process.argv.includes('--broad');
const proposal=broad?{threshold:.3,extras:.45,keepLiteral:true}:config;
const review=reviewer();
const standalone=process.argv.includes('--standalone');
const results=[];
for (const [i,row] of rows.entries()) {
  const input=dev.inputs[i], ranking=dev.details[id][i];
  const result=standalone ? undefined : decide(input,ranking,proposal);
  const t=performance.now();
  const response=await review(row.text,{input,ranking,result});
  results.push({id:row.id,draft:result?.matches.map(m=>[m.key,m.role]),response,ms:performance.now()-t});
  if(i%25===24)console.log(i+1);
}
writeFileSync('.cache/ml/'+(standalone?'standalone':broad?'broad':'review')+'-dev.json',JSON.stringify(results));
const judgments=rows.map((r,i)=>judge(r,results[i].response));
console.log('review',summarize(judgments).hits,...categories.map(c=>summarize(judgments.filter(r=>r.category===c)).hits));
