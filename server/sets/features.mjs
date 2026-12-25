import { labels, projection } from '../learning/features.mjs';
import { scorer } from '../cpu/pool.mjs';
import { choose, structure } from '../cpu/predict.mjs';
import { scan } from '../cpu/slots.mjs';

const skip = new Set(('как что когда если можно или мне нас всех нам для под про без при надо хочу нужно пусть '+
  'нужен нужна будет быть были еще только эту это тот его она здесь давай изобрази покажи нарисуй сделай добавь '+
  'пусть рядом вместо теперь уже обложка обложки картинка фон фоне плана плане переднем заднем').split(' '));
export function terms(text) {
  const words=text.toLowerCase().replaceAll('ё','е').match(/[\p{L}\d]+/gu)??[];
  return [...new Set(words.filter(w=>(w.length>=3||w==='ии'||w==='ai')&&!skip.has(w)))].slice(0,10);
}

// Fit prefix-to-label counts on the original training corpus only. Back off
// inflected words to the longest prefix with a dominant repeated sense.
export function vocabulary(rows) {
  const counts=new Map();
  for(const {text,keys} of rows){
    const stems=new Set();
    for(const word of terms(text)){
      for(let n=word.length;n>=Math.max(4,word.length-4);n--)stems.add(word.slice(0,n));
      stems.add(word);
    }
    for(const stem of stems){
      if(!counts.has(stem))counts.set(stem,new Map());
      const hist=counts.get(stem);
      for(const key of keys.length?keys:['none'])hist.set(key,(hist.get(key)??0)+1);
    }
  }
  return Object.fromEntries([...counts].map(([stem,hist])=>{
    const total=[...hist.values()].reduce((a,b)=>a+b,0);
    return [stem,Object.fromEntries([...hist].map(([k,v])=>[k,v/(total+1)]))];
  }));
}

function lookup(vocab,word) {
  let best={};
  for(let n=word.length;n>=Math.min(word.length,Math.max(4,word.length-4));n--){
    const stem=word.slice(0,n);
    if(!Object.hasOwn(vocab,stem))continue;
    const hist=vocab[stem];
    if(!Object.keys(best).length)best=hist;
    if(Math.max(...Object.values(hist))>.5)return hist;
  }
  return best;
}

export function parse(text,input,gru) {
  const parsed=structure(text,input,gru);
  // Keep the parser's explicit negations across modifiers and conjunctions.
  // Elsewhere allow the GRU to resolve a replacement or edit.
  const parts=scan(text);
  const bans=new Set(parsed.excluded);
  let negative=false;
  for(const {symbol,key} of parts){
    if(['without','neither','instead','not','ban'].includes(symbol))negative=true;
    if(['comma','stop','contrast','keep','replace'].includes(symbol))negative=false;
    if(negative&&key&&input.excluded.includes(key))bans.add(key);
  }
  const excluded=[...bans];
  const keep=key=>!excluded.includes(key);
  const suppressed=parts.filter(s=>s.key&&!input.included.includes(s.key)&&!input.excluded.includes(s.key));
  return {...parsed,excluded,suppressed:suppressed.map(s=>s.key),
    included:parsed.included.filter(keep),lexical:parsed.lexical.filter(keep)};
}

export function fragments(input) {
  if(input.only||!input.residual||input.words>14)return [];
  return terms(input.views[0]).slice(0,7);
}

