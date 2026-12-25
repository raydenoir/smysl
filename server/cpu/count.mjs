import { relevance } from '../learning/features.mjs';

// Predict P(number of requested labels >= k). Use only fold-held-out
// projections, never the predictions of fusion fitted to the same examples.
export function countFeatures(input,pool){
  const features=[];
  for(const column of [0,2,8,10,29,30]){
    const scores=pool.map(r=>r.features[column]).sort((a,b)=>b-a);
    features.push(...scores.slice(0,4),scores[0]-scores[1],scores[1]-scores[2]);
  }
  const f=pool[0].features;
  const text=input.views[0];
  const count=pattern=>(text.match(pattern)||[]).length;
  return [...features,f[12],f[15],f[33],f[36],input.lexical.length,input.cue.length,
    input.included.length,input.excluded.length,input.words,+input.only,+input.directive,
    count(/\s(?:и|затем|с|плюс|со|вместе|заодно|одновременно|или|между)\s/g),
    count(/[,:;.!?+]/g),count(/\s(?:как|ведь|когда|словно|будто|чтобы|ради|где)\s/g),
    +/(?:^|\s)(?:два|две|три|обе|пару|вместе|сразу|обоих|оба|рядом)(?:\s|$)/.test(text)];
}
export const cardinalities=(input,pool,heads)=>{
  const features=countFeatures(input,pool);
  return heads.map(head=>relevance(features,head));
};
