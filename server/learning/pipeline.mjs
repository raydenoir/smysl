import { createRanker } from './predict.mjs';
import { makeEncoder } from './encoder.mjs';
import { reviewer } from './review.mjs';

// Clear literal lists and unambiguous single-topic predictions can skip the
// language model. Routing never sees the reference answer or category.
export function needsReview({input, ranking, result}, route) {
  if(route==='always') return true;
  if(!input.residual && input.included.length && !input.excluded.length) return false;
  if(input.background.length || input.excluded.length || input.only) return true;
  if(!result.matches.length) return false;
  if(route==='nonempty') return true;
  if(route!=='uncertain') throw Error('Unknown routing policy');
  return result.matches.length!==1 || input.included.length>0 || ranking[0].p<.9 || ranking[1].p>.1;
}

export function withReview(local, review, route, { strict=false }={}) {
  let pending=0;
  let queue=Promise.resolve();
  return {async interpret(text) {
    if(pending>=3) throw Error('Local inference busy');
    pending++;
    const task=queue.then(async()=>{
      const analysis=await local.analyze(text);
      if(!needsReview(analysis,route)) return analysis.result;
      try { return await review(text,analysis); }
      catch(error) {
        if(strict) throw error;
        return analysis.result;
      }
    });
    queue=task.catch(()=>{});
    try { return await task; }
    finally { pending--; }
  }};
}

export function learnedProvider(weights,config,{directory,port,route,strict}={}) {
  const local=createRanker(weights,config,makeEncoder(weights.meta.id,directory));
  if(!route) return local;
  return withReview(local,reviewer({port}),route,{strict});
}
