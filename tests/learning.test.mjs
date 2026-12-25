import assert from 'node:assert/strict';
import test from 'node:test';
import { candidates, describe, labels, projection, relevance } from '../server/learning/features.mjs';
import { asResult, createRanker, decide, scorer } from '../server/learning/predict.mjs';
import { reviewer } from '../server/learning/review.mjs';
import { needsReview, withReview } from '../server/learning/pipeline.mjs';
import weights from '../server/learning/e5.json' with { type: 'json' };

const keys = result => result.matches.map(m => m.key);
const vector = () => new Float32Array(weights.meta.dimension);
const completion = keys => Response.json({ choices: [{ message: { content: JSON.stringify({ keys }) } }] });

test('routing skips confident single intentions and empty drafts but sends role requests', () => {
  const input = describe('Тихое чтение перед сном');
  const base = { input, ranking: [{ p: .93 }, { p: .01 }], result: asResult(input, ['book']) };
  assert.equal(needsReview(base, 'uncertain'), false);
  assert.equal(needsReview({ ...base, ranking: [{ p: .8 }, { p: .1 }] }, 'uncertain'), true);
  assert.equal(needsReview({ ...base, result: asResult(input, []) }, 'uncertain'), false);
  assert.equal(needsReview({ ...base, input: describe('Робот на фоне') , ranking: [] }, 'always'), true);
  assert.equal(needsReview({ ...base, input: describe('Вечернее чтение, на фоне лампа') }, 'uncertain'), true);
});

test('production keeps a draft during an outage, live experiments propagate the error', async () => {
  const result = asResult(describe('Лампа'), ['lamp']);
  const local = { analyze: async () => ({ result }) };
  const unavailable = async () => { throw Error('unavailable'); };
  assert.equal(await withReview(local, unavailable, 'always').interpret('Лампа'), result);
  await assert.rejects(withReview(local, unavailable, 'always', { strict: true }).interpret('Лампа'), /unavailable/);
});

test('only three local reviews can be active or queued, failures release the next slot', async () => {
  const seen = [];
  const provider = withReview({ analyze: async () => ({}) }, async text => {
    seen.push(text);
    if (text === 'a') throw Error('cancelled');
    return text;
  }, 'always', { strict: true });
  const tasks = ['a', 'b', 'c', 'd'].map(provider.interpret);
  const results = await Promise.allSettled(tasks);
  assert.match(results[0].reason.message, /cancelled/);
  assert.deepEqual(results.slice(1, 3).map(r => r.value), ['b', 'c']);
  assert.match(results[3].reason.message, /busy/);
  assert.equal(await provider.interpret('e'), 'e');
  assert.deepEqual(seen, ['a', 'b', 'c', 'e']);
});

test('description preserves the normalized title, distinct residual clauses and explicit constraints', () => {
  const item = describe('  Книга, на фоне лампа, без монеты. Полёт и закат и закат  ');
  assert.deepEqual(item.included, ['book', 'lamp']);
  assert.deepEqual(item.background, ['lamp']);
  assert.deepEqual(item.excluded, ['coin']);
  assert.equal(item.views[0], 'книга, на фоне лампа, без монеты. полет и закат и закат');
  assert.equal(item.views[item.topicIndex], 'полет и закат и закат');
  assert.deepEqual(item.views.slice(2), ['полет', 'закат']);
  assert.equal(describe('альфа, бета, гамма, дельта, эпсилон, дзета, омега').views.length, 6);
});

test('projection centers and normalizes vectors before applying distinct weight and mean rows', () => {
  const rows = new Float32Array((1 + labels.length * 2) * 2);
  rows.set([3, -1, 4, 2, 1, 3]);
  rows.set([1, 0, 0, 1], (1 + labels.length) * 2);
  const data = Buffer.from(rows.buffer).toString('base64');
  const project = projection({ dimension: 2, data });
  const { scores, similarities, order } = project([6, 3]);
  assert.deepEqual(scores.slice(0, 2), [4, 3]);
  assert.deepEqual(similarities.slice(0, 2), [0.6, 0.8]);
  assert.deepEqual(order.slice(0, 2), [0, 1]);
  assert.ok(project([3, -1]).scores.every(n => n === 0));
  assert.throws(() => project([1]), /dimension/);
  assert.throws(() => projection({ dimension: 2, data: '' }), /shape/);
});

