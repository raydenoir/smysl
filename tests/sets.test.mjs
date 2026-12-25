import assert from 'node:assert/strict';
import test from 'node:test';
import { read } from '../scripts/learning/data.mjs';
import { createInterpretProvider } from '../server/active.mjs';
import { createSets, decide, logit } from '../server/sets/predict.mjs';
import { fragments, parse, proposals, terms } from '../server/sets/features.mjs';
import { dimension } from '../server/cpu/encode.mjs';
import { describe } from '../server/learning/features.mjs';
import { alternatives, createEditorProvider } from '../server/editor-provider.mjs';

const model=read('server/sets/model.json');
const config=read('server/sets/selection.json').config;
const gru=read('server/cpu/slots.json');
const fake=xs=>xs.map(()=>({mean:new Float32Array(dimension),tokens:new Float32Array(dimension)}));

test('the default and ranker serve set decisions without exposing internal scores',async()=>{
  for(const provider of [{},{INTERPRET_PROVIDER:'ranker'}]){
    const engine=createInterpretProvider(provider);
    const out=await engine.interpret('Только книга и лампа, без монеты');
    assert.equal(out.method,'sets-v6');
    assert.equal(out.confidence,'tentative');
    assert.deepEqual(out.matches.map(r=>r.key).sort(),['book','lamp']);
    assert.deepEqual(Object.keys(out).sort(),['confidence','matches','method','source']);
  }
  assert.throws(()=>createInterpretProvider({INTERPRET_PROVIDER:'qwen'}),/INTERPRET_PROVIDER/);
});

test('literal constraints bypass encoding, preserve exclusions and do not cache mutations',async()=>{
  const text='Только ноутбук и робот, на фоне микросхема, без карты';
  const engine=createSets(model,config,async()=>{throw Error('encoder should be idle');});
  const first=await engine.interpret(text);
  first.matches.pop();
  const result=await engine.interpret(text);
  assert.deepEqual(result.matches.map(r=>r.key).sort(),['chip','laptop','robot']);
  assert.equal(result.matches.find(r=>r.key==='chip').role,'background');
});

test('inference bounds work and recovers after failure',async()=>{
  let calls=0;
  const engine=createSets(model,config,async xs=>{
    if(++calls===1)throw Error('transient');
    return fake(xs);
  });
  const title='Куда поехать на выходные';
  for(const bad of [null,'',' ','x'.repeat(201)])await assert.rejects(engine.interpret(bad),/Invalid prompt/);
  await assert.rejects(engine.interpret(title),/transient/);
  const batch=await Promise.allSettled(Array.from({length:17},()=>engine.interpret(title)));
  assert.equal(batch.filter(r=>r.status==='fulfilled').length,16);
  assert.match(batch.at(-1).reason.message,/busy/);
  assert.equal(calls,3);
  assert.ok(fragments(describe('проект '.repeat(20))).length===0);
  assert.deepEqual(terms('ИИ и ии, код и КОД'),['ии','код']);
});

test('structured decoding respects the cap, uniqueness and forbidden objects',()=>{
  const text='На фоне книга, но без лампы';
  const input=parse(text,describe(text),gru);
  const sample={input,draft:['book'],rows:[{key:'book',strength:.8},{key:'coin',strength:.1}]};
  const pool=proposals(sample);
  assert.ok(pool.length&&pool.every(keys=>keys.includes('book')));
  assert.ok(pool.every(keys=>new Set(keys).size===keys.length&&keys.length<=6&&!keys.includes('lamp')));
  assert.deepEqual(decide(sample,[{keys:[],score:10},{keys:['book'],score:0}]),['book']);
});

test('listwise scoring adds tree contributions using float32 split boundaries',()=>{
  const model={trees:[[[0,.5,1,2],[-1],[.5]],[[.25]]]};
  assert.equal(logit(model,[.5+1e-10]),-.75);
  assert.equal(logit(model,[.51]),.75);
});

test('alternatives respect exclusions and do not duplicate the original in another order',()=>{
  const text='Хочу читать книгу за кофе, без телефона';
  const input=parse(text,describe(text),gru);
  const first={matches:[{key:'book'},{key:'cup'}]};
  const proposals=[['cup','book'],['phone','book'],['book','lamp']].map(keys=>({keys}));
  const options=alternatives(input,first,proposals);
  assert.deepEqual(options.map(x=>x.matches.map(m=>m.key)),[['book','lamp']]);
  assert.equal(options[0].method,'sets-v6');
  assert.deepEqual(alternatives(input,{matches:[]},proposals),[]);
});

test('asking for choices leaves the original proposal intact and coalesces simultaneous requests',async()=>{
  let calls=0;
  const engine=createEditorProvider({},async xs=>{calls++;return fake(xs);});
  const exact='Только лампа и книга';
  assert.deepEqual(await engine.variants(exact),[]);
  assert.equal(calls,0);
  const text='Хочу книгу и чашку рядом с окном';
  const answer=await engine.interpret(text);
  const before=calls;
  const [a,b]=await Promise.all([engine.variants(text),engine.variants(text)]);
  assert.deepEqual(a,b);
  assert.ok(a.length<=2);
  assert.ok(calls-before<=2);
  assert.deepEqual(await engine.interpret(text),answer);
  await assert.rejects(engine.variants(''),/Invalid prompt/);
});
