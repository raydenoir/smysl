import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { makeContextEncoder, dimension, revision } from '../../server/cpu/encode.mjs';
import { describe } from '../../server/learning/features.mjs';
import { training } from './data.mjs';
import { hash } from '../learning/data.mjs';

export function features(text){
  return describe(text);
}
export async function embeddings(rows){
  const encode=makeContextEncoder();
  const dir='.cache/cpu/context/';
  mkdirSync(dir,{recursive:true});
  const all=[];
  let fresh=0;
  for(const {text} of rows){
    const input=features(text);
    const {views}=input;
    const file=dir+hash(JSON.stringify([revision,'v1',views]))+'.f32';
    if(!existsSync(file)){
      const states=await encode(views);
      const arrays=[...states.map(s=>s.mean),states[0].tokens];
      writeFileSync(file,Buffer.concat(arrays.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))));
      fresh++;
    }
    const bytes=readFileSync(file);
    if(bytes.length%(4*dimension)||bytes.length<=4*dimension*views.length)throw Error('Invalid context cache');
    const f=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
    all.push({input,means:views.map((_,j)=>f.subarray(j*dimension,(j+1)*dimension)),tokens:f.subarray(views.length*dimension)});
  }
  console.log(all.length,'titles,',fresh,'new');
  return all;
}
if(process.argv[1]?.endsWith('extract.mjs'))await embeddings(training(true));
