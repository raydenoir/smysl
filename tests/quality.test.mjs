import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, validateCases } from '../scripts/evaluation/metrics.mjs';
import { chooseThreshold, crossFit, fold, reliability } from '../scripts/evaluation/calibration.mjs';
import { checkRegression, makeReference } from '../scripts/evaluation/gate.mjs';
import { parsePrompt } from '../server/prompt-objects.mjs';
import { qwenBody, createQwen } from '../server/qwen.mjs';
import { readFile } from 'node:fs/promises';
import collection from '../server/collection.json' with { type: 'json' };

test('generated SVG variants share silhouettes within a role pair and simplify small illustrations', async () => {
  for (const {key} of collection.items) {
    const levels = [];
    for (const size of ['L','S']) {
      const read = role => readFile(new URL('../design/library/assets/'+size+'/'+role+'/'+key+'.svg', import.meta.url), 'utf8');
      const [art, background] = await Promise.all([read('main'), read('background')]);
      const geometry = svg => svg.replace(/(?:stroke|fill)="[^"]+"/g, '');
      assert.equal(geometry(art), geometry(background), key);
      const inks = [...background.matchAll(/(?:stroke|fill)="(#[\dA-F]{6})"/g)].map(m=>m[1]);
      assert.deepEqual(new Set(inks), new Set(['#7864D7','#D7CDF5']), key);
      const [,w,h] = art.match(/viewBox="0 0 (\d+) (\d+)"/);
      levels.push({ w:+w, h:+h, paths:art.match(/<path /g).length });
    }
    const [large,small] = levels;
    assert.ok(large.w === small.w*2 && large.h === small.h*2 && large.paths > small.paths, key);
  }
});

test('strict scoring includes omitted and inverted roles', () => {
  const row = { id:'1', text:'Мишень на фоне', category:'constraints', group:'a', allowed:['target'],
    must:[['target']], roles:{target:'background'}, forbidden:[] };
  validateCases([row]);
  assert.throws(() => validateCases([{...row, roles:{phone:'main'}}]));
  for (const role of ['main', 'background', undefined]) {
    const result = judge(row,{ matches: role ? [{key:'target', role}] : [] });
    assert.equal(result.pass, role === 'background');
    assert.equal(result.roleErrors.length, role === 'background' ? 0 : 1);
  }
});

test('labels of a held-out family cannot affect its own calibration prediction', () => {
  const samples = Array.from({length: 50}, (_,i) => ({
    group:'group'+Math.floor(i/2), features:{signal:i%2, constant:1}, pass:!!(i%2),
  }));
  const predicted = crossFit(samples);
  const changed = crossFit(samples.map(r => r.group === 'group0' ? {...r,pass:!r.pass} : r));
  for (const [i,r] of predicted.entries()) {
    if (fold(r.group) === fold('group0')) assert.equal(r.p, changed[i].p);
    assert.ok(r.pass ? r.p > .5 : r.p < .5);
  }
});

test('selective risk considers all tied predictions and fails closed if support is insufficient', () => {
  const rows = [{p:.9,pass:true},{p:.9,pass:false},{p:1,pass:true},{p:1,pass:true,features:{unresolved:1}}]
    .map(r => ({features:{},...r}));
  assert.equal(chooseThreshold(rows,5,.1,2).n,0);
  assert.equal(chooseThreshold(rows,5,.1,1).coverage,.2);
  const m = reliability([{p:0,pass:false},{p:1,pass:true}],.5);
  assert.deepEqual([m.brier,m.constantBrier,m.ece],[0,.25,0]);
});

test('gates block a slice regression despite aggregate gains and block new critical failures', () => {
  const rows = Array.from({length:6}, (_, i) => ({
    id:String(i), pass:i<3, category:i<3?'single':'multi', violations:[], roleErrors:[], automatic:i<3,
  }));
  const reference = makeReference({runs:{hybrid:{rows}}});
  checkRegression(reference,rows);
  assert.throws(() => checkRegression(reference,rows.map(r => ({...r, pass:!r.pass,automatic:false}))), /single -3/);
  for (const delta of [{violations:['target']},{roleErrors:['book']},{pass:false,automatic:true}])
    assert.throws(() => checkRegression(reference,[{...rows[0],...delta},...rows.slice(1)]), /new/);
  assert.throws(() => checkRegression(reference,rows.map(r => ({...r, automatic:false}))), /coverage/);
});

test('literal commands tolerate dropped letters and reverse exclusions with modifiers', () => {
  const parsed = parsePrompt('Добавь ноубук, а телефон и настольную лампу убери');
  assert.deepEqual(parsed.included, ['laptop']);
  assert.deepEqual(parsed.excluded, new Set(['phone','lamp']));
  assert.deepEqual(parsePrompt('Микросхема пусть будет на заднем плане').background, new Set(['chip']));
  assert.deepEqual(parsePrompt('Письмо с картой метро, ручка чемодана и щит приборов').included, ['suitcase']);
});

test('experimental Qwen validates the shortlist and enforces explicit role and only constraints', async () => {
  assert.throws(() => qwenBody('text',['unknown']),/catalog key/);
  const reply = data => createQwen({request: async () => Response.json({choices:[{message:{content:JSON.stringify(data)}}]})});
  await assert.rejects(reply({keys:[],message:'invalid'}).interpret('Учёба'));
  const r = await reply({keys:['lamp','book']}).interpret('Только книга на фоне');
  assert.deepEqual(r.matches.map(m => [m.key,m.role]),[['book','background']]);
});
