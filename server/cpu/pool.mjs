import { projection, labels, candidates, relevance } from '../learning/features.mjs';
import { dimension, revision } from './encode.mjs';
import { cardinalities } from './count.mjs';
import { scorer as previous } from '../learning/predict.mjs';

export function tokenScores({matrix,bias}) {
  const bytes=Buffer.from(matrix,'base64');
  if(bytes.length!==4*dimension*(1+labels.length) || bias.length!==labels.length) throw Error('Invalid token projection');
  const data=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  return tokens=>{
    if(!tokens.length || tokens.length%dimension) throw Error('Invalid token shape');
    const count=tokens.length/dimension;
    const scores=new Float64Array(labels.length);
    const v=new Float64Array(dimension);
    const peaks=Array(labels.length).fill(-Infinity);
    for(let i=0;i<tokens.length;i+=dimension){
      let norm=0;
      for(let k=0;k<dimension;k++){
        v[k]=tokens[i+k]-data[k];
        norm+=v[k]*v[k];
      }
      norm=Math.sqrt(norm)||1;
      for(let j=0;j<labels.length;j++){
        const offset=(1+j)*dimension;
        let dot=0;
        for(let k=0;k<dimension;k++)dot+=data[offset+k]*v[k];
        const s=dot/norm+bias[j];
        peaks[j]=Math.max(peaks[j],s);
        scores[j]+=Math.exp(s);
      }
    }
    const logits=Array.from(scores,s=>Math.log(s/count));
    return {logits,peaks};
  };
}

export function evidence(linear,token) {
  const dense=projection(linear);
  const local=tokenScores(token);
  return ({input,means,tokens})=>{
    const vectors=new Map(input.views.map((s,i)=>[s,means[i]]));
    const pool=candidates(input,vectors,dense);
    const {logits,peaks}=local(tokens);
    const order=logits.map((_,j)=>j).sort((a,b)=>logits[b]-logits[a]);
    const reject=logits.at(-1);
    const strength=logits.slice(0,-1).reduce((a,b)=>a+1/(1+Math.exp(-b)),0);
    for (const [j,item] of pool.entries()){
      const runner=order[order[0]===j?1:0];
      item.features.push(logits[j],peaks[j],order.indexOf(j),logits[j]-logits[runner],
        reject,logits[j]-reject,peaks[j]-logits[j],strength,
        +input.excluded.includes(item.key), +input.only);
      item.local=logits[j];
    }
    // With only 30 labels all candidates can now be scored. No oracle
    // inclusion of missed positives or truncation before reranking.
    return pool;
  };
}

export function scorer(model,prior){
  if(model.revision!==revision || JSON.stringify(model.labels)!==JSON.stringify(labels)) throw Error('Incompatible CPU ranker');
  const features=evidence(model.linear,model.token);
  const second=prior && previous(prior);
  return sample=>{
    const pool=features(sample);
    const counts=model.heads?cardinalities(sample.input,pool,model.heads):[];
    // Both classifiers use the exact same pooled E5 states. A second vote
    // costs only another projection and the evaluation of shallow trees.
    const votes=second ? new Map(second(sample.input,new Map(sample.input.views.map((s,i)=>[s,sample.means[i]]))).map(r=>[r.key,r.p])):null;
    return pool.map(({key,features,local})=>({
      key,p:relevance(features,model.fusion),local,counts,reject:features[33],prior:votes?.get(key)??0,
    })).sort((a,b)=>b.p-a.p);
  };
}
