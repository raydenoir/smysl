import test from 'node:test';
import assert from 'node:assert/strict';
import { createCPU, choose, structure } from '../server/cpu/predict.mjs';
import { describe } from '../server/learning/features.mjs';
import { dimension } from '../server/cpu/encode.mjs';
import spec from '../server/cpu/selection.json' with { type: 'json' };
import weights from '../server/cpu/ranker.json' with { type: 'json' };
import gru from '../server/cpu/slots.json' with { type: 'json' };
import prior from '../server/learning/e5.json' with { type: 'json' };

const policy=spec.models.find(m=>m.name===spec.chosen).config;
const vectors=xs=>xs.map(()=>({mean:new Float32Array(dimension),tokens:new Float32Array(dimension)}));

test('CPU model refuses a missing ensemble member or incompatible tag vocabulary',()=>{
  assert.throws(()=>createCPU(weights,gru,{blend:.5},vectors),/second projection/);
  assert.throws(()=>createCPU(weights,{...gru,vocabulary:[]},policy,vectors,prior),/vocabulary/);
});

test('one encoder pass per distinct request, bounded queue and isolated responses', async ()=>{
  let calls=0;
  const engine=createCPU(weights,gru,policy,async texts=>{calls++;return vectors(texts);},prior);
  const text='Только лампа и книга';
  const results=await Promise.allSettled(Array.from({length:17},()=>engine.interpret(text)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,16);
  assert.match(results[16].reason.message,/busy/);
  const first=results[0].value;
  assert.equal(first.method,'cpu-v5');
  assert.equal(first.confidence,'tentative');
  first.matches.pop();
  assert.equal((await engine.interpret(text)).matches.length,2);
  assert.equal(calls,1);
});

test('malformed prompts do not reach inference and transient failures can be retried',async()=>{
  let calls=0;
  const engine=createCPU(weights,gru,policy,async texts=>{
    if(++calls===1)throw Error('offline');
    return vectors(texts);
  },prior);
  for(const text of [' ','x'.repeat(201),null])await assert.rejects(engine.interpret(text),/Invalid prompt/);
  assert.equal(calls,0);
  await assert.rejects(engine.interpret('Только книга'),/offline/);
  const result=await engine.interpret('Только книга');
  assert.deepEqual(result.matches.map(r=>r.key),['book']);
  assert.deepEqual(Object.keys(result).sort(),['confidence','matches','method','source']);
  assert.equal(calls,2);
});

test('explicit prohibition survives a high-scoring competing candidate',()=>{
  const text='Хочу букет, но без лампы';
  const input=structure(text,describe(text),gru);
  const row=key=>({key,p:.99,prior:.99,local:5,counts:[],reject:-1});
  assert.deepEqual(choose(input,[row('lamp'),row('flowers')],policy).matches.map(m=>m.key),['flowers']);
});
