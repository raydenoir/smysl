import { existsSync } from 'node:fs';
import { corpus, normalized, read } from '../learning/data.mjs';
import { objectNames } from '../../server/concepts.mjs';

export function training(partial=false){
  const rows=corpus();
  const used=new Set(rows.map(r=>normalized(r.text)));
  for(const name of ['relations','ambiguity']){
    const file='server/cpu/'+name+'.json';
    if(partial && !existsSync(file))continue;
    for(const row of read(file)){
      if(!row.text.trim() || row.text.length>200 || !Array.isArray(row.keys) ||
          row.keys.some(k=>!Object.hasOwn(objectNames,k)))throw Error('Invalid '+name+' row');
      const key=normalized(row.text);
      if(used.has(key))continue;
      used.add(key);
      rows.push(row);
    }
  }
  return rows;
}
