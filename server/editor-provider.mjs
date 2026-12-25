import { createInterpretProvider as primary } from './active.mjs';
import { makeContextEncoder } from './cpu/encode.mjs';
import { describe, projection } from './learning/features.mjs';
import { asResult } from './learning/predict.mjs';
import { createEvidence, fragments, parse } from './sets/features.mjs';
import { createSets, explicit, rankSets } from './sets/predict.mjs';
import weights from './cpu/ranker.json' with { type: 'json' };
import prior from './learning/e5.json' with { type: 'json' };
import gru from './cpu/slots.json' with { type: 'json' };
import base from './cpu/selection.json' with { type: 'json' };
import model from './sets/model.json' with { type: 'json' };

// Keep the learned order. Length and cardinality already enter the trees.
// The original v6 calibration is used only when replaying the old experiment.
export const livePolicy=Object.freeze({cost:0,context:0,anchor:0});

// Only an explicit second request opens the ranked alternatives. Neither the
// default answer nor its recorded feedback proposal is modified.
export function alternatives(input,first,ranked){
  if(!first.matches.length||input.only||explicit(input))return [];
  const id=keys=>[...keys].sort().join(',');
  const original=id(first.matches.map(m=>m.key));
  return ranked.slice(0,3)
    .filter(({keys})=>keys.length&&id(keys)!==original&&
      !keys.some(k=>input.excluded.includes(k)||input.suppressed.includes(k)))
    .slice(0,2).map(({keys})=>asResult(input,keys,'sets-v6'));
}

export function createEditorProvider(config=process.env,encoder,decision=livePolicy){
  const mode=config.INTERPRET_PROVIDER || (config.TYPESAFE_API_KEY?'jev':'ranker');
  if(mode!=='ranker')return primary(config);
  const encode=encoder??makeContextEncoder(config.MODEL_CACHE_DIR);
  const engine=createSets(model,decision,encode);
  const auxiliary=projection(model.auxiliary);
  const policy=base.models.find(row=>row.name==='cpu').config;
  const evidence=createEvidence(weights,prior,gru,policy,model.vocab);
  const pending=new Map();
  let queue=Promise.resolve();
  async function findAlternatives(text){
    const first=await engine.interpret(text);
    const input=describe(text);
    const parsed=parse(text,input,gru);
    if(!first.matches.length||parsed.only||explicit(parsed))return [];
    const views=await encode(input.views);
    const words=fragments(parsed);
    const isolated=words.length?await encode(words):[];
    const sample=evidence(text,{input,means:views.map(s=>s.mean),tokens:views[0].tokens},
      isolated.map(s=>s.mean),auxiliary);
    return alternatives(parsed,first,rankSets(sample,model));
  }
  return {...engine,async variants(text){
    if(pending.has(text))return structuredClone(await pending.get(text));
    if(pending.size>=8)throw Error('Local inference busy');
    const task=queue.then(()=>findAlternatives(text));
    pending.set(text,task);
    queue=task.catch(()=>{});
    try{return await task;}finally{pending.delete(text);}
  }};
}