const max=values=>Math.max(0,...values);
const sum=values=>values.reduce((a,b)=>a+b,0);
export function createEvidence(weights,prior,gru,policy,vocab) {
  const score=scorer(weights,prior);
  const project=projection(weights.linear);
  return (text,sample,isolated,auxiliary)=>{
    const input=parse(text,sample.input,gru);
    const words=fragments(input);
    if(words.length!==isolated.length)throw Error('Missing fragment vectors');
    const sparse=words.map(w=>lookup(vocab,w));
    const dense=isolated.map(project);
    // Out-of-fold during training, full second-stage projection in production.
    const aux=auxiliary?.(sample.means[0]);
    const ranking=score(sample);
    const draft=choose(input,ranking,policy).matches.map(m=>m.key);
    const rows=ranking.filter(row=>!input.excluded.includes(row.key)).map(row=>{
      const key=row.key, index=labels.indexOf(key);
      const scores=dense.map(s=>s.scores[index]);
      const margins=dense.map((s,i)=>scores[i]-s.scores[s.order[s.order[0]===index?1:0]]);
      const wins=dense.filter(s=>s.order[0]===index).length;
      const stems=sparse.map(s=>s[key]??0);
      const similarity=max(dense.map(s=>s.similarities[index]));
      const support=stems.map((s,i)=>Math.max(s,Math.min(1,Math.max(0,scores[i]+margins[i]*.5))));
      const literal=+input.included.includes(key);
      const cue=+input.cue.includes(key);
      const lexical=+input.lexical.includes(key);
      const mean=(row.p+row.prior)/2;
      const aggregate=mean+.2*max(support)+.2*cue+.5*literal;
      const metrics=[mean,row.p,row.prior,row.local,row.local-row.reject,
        literal,cue,lexical,+draft.includes(key),max(stems),sum(stems),max(scores),
        max(margins),similarity,wins,max(support),aggregate];
      if(aux)metrics.push(aux.scores[index],aux.similarities[index],
        aux.scores[index]-aux.scores.at(-1),aux.order.indexOf(index));
      return {key,metrics,support,aggregate,literal,cue,mean,strength:max(support),auxRank:aux?.order.indexOf(index)};
    }).sort((a,b)=>b.aggregate-a.aggregate);
    return {input,draft,rows,reject:ranking[0].reject,words,width:aux?21:17};
  };
}

export function admissible(input,keys){
  if(keys.length>6||new Set(keys).size!==keys.length||keys.some(k=>input.excluded.includes(k)))return false;
  if(input.only&&keys.some(k=>!input.included.includes(k)))return false;
  const required=input.structured||input.included.length>=2;
  return !required||input.included.every(k=>keys.includes(k));
}

export function proposals({input,rows,draft}){
  const pool=new Map();
  function add(keys){
    if(!admissible(input,keys))return;
    const id=[...keys].sort().join(',');
    if(!pool.has(id))pool.set(id,keys);
  }
  add(draft);
  add([]);
  add(input.included);
  add(input.lexical);
  const best=rows.slice(0,6);
  const secondary=rows.toSorted((a,b)=>b.strength-a.strength).slice(0,3);
  const subset=[...new Set([...best,...rows.filter(r=>r.auxRank<2),...secondary,...rows.filter(r=>r.literal||r.cue)])].slice(0,11);
  for(const [i,r] of subset.entries()){
    add([r.key]);
    if(input.included.length&&!r.literal)add([...input.included,r.key]);
    for(const next of subset.slice(i+1))add([r.key,next.key]);
  }
  if(best.length>=3)add(best.slice(0,3).map(r=>r.key));
  return [...pool.values()];
}

// A set must explain distinct words. Two labels competing for the same
// fragment provide less coverage than two independently supported labels.
export function setFeatures({input,rows,draft,reject,words,width},keys){
  const inside=rows.filter(r=>keys.includes(r.key));
  const other=rows.filter(r=>!keys.includes(r.key));
  const coverage=[],unexplained=[],gain=inside.map(()=>0);
  for(let w=0;w<words.length;w++){
    const parts=inside.map(r=>r.support[w]);
    const covered=max(parts);
    coverage.push(covered);
    unexplained.push(Math.max(0,max(other.map(r=>r.support[w]))-covered));
    for(let i=0;i<inside.length;i++){
      gain[i]=Math.max(gain[i],parts[i]-max(parts.filter((_,j)=>i!==j)));
    }
  }
  const independent=gain.length?Math.min(...gain):0;
  const title=input.views[0];
  const features=[keys.length,draft.length,input.words,words.length,input.views.length,
    input.included.length,input.cue.length,input.lexical.length,+input.directive,+input.structured,
    +/(?:[,;+:]|\s(?:и|со?|вместе|плюс|рядом|между|для|или)\s)/u.test(title),
    reject,independent,sum(coverage),max(unexplained),sum(unexplained),
    keys.filter(k=>!draft.includes(k)).length,draft.filter(k=>!keys.includes(k)).length,
    input.suppressed.length,+keys.some(k=>input.suppressed.includes(k))];
  for(let j=0;j<width;j++){
    const selected=inside.map(r=>r.metrics[j]);
    const left=other.map(r=>r.metrics[j]);
    const low=selected.length?Math.min(...selected):0;
    const outside=left.length?Math.max(...left):0;
    features.push(low,selected.length?Math.max(...selected):0,outside,low-outside);
  }
  return features;
}
