import { parsePrompt } from '../prompt-objects.mjs';
import { lexicalKeys, topicConstraints } from '../topics.mjs';
import { objectNames } from '../concepts.mjs';

export const labels = [...Object.keys(objectNames), 'none'];

// Only user input enters the ranker. Supply both the original utterance and
// residual clauses so a literal object cannot drown out a second intention.
export function describe(text) {
  const parsed = parsePrompt(text);
  const { included, only, background, excluded, topic } = parsed;
  const lexical = lexicalKeys(parsed);
  const cue = [...topicConstraints(parsed).cues.keys()];
  const clean = text.toLowerCase().replaceAll('ё','е').trim();
  const clauses = topic.split(/[,;.!?]+|\s+(?:и|или|плюс|затем|но|чтобы|а также|вместе с|рядом с)\s+/)
    .map(t=>t.trim()).filter(t=>t.length>=4);
  const views = [...new Set([clean,topic,...clauses].filter(Boolean))].slice(0,6);
  return { included, only, background:[...background], excluded:[...excluded], lexical, cue, views,
    topicIndex: Math.max(0,views.indexOf(topic)), residual: !!topic,
    words: clean.split(/\s+/).length,
    directive: /(?:^| )(?:нуж|только |сдела|изобраз|одн[уо] |рису|нарис|покаж|добав|убер|остав|строго |именно |никак|конкретн)/.test(clean),
  };
}

function dot(v,w) {
  let total=0;
  for(let i=0;i<v.length;i++) total+=v[i]*w[i];
  return total;
}

export function projection({ dimension, data }) {
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length !== 4 * (1 + labels.length * 2) * dimension) throw Error('Incompatible projection shape');
  const matrix = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length/4);
  const row = i => matrix.subarray(i*dimension,(i+1)*dimension);
  const center = row(0);
  const coefficients = labels.map((_,j)=>row(1+j));
  const means = labels.map((_,j)=>row(1+j+labels.length));
  return vector => {
    if(vector.length!==dimension) throw Error('Unexpected embedding dimension');
    const v=Float32Array.from(vector,(x,i)=>x-center[i]);
    const norm=Math.sqrt(dot(v,v))||1;
    const scores=coefficients.map(w=>dot(v,w)/norm);
    const similarities=means.map(w=>dot(v,w)/norm);
    const order=scores.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a]);
    return {scores,similarities,order};
  };
}

export function candidates(item, embeddings, score) {
  const {included,lexical,cue,excluded,words,directive,views,topicIndex}=item;
  const parts=views.map(text=>score(embeddings.get(text)));
  const title=parts[0], topic=parts[topicIndex];
  const count=labels.length-1;
  return labels.slice(0,-1).map((key,j)=>{
    const best=parts.reduce((a,b)=>a.scores[j]>=b.scores[j]?a:b);
    const competing = part => part.scores[part.order[part.order[0]===j?1:0]];
    const s = part => part.scores[j];
    const has=name=>name.includes(key)?1:0;
    const dense = [
      s(title),s(title)-competing(title),title.similarities[j],title.order.indexOf(j),
      s(topic),s(topic)-competing(topic),topic.similarities[j],topic.order.indexOf(j),
      s(best),s(best)-competing(best),best.similarities[j],best.order.indexOf(j),
      title.scores[count],topic.scores[count],best.scores[count],title.similarities[count],
      Math.max(...parts.map(p=>p.similarities[j])), parts.filter(p=>p.order[0]===j).length,
    ];
    const context=[
      has(included), has(lexical), has(cue), included.length, cue.length, lexical.length,
      +directive, words, parts.length, +item.residual, excluded.length,
    ];
    return {key, features:[...dense,...context], dense:s(title), best:s(best)};
  });
}

// Binary relevance shared across all labels. The exported regression trees
// represent log-odds corrections, already multiplied by the learning rate.
export function relevance(features, model) {
  let logit = model.bias;
  for(const tree of model.trees) {
    let node=0;
    while (tree[node].length>1) {
      const [column, threshold, yes, no]=tree[node];
      node=Math.fround(features[column])<=threshold?yes:no;
    }
    logit+=tree[node][0];
  }
  return 1/(1+Math.exp(-logit));
}
