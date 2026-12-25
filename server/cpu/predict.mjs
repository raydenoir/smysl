import { describe } from '../learning/features.mjs';
import { asResult } from '../learning/predict.mjs';
import { scan, slots, vocabulary } from './slots.mjs';
import { scorer } from './pool.mjs';
import { makeContextEncoder } from './encode.mjs';

// The same structural adapter is also evaluated on the frozen dictionary.
// Only reinterpret noun occurrences already identified by the original parser.
export function structure(text,input,gru) {
  const ordinary={...input,structured:false};
  const known=new Set([...input.included,...input.excluded]);
  if(!known.size) return ordinary;
  const markers=scan(text).map(t=>t.symbol);
  const edit=markers.some(s=>['remove','ban','replace','instead','without','not','neither','back','ground'].includes(s));
  if(!edit && !input.excluded.length && !input.background.length)return ordinary;
  const mentions=slots(text,gru).filter(o=>known.has(o.key));
  if(!mentions.length)return ordinary;
  const excluded=new Set(input.excluded), background=new Set(input.background);
  const last=new Map(mentions.map(m=>[m.key,m]));
  for(const {key,main,back,ban} of last.values()){
    if(ban>.7) excluded.add(key);
    else if(excluded.has(key) && main+back>.98 && markers.some(s=>s==='keep'||s==='foreground'||s==='replace')) excluded.delete(key);
    if(back>.55)background.add(key);
    if(main>.98 && markers.includes('foreground'))background.delete(key);
  }
  const included=[...known].filter(k=>!excluded.has(k));
  return {...input,structured:true, included,excluded:[...excluded],background:[...background],
    lexical:[...new Set([...included,...input.lexical])].filter(k=>!excluded.has(k))};
}

export function dictionary(input){
  return asResult(input,input.lexical);
}

export function choose(input,ranking,config){
  const {threshold,extra,literal,countWeight=0,guard=false,blend=0,relations=false}=config;
  if(blend) ranking=ranking.map(row=>({...row,p:row.p*(1-blend)+row.prior*blend})).sort((a,b)=>b.p-a.p);
  if(input.included.length>6)return asResult(input,[]);
  if(input.included.length && !input.residual)return asResult(input,input.included);
  const proposed=new Set();
  const mustKeep=input.structured||input.included.length>=2;
  // When neither encoder evidence nor the empty-class margin support
  // a sense, an isolated noun match may be a homonym.
  const unsupported=row=>guard && row.local<0 && row.reject>0;
  for(const key of input.included){
    const row=ranking.find(r=>r.key===key);
    if(mustKeep || (row.p>=literal && !unsupported(row)))proposed.add(key);
  }
  if(input.only)return asResult(input,[...proposed]);
  // Coordinated phrases carry stronger evidence of multiple topics than
  // an adjective or a property of a single named object.
  const related=mustKeep||/(?:[,;+:]|\s(?:и|с|со|вместе|плюс|рядом|между|для|или)\s)/.test(input.views[0]);
  for(const row of ranking){
    const {key,p,counts}=row;
    if(input.excluded.includes(key)||proposed.has(key))continue;
    if(unsupported(row))continue;
    const support=counts[proposed.size]??0;
    // In short headings two strong themes can be conveyed by two words.
    // Longer descriptions more often mention incidental details.
    const concise=input.words<=6 && (!input.included.length || related);
    const supported=input.structured && input.cue.includes(key) || concise && row.local>0 &&
      (related || input.cue.length>1 || row.local>2);
    const bonus=relations==='semantic' ? (supported ? .2 : 0) : (relations && related ? .1 : 0);
    const adjusted=p + countWeight * (support-.5) + (proposed.size ? bonus : 0);
    if(guard && proposed.size && row.local<0 && !input.structured && !(related && row.prior>.5))continue;
    if(adjusted<(proposed.size?extra:threshold))continue;
    if(proposed.size>=Math.min(6,input.included.length+3))break;
    proposed.add(key);
  }
  return asResult(input,[...proposed]);
}

export function createCPU(weights,gru,config,encode=makeContextEncoder(),prior) {
  if(config.blend && !prior)throw Error('Missing second projection');
  const score=scorer(weights,config.blend?prior:null);
  if(gru && JSON.stringify(gru.vocabulary)!==JSON.stringify(vocabulary))throw Error('Invalid slot vocabulary');
  const cache=new Map();
  let queue=Promise.resolve();
  let pending=0;
  async function run(text){
    if(cache.has(text))return structuredClone(cache.get(text));
    const input=describe(text);
    const parsed=gru?structure(text,input,gru):input;
    const vectors=await encode(input.views);
    const ranked=score({input,means:vectors.map(r=>r.mean),tokens:vectors[0].tokens});
    const result={...choose(parsed,ranked,config),method:'cpu-v5'};
    if(cache.size>=100)cache.delete(cache.keys().next().value);
    cache.set(text,result);
    return structuredClone(result);
  }
  return {async interpret(text){
    if(typeof text!=='string'||!text.trim()||text.length>200)throw Error('Invalid prompt');
    if(pending>=16)throw Error('Local inference busy');
    pending++;
    const task=queue.then(()=>run(text));
    queue=task.catch(()=>{});
    try{return await task;}finally{pending--;}
  }};
}
