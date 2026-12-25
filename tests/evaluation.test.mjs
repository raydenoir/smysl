import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { examples, trainClassifier } from '../server/classifier.mjs';
import { createInterpreter } from '../server/semantic.mjs';
import { lexicalKeys } from '../server/topics.mjs';
import { parsePrompt } from '../server/prompt-objects.mjs';
import { objectNames } from '../server/concepts.mjs';
import { judge, pairedDelta, summarize, validateCases } from '../scripts/evaluation/metrics.mjs';

const row = {
  id: 'one', category: 'multi', group: 'tuition', text: 'Учёба и деньги',
  must: [['book'], ['wallet', 'coin']], allowed: ['book', 'wallet', 'coin', 'pen'], forbidden: ['lamp'],
};
const result = (...keys) => ({ matches: keys.map(key => ({ key })), confidence: 'confident' });

test('all splits validate and have no normalized prompt overlap with training or previous splits', async () => {
  const load = async name => JSON.parse(await readFile(new URL('./fixtures/ideas' + name + '.json', import.meta.url), 'utf8'));
  const seen = examples.map(r => r.text).concat((await load('')).map(c => c.prompt));
  assert.deepEqual(new Set(examples.map(r => r.key)), new Set([...Object.keys(objectNames), 'none']));
  for (const split of ['-dev', '-test', '-extra', '-holdout', '-calibration', '-blind', '-transfer']) {
    const cases = await load(split);
    validateCases(cases, seen);
    seen.push(...cases.map(c => c.text));
  }
});

test('an optional prop is allowed but cannot substitute for a missing intent', () => {
  const good = judge(row, result('wallet', 'book', 'pen'));
  const partial = judge(row, result('wallet', 'coin'));
  const banned = judge(row, result('book', 'coin', 'lamp'));
  const none = judge({ ...row, category: 'reject', must: [], allowed: [], forbidden: [] }, result());
  assert.deepEqual([good, partial, banned, none].map(r => r.pass), [true, false, false, true]);
  const m = summarize([good, partial, banned, none]);
  assert.equal(m.strict, .5);
  assert.equal(m.precision, 7 / 8);
  assert.equal(m.recall, 5 / 6);
  assert.equal(m.violations, 1);
  assert.equal(m.prohibitions, 3);
  assert.equal(m.automaticErrors, 2);
  assert.equal(m.rejected, 1);
  assert.throws(() => judge(row, result('book', 'book')));
  assert.throws(() => validateCases([row, { ...row, id: 'two', text: 'Учеба и деньги!' }]));
  assert.throws(() => validateCases([{ ...row, forbidden: ['book'] }]));
});

test('paired bootstrap keeps correlated wins and losses together', () => {
  const before = [true, false, false].map((pass, id) => ({ pass, id, group: 'same' }));
  const after = before.map(r => ({ ...r, pass: !r.pass }));
  const delta = pairedDelta(before, after, 100);
  assert.deepEqual(delta, { groups: 1, change: 1 / 3, wins: 2, losses: 1, interval95: [1 / 3, 1 / 3] });
  assert.throws(() => pairedDelta(before, after.reverse()));
});

test('ridge fit matches the analytic solution for orthogonal and duplicate vectors', async () => {
  const samples = [{ key: 'book', text: 'a' }, { key: 'book', text: 'a' }, { key: 'none', text: 'b' }];
  const classify = await trainClassifier(async ts => ts.map(t => t === 'a' ? [1, 0] : [0, 1]), samples);
  const first = classify([2, 0])[0], second = classify([0, 1])[0];
  assert.equal(first.key, 'book');
  assert.ok(Math.abs(first.score - 2 / 2.35) < 1e-10);
  assert.equal(second.key, 'none');
  assert.ok(Math.abs(second.score - 1 / 1.35) < 1e-10);
});

test('literal roles and pure bans bypass inference, even under contention', async () => {
  const model = createInterpreter(() => assert.fail('Unexpected inference'));
  const prompt = 'Книга, конверт на фоне, без телефона';
  const [a, b] = await Promise.all([model.interpret(prompt), model.interpret(prompt)]);
  assert.deepEqual(a.matches.map(m => [m.key, m.role]), [['book', 'main'], ['envelope', 'background']]);
  a.matches.pop();
  assert.equal(b.matches.length, 2);
  assert.deepEqual((await model.interpret('Без ручки, лампы и цветов')).matches, []);
  assert.deepEqual((await model.interpret('Пазл, конверт, книга, телефон, монета, мишень, лампа')).matches, []);
});

test('mixed ideas keep constraints and use evidence for each additional object', async () => {
  const model = createInterpreter(async ts => ts.map(() => [0, 0]));
  for (const [text, expected] of [
    ['Записать расходы, без кошелька', ['coin', 'pen']],
    ['Аудиокнига и конверт, но без телефона', ['book', 'envelope', 'headphones']],
    ['Учёба в своём темпе, будильник на фоне, без ручки', ['book', 'clock']],
    ['Только телефон для учёбы', ['phone']],
  ]) {
    assert.deepEqual(lexicalKeys(parsePrompt(text)).sort(), expected, text);
    const r = await model.interpret(text);
    assert.deepEqual(r.matches.map(m => m.key).sort(), expected, text);
    assert.ok(r.matches.every(m => m.reason.length <= 300 && m.name === objectNames[m.key]));
  }
  assert.equal((await model.interpret('Книга и дирижабль')).confidence, 'tentative');
});
