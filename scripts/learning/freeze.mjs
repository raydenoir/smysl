import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { read, hash, corpus } from './data.mjs';

export const home='benchmarks/locked/';
export const fixture='tests/fixtures/ideas-locked.json';
const frozen=home+'freeze.json';
const checksum=file=>hash(readFileSync(file,'utf8').replaceAll('\r\n','\n'));
const files=[
  home+'protocol.md', home+'control.json', 'server/qwen.mjs',
  'tests/fixtures/ideas-selection.json',
  ...['topics.json','attributes.json','composed.json','directives.json','mini.json','e5.json',
    'encoder.mjs','features.mjs','predict.mjs','review.mjs','pipeline.mjs','selection.json'].map(f=>'server/learning/'+f),
  ...['data.mjs','audit.mjs','cache.mjs','train.mjs','fit.py','develop.mjs','review-dev.mjs',
    'select.mjs','evaluate.mjs','freeze.mjs'].map(f=>'scripts/learning/'+f),
];
export function verify() {
  const reference=read(home+'control.json');
  for(const [path,h] of Object.entries(reference)) assert.equal(checksum(path),h,'Changed control '+path);
  const blind=hash(readFileSync(fixture));
  assert.equal(blind,'df8a462690939d65867b01a7dfb623e44eb1564c34f5b0eaf885658ca9db4470');
  const spec=read('server/learning/selection.json');
  assert.equal(spec.training,hash(JSON.stringify(corpus())));
  for(const [name,h] of Object.entries(spec.weights)) {
    assert.equal(hash(JSON.stringify(read('server/learning/'+name+'.json'))),h);
  }
  const manifest={
    blind, chosen:spec.chosen, encoder:spec.id, route:spec.route, training:spec.training,
    model:'Qwen3-8B-Q4_K_M@sha256:d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785',
    checksums:Object.fromEntries(files.map(path=>[path,checksum(path)])),
  };
  if(process.argv[1]?.endsWith('freeze.mjs') && process.argv.includes('--seal')) {
    assert.ok(!existsSync(frozen),'Use a new split for a new experiment');
    writeFileSync(frozen,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  }
  assert.deepEqual(manifest,read(frozen),'Changed frozen evaluation');
  return {spec,manifest};
}
if(process.argv[1]?.endsWith('freeze.mjs')) console.log('Verified',verify().manifest.blind);
