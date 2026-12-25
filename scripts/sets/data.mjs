import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { embeddings } from '../cpu/extract.mjs';
import { training } from '../cpu/data.mjs';
import { hash, normalized, read } from '../learning/data.mjs';
import { file } from './overlap.mjs';
import { labels } from '../../server/learning/features.mjs';
import { makeContextEncoder, revision, dimension } from '../../server/cpu/encode.mjs';
import { fragments, createEvidence, parse, vocabulary } from '../../server/sets/features.mjs';

export const path='.cache/sets/';
export const sources=['pairs','context','terse','incidental'];
export const development=()=>[...read('tests/fixtures/ideas-selection.json'),...read(file('dev'))];
export const sourceRows=()=>sources.flatMap(s=>read('server/sets/'+s+'.json'));
export function examples(){
  const seen=new Set();
  const rows=sourceRows();
  for(const {text,keys} of rows){
    if(!text.trim()||text.length>200||!Array.isArray(keys)||new Set(keys).size!==keys.length||
      keys.some(k=>!labels.slice(0,-1).includes(k)))throw Error('Invalid supervision');
    const key=normalized(text);
    if(seen.has(key))throw Error('Duplicate training text');
    seen.add(key);
  }
  return rows;
}

export const weights=read('server/cpu/ranker.json');
export const gru=read('server/cpu/slots.json');
export const policy=read('server/cpu/selection.json').models.find(m=>m.name==='cpu').config;
export const vocab=vocabulary(training());
export const evidence=createEvidence(weights,read('server/learning/e5.json'),gru,policy,vocab);
export async function prepare(rows,heads=[]){
  const samples=await embeddings(rows);
  const encode=makeContextEncoder();
  mkdirSync(path+'fragments',{recursive:true});
  const all=[];
  for(const [i,sample] of samples.entries()){
    const text=rows[i].text;
    const words=fragments(parse(text,sample.input,gru));
    const blob=path+'fragments/'+hash(JSON.stringify([revision,words]))+'.f32';
    if(words.length&&!existsSync(blob)){
      const states=await encode(words);
      writeFileSync(blob,Buffer.concat(states.map(s=>Buffer.from(s.mean.buffer,s.mean.byteOffset,s.mean.byteLength))));
    }
    const bytes=words.length?readFileSync(blob):Buffer.alloc(0);
    if(bytes.length!==words.length*dimension*4)throw Error('Invalid fragment cache');
    const vectors=words.map((_,j)=>new Float32Array(bytes.buffer,bytes.byteOffset+j*dimension*4,dimension));
    all.push(evidence(text,sample,vectors,heads[i]));
  }
  return all;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  for(const name of process.argv.slice(2)){
    if(!sources.includes(name)&&name!=='dev')throw Error('Training or development only');
    const rows=name==='dev'?development():read('server/sets/'+name+'.json');
    console.log('Prepared',name,(await prepare(rows)).length);
  }
}
