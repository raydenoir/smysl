import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { examples } from '../../server/classifier.mjs';
import { objectNames } from '../../server/concepts.mjs';

export const hash = data => createHash('sha256').update(data).digest('hex');
export const normalized = s => s.toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\d]/gu,'');
export const read = path => JSON.parse(readFileSync(path,'utf8'));
export function corpus() {
  const sources=[
    ...examples.map(({key,text})=>({text,keys:key==='none'?[]:[key]})),
    ...Object.entries(read('server/learning/topics.json')).flatMap(([key,list])=>list.map(text=>({text,keys:[key]}))),
    ...read('server/learning/composed.json'),
    ...Object.entries(read('server/learning/attributes.json')).flatMap(([key,list])=>list.map(text=>({text,keys:[key]}))),
    ...read('server/learning/directives.json'),
  ];
  const seen=new Set();
  return sources.filter(({text,keys})=>{
    if(!text.trim() || text.length>200 || !keys.every(k=>Object.hasOwn(objectNames,k))) throw Error('Training schema error');
    const key=normalized(text);
    if(seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