test('candidate feature columns preserve title, topic, strongest clause and abstention competition', () => {
  function part(first, second, none, similarity) {
    const scores = labels.map(() => 0);
    scores[0] = first;
    scores[1] = second;
    scores[labels.length - 1] = none;
    const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
    const similarities = labels.map((_, i) => i === 0 ? similarity : 0.1);
    return { scores, order, similarities };
  }
  const item = {
    views: ['title', 'topic', 'clause'], topicIndex: 1, words: 7, residual: true, directive: false,
    included: [labels[0]], lexical: [labels[1]], cue: [labels[0]], excluded: [labels[2]],
  };
  const parts = new Map([
    ['title', part(2, 4, 1, 0.75)], ['topic', part(3, 2, 5, 0.25)], ['clause', part(8, 2, 4, 0.5)],
  ]);
  const output = candidates(item, parts, v => v);
  assert.deepEqual(output.map(r => r.key), labels.filter(k => k !== 'none'));
  assert.deepEqual(output[0].features, [
    2, -2, 0.75, 1, 3, -2, 0.25, 1, 8, 4, 0.5, 0,
    1, 5, 4, 0.1, 0.75, 1,
    1, 0, 1, 1, 1, 1, 0, 7, 3, 1, 1,
  ]);
});

test('tree inference rounds to float32 before an inclusive split and adds leaf logits once', () => {
  const model = { bias: -0.5, trees: [[[0, 0.5, 1, 2], [1], [-1]], [[0.5]]] };
  assert.equal(relevance([0.500000001], model), 1 / (1 + Math.exp(-1)));
  assert.equal(relevance([0.5000001], model), 1 / (1 + Math.exp(1)));
});

test('scorer rejects mismatched encoder, revision, matrix dimension and label order at startup', () => {
  const { meta } = weights;
  const data = Buffer.alloc(4 * (1 + labels.length * 2)).toString('base64');
  const variants = {
    encoder: { meta: { ...meta, id: 'unknown' } },
    model: { meta: { ...meta, model: 'unknown' } },
    revision: { meta: { ...meta, revision: 'stale' } },
    dimension: { meta: { ...meta, dimension: 1 } },
    projection: { linear: { dimension: 1, data } },
    labels: { labels: [...labels].reverse() },
  };
  for (const [field, patch] of Object.entries(variants)) {
    assert.throws(() => scorer({ ...weights, ...patch }), /incompatible/i, field);
  }
});

test('shipped scorer retains explicit and lexical keys outside the seven strongest candidates', () => {
  const score = scorer(weights);
  const input = { ...describe('Пример'), included: [], lexical: [] };
  const vectors = new Map(input.views.map(view => [view, vector()]));
  const top = score(input, vectors);
  assert.equal(top.length, 7);
  const [literal, lexical] = labels.filter(k => k !== 'none' && !top.some(r => r.key === k));
  const expanded = score({ ...input, included: [literal], lexical: [lexical] }, vectors);
  assert.equal(expanded.length, 9);
  assert.ok(expanded.some(r => r.key === literal));
  assert.ok(expanded.some(r => r.key === lexical));
  assert.ok(expanded.every((r, i) => r.p >= 0 && r.p <= 1 && (!i || expanded[i - 1].p >= r.p)));
});

