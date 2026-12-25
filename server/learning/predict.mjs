import { labels, projection, describe, candidates, relevance } from './features.mjs';
import { encoders, makeEncoder } from './encoder.mjs';
import { objectNames } from '../concepts.mjs';

export function scorer(weights) {
  const {meta,linear,fusion}=weights;
  const encoder=encoders[meta.id];
  if(!Object.hasOwn(encoders,meta.id)||meta.revision!==encoder.revision ||
    encoder.dimension!==linear.dimension || meta.dimension!==encoder.dimension || meta.model!==encoder.model ||
    JSON.stringify(weights.labels)!==JSON.stringify(labels))
    throw Error('Incompatible model artifact');
  const project=projection(linear);
  return (input,vectors)=>{
    const ranking=candidates(input,vectors,project);
    const pool=ranking.sort((a,b)=>b.best-a.best).slice(0,7).map(r=>r.key);
    const shortlist=new Set([...pool,...input.lexical,...input.included]);
    return ranking.filter(r=>shortlist.has(r.key)).map(({key,features,dense,best})=>({
      key,p:relevance(features,fusion),dense,best,
    })).sort((a,b)=>b.p-a.p);
  };
}

export function asResult(input,keys,method='ranker') {
  const matches=[...new Set(keys)].filter(k=>!input.excluded.includes(k)).slice(0,6).map(key=>({
    key,name:objectNames[key],role:input.background.includes(key)?'background':'main',
    supporting:false, reason:input.included.includes(key)?'Предмет назван в запросе.':
      'Модель сопоставила тему с примерами из обучающей выборки.',
  }));
  return {source:'semantic',method,confidence:'tentative',matches};
}

export function decide(input,ranking,options) {
  const {threshold=.5, fallback=threshold, extras=threshold, keepLiteral=true}=options;
  if(input.included.length>6) return asResult(input,[]);
  const locked=keepLiteral ? input.included : [];
  if(input.only || (locked.length && !input.residual)) return asResult(input,input.included);
  const keys=[...locked];
  const rest=ranking.filter(r=>!input.excluded.includes(r.key)&&!keys.includes(r.key));
  for (const {key,p} of rest) {
    if(p<(keys.length?extras:threshold)) continue;
    if(keys.length>=Math.min(locked.length+3,6)) break;
    keys.push(key);
  }
  if(!keys.length && rest[0]?.p>=fallback) keys.push(rest[0].key);
  return asResult(input,keys);
}

// Ablate the learned fusion while keeping the same shortlist and parser.
export function linearDecision(input,ranking,config) {
  const raw=ranking.map(row=>({key:row.key,p:row.best})).sort((a,b)=>b.p-a.p);
  return decide(input,raw,config);
}

export function createRanker(weights,options={},encode) {
  const score=scorer(weights);
  encode ??= makeEncoder(weights.meta.id);
  const cache=new Map();
  let queue=Promise.resolve();
  async function analyze(text) {
    if(typeof text!=='string'||!text.trim()||text.length>200) throw Error('Invalid prompt');
    const input=describe(text);
    const vectors=await encode(input.views);
    const ranking=score(input,new Map(input.views.map((s,i)=>[s,vectors[i]])));
    return {input,ranking,result:decide(input,ranking,options)};
  }
  return {
    analyze,
    interpret(text) {
      const result=queue.then(async()=>{
        if(cache.has(text)) return structuredClone(cache.get(text));
        const {result}=await analyze(text);
        if(cache.size>=100) cache.delete(cache.keys().next().value);
        cache.set(text,result);
        return structuredClone(result);
      });
      queue=result.catch(()=>{});
      return result;
    },
  };
}
