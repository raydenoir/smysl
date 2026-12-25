import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { read, hash } from '../learning/data.mjs';
import { training } from './data.mjs';
import { audit } from './audit.mjs';
import { verify as verifyArchive } from '../learning/freeze.mjs';

export const home='benchmarks/cpu/';
const sourceHash=file=>hash(readFileSync(file,'utf8').replaceAll('\r\n','\n'));
const files=[
  home+'protocol.md','benchmarks/locked/freeze.json','server/providers.mjs','scripts/learning/data.mjs',
  'scripts/learning/fit.py','tests/fixtures/ideas-cpu-challenge.json','tests/fixtures/ideas-selection.json',
  ...['ranker.json','selection.json','slots.json','relations.json','ambiguity.json',
    'predict.mjs','encode.mjs','slots.mjs','pool.mjs','count.mjs'].map(file=>'server/cpu/'+file),
  ...['syntax.mjs','syntax.py','fit_tokens.py','count.mjs','extract.mjs','prepare.mjs','data.mjs',
    'train.mjs','develop.mjs','overlap.mjs','audit.mjs','evaluate.mjs','freeze.mjs'].map(file=>'scripts/cpu/'+file),
];
const target=home+'freeze.json';
export function verify(seal=false) {
  verifyArchive();
  const report=audit();
  const spec=read('server/cpu/selection.json');
  assert.equal(hash(JSON.stringify(training())),spec.training);
  assert.equal(hash(JSON.stringify(read('server/cpu/ranker.json'))),spec.weights);
  assert.equal(hash(JSON.stringify(read('server/cpu/slots.json'))),spec.slots);
  assert.equal(spec.chosen,'cpu');
  const manifest={report,chosen:spec.chosen,development:spec.models,checksums:Object.fromEntries(files.map(f=>[f,sourceHash(f)]))};
  if(seal)writeFileSync(target,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  assert.deepEqual(manifest,read(target),'CPU benchmark drift');
  return {seal:hash(JSON.stringify(manifest)),spec};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(verify(process.argv.includes('--lock-cpu')).seal);
}