test('decision applies independent first, extra and fallback cutoffs after exclusions', () => {
  const input = { ...describe('Пример'), excluded: ['coin'] };
  const ranking = [{ key: 'coin', p: 1 }, { key: 'lamp', p: 0.8 }, { key: 'book', p: 0.6 }];
  const choose = options => keys(decide(input, ranking, options));
  assert.deepEqual(choose({ threshold: 0.8, extras: 0.6 }), ['lamp', 'book']);
  assert.deepEqual(choose({ threshold: 0.8, extras: 0.61 }), ['lamp']);
  assert.deepEqual(choose({ threshold: 0.9, fallback: 0.8 }), ['lamp']);
  assert.deepEqual(choose({ threshold: 0.9, fallback: 0.81 }), []);
});

test('literal roles survive ranking and the decision respects both scene and association limits', () => {
  const ranking = labels.slice(0, 12).map(key => ({ key, p: 1 }));
  const literal = describe('Только книга, на фоне лампа');
  const result = decide(literal, ranking, {});
  assert.deepEqual(result.matches.map(m => [m.key, m.role]), [['book', 'main'], ['lamp', 'background']]);
  assert.equal(keys(decide(describe('Пример'), ranking, {})).length, 3);
  const mixed = { ...literal, only: false, residual: true, included: labels.slice(0, 5) };
  assert.deepEqual(keys(decide(mixed, ranking, {})), labels.slice(0, 6));
  assert.deepEqual(keys(decide({ ...mixed, included: labels.slice(0, 7) }, ranking, {})), []);
});

test('ranker validates before encoding, retries after failure and protects concurrent cached replies', async () => {
  let calls = 0;
  const ranker = createRanker(weights, {}, async views => {
    if (++calls === 1) throw Error('encoder unavailable');
    return views.map(vector);
  });
  for (const invalid of [null, '  ', 'a'.repeat(201)]) await assert.rejects(ranker.interpret(invalid), /Invalid prompt/);
  assert.equal(calls, 0);
  const ask = () => ranker.interpret('Только книга');
  const [, first, second] = await Promise.all([assert.rejects(ask(), /encoder unavailable/), ask(), ask()]);
  first.matches[0].role = 'background';
  assert.equal(second.matches[0].role, 'main');
  assert.deepEqual(await ask(), second);
  assert.equal(calls, 2);
});

test('review sends only the draft and prompt to loopback and enforces literal roles', async () => {
  const text = 'Только книга, на фоне лампа, без монеты';
  const input = describe(text);
  const result = asResult(input, input.included);
  const ranking = labels.slice(0, 8).map(key => ({ key, p: 0.5 }));
  const review = reviewer({ port: '4123', request: async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:4123/v1/chat/completions');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    const body = JSON.parse(options.body);
    assert.deepEqual(JSON.parse(body.messages[1].content), { text, draft: ['book', 'bg:lamp'] });
    return completion(['book', 'lamp', 'phone', 'coin', 'bg:book']);
  } });
  const output = await review(text, { input, ranking, result });
  assert.deepEqual(output.matches.map(m => [m.key, m.role]), [['book', 'main'], ['lamp', 'background']]);
});

test('review enforces exclusions even when additional suggestions are allowed', async () => {
  const text = 'Пример без монеты';
  const input = describe(text);
  const review = reviewer({ port: '8081', request: async () => completion(['bg:coin', 'lamp']) });
  const output = await review(text, { input, result: asResult(input, []) });
  assert.deepEqual(keys(output), ['lamp']);
});

test('review rejects invalid endpoints, prompts, HTTP errors and unknown keys', async () => {
  for (const port of ['0', '65536', '9/path', '9@host']) assert.throws(() => reviewer({ port }), /QWEN_PORT/);
  const input = describe('Пример');
  const analysis = { input, ranking: [], result: asResult(input, []) };
  const mock = response => reviewer({ port: '8081', request: async () => response });
  await assert.rejects(mock(null)('   ', analysis), /Invalid prompt/);
  await assert.rejects(mock(new Response(null, { status: 503 }))('Пример', analysis), /503/);
  await assert.rejects(mock(completion(['unknown']))('Пример', analysis), /Unexpected catalog key/);
});
