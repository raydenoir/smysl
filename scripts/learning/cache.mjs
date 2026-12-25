import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { hash } from './data.mjs';
import { makeEncoder,encoders } from '../../server/learning/encoder.mjs';

// Embedding cache for offline training only, addressed by exact encoder and
// text. The application never persists users' prompts or vectors on disk.
export async function embed(id, inputs) {
  const encoder=makeEncoder(id);
  const names=[...new Set(inputs.flatMap(r=>r.views))];
  const home='.cache/ml/'+id+'/vectors';
  mkdirSync(home,{recursive:true});
  const result=new Map(), missing=[];
  // Quantized inference can depend on padding and batch composition. Reuse
  // whole batches or none, even if an earlier training run was interrupted.
  names.sort((a,b)=>a.length-b.length);
  const width=encoders[id].dimension*4;
  for(let i=0;i<names.length;i+=24) {
    const texts=names.slice(i,i+24);
    const file=home+'/'+hash(JSON.stringify([encoders[id].revision, texts]))+'.batch';
    if(!existsSync(file)) {missing.push({texts,file}); continue;}
    const bytes=readFileSync(file);
    if(bytes.length!==width*texts.length) throw Error('Invalid vector cache');
    texts.forEach((name,j)=>result.set(name,new Float32Array(bytes.buffer,bytes.byteOffset+j*width,width/4)));
  }
  console.log(id, names.length,'vectors,',missing.length,'uncached batches');
  for(const {texts,file} of missing) {
    const vectors=await encoder(texts);
    const bytes=vectors.map((v,j)=>{
      const f=Float32Array.from(v);
      result.set(texts[j],f);
      return Buffer.from(f.buffer);
    });
    writeFileSync(file,Buffer.concat(bytes));
  }
  return result;
}
