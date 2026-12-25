import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { read, hash } from '../learning/data.mjs';
import { verify as previous } from '../cpu/freeze.mjs';
import { examples, development, sources } from './data.mjs';
import { audit } from './audit.mjs';

export const home='benchmarks/sets/';
const files=[home+'protocol.md','benchmarks/cpu/freeze.json','server/active.mjs',
  ...[...sources.map(n=>n+'.json'),'model.json','selection.json','features.mjs','predict.mjs'].map(f=>'server/sets/'+f),
  ...['data.mjs','train.mjs','develop.mjs','fit.py','overlap.mjs','audit.mjs','evaluate.mjs','freeze.mjs'].map(f=>'scripts/sets/'+f)];
const checksum=f=>hash(readFileSync(f,'utf8').replaceAll('\r\n','\n'));
const target=home+'freeze.json';
export function verify(lock=false){
  previous();
  const report=audit();
  const model=read('server/sets/model.json');
  const spec=read('server/sets/selection.json');
  assert.equal(model.meta.source,hash(JSON.stringify(examples())));
  assert.equal(spec.model,hash(JSON.stringify(model)));
  assert.equal(spec.development,hash(JSON.stringify(development())));
  assert.equal(spec.chosen,'sets');
  const manifest={report,spec,checksums:Object.fromEntries(files.map(f=>[f,checksum(f)]))};
  if(lock)writeFileSync(target,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  assert.deepEqual(manifest,read(target),'Set benchmark drift');
  return {seal:hash(JSON.stringify(manifest)),spec};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(verify(process.argv.includes('--lock-sets')).seal);
