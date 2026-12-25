import { asResult } from '../learning/predict.mjs';
import { describe, projection } from '../learning/features.mjs';
import { admissible, createEvidence, fragments, parse, proposals, setFeatures } from './features.mjs';
import weights from '../cpu/ranker.json' with { type: 'json' };
import prior from '../learning/e5.json' with { type: 'json' };
import gru from '../cpu/slots.json' with { type: 'json' };
import spec from '../cpu/selection.json' with { type: 'json' };

const policy=spec.models.find(row=>row.name==='cpu').config;
export function logit({trees},vector){
  let score=0;
  for(const tree of trees){
    let node=0;
    while(tree[node].length>1){
      const [j,t,left,right]=tree[node];
      node=Math.fround(vector[j])<=t?left:right;
    }
    score+=tree[node][0];
  }
  return score;
}

export function rankSets(sample,model){
  return proposals(sample).map(keys=>({
    keys,score:logit(model,setFeatures(sample,keys)),
  })).sort((a,b)=>b.score-a.score);
}

export function explicit(input){
  if(input.included.length>6)return [];
  if((input.only&&(input.structured||input.included.length>1))||
    (!input.residual&&input.included.length))return input.included;
  return null;
}

export function decide(sample,sets,{cost=0,anchor=0,context=0}={}){
  const {input,draft}=sample;
  const fixed=explicit(input);
  if(fixed)return fixed;
  const detailed=Math.min(1,Math.max(0,(input.words-6)/4));
  const named=input.included.length;
  // An isolated word can restore a missing theme but is unreliable when
  // the parser explicitly rejected the noun sense in its surrounding text.
  const homonym=input.suppressed.some(k=>k!=='clock');
  const caution=Math.max(detailed,Number(named>0),Number(input.structured));
  let best=-Infinity, answer=input.included;
  for(const {keys,score} of sets){
    if(!admissible(input,keys))continue;
    if(homonym&&!named&&keys.length&&keys.every(k=>input.suppressed.includes(k)||!input.cue.includes(k)))continue;
    const same=keys.length===draft.length&&keys.every(k=>draft.includes(k));
    const added=keys.some(k=>!draft.includes(k));
    const extra=Math.max(0,keys.length-Math.max(named,1));
    // Keep independently supported topics in an edit (e.g. a theme plus
    // a named background). Longer, incidental descriptions cost more.
    const secondary=sample.rows.filter(r=>keys.includes(r.key)&&!r.literal);
    const supported=secondary.every(r=>r.mean>=.4&&(r.cue||r.strength>=.5));
    const extraRisk=supported&&named?0:Math.max(detailed,Number(named>0));
    const restoresName=keys.length===1&&named&&input.included.includes(keys[0]);
    const risk=extra*extraRisk+Number(added&&!draft.length)*caution*(restoresName ? .5 : 1);
    const adjusted=score-cost*extra-context*risk+anchor*Number(same);
    if(adjusted>best){
      best=adjusted;
      answer=keys;
    }
  }
  return [...input.included.filter(k=>answer.includes(k)),...answer.filter(k=>!input.included.includes(k))];
}

export function createSets(model,config,encode){
  const evidence=createEvidence(weights,prior,gru,policy,model.vocab);
  const auxiliary=projection(model.auxiliary);
  const cache=new Map();
  let queue=Promise.resolve(),pending=0;
  async function run(text){
    if(cache.has(text))return structuredClone(cache.get(text));
    const input=describe(text);
    const parsed=parse(text,input,gru);
    const fixed=explicit(parsed);
    let keys=fixed;
    if(!fixed){
      const views=await encode(input.views);
      const words=fragments(parsed);
      const isolated=words.length?await encode(words):[];
      const sample=evidence(text,{input,means:views.map(s=>s.mean),tokens:views[0].tokens},isolated.map(s=>s.mean),auxiliary);
      keys=decide(sample,rankSets(sample,model),config);
    }
    const result=asResult(parsed,keys,'sets-v6');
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
