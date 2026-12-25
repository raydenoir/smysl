import assert from 'node:assert/strict';
import test from 'node:test';
import { dimension, revision } from '../server/cpu/encode.mjs';
import { scorer, tokenScores } from '../server/cpu/pool.mjs';
import { scan, sequence, slots, vocabulary } from '../server/cpu/slots.mjs';
import model from '../server/cpu/slots.json' with { type: 'json' };
import { describe, labels } from '../server/learning/features.mjs';

test('scan normalises Russian object names and keeps list and clause boundaries', () => {
  const parts = scan('КОШЕЛЁК + ручку, а книгу — на фон!\nБез лампы.');
  assert.deepEqual(parts.map(({ key, symbol }) => key ?? symbol), [
    'wallet', 'list', 'pen', 'comma', 'contrast', 'book', 'dash', 'onto',
    'ground', 'stop', 'stop', 'without', 'lamp', 'stop',
  ]);
  assert.deepEqual(scan('кошелек'), [{ key: 'wallet', symbol: 'object' }]);
  assert.deepEqual(scan('  '), []);
});

test('sequence returns normalised probabilities in the original token order', () => {
  assert.deepEqual(model.vocabulary, vocabulary);
  const ids = ['not', 'draw', 'object', 'comma', 'keep', 'object'].map(s => vocabulary.indexOf(s));
  const scores = sequence(ids, model);
  assert.equal(scores.length, ids.length);
  for (const row of scores) {
    assert.equal(row.length, 3);
    assert.ok(row.every(p => p >= 0 && p <= 1));
    assert.ok(Math.abs(row.reduce((total, p) => total + p, 0) - 1) < 1e-12);
  }
  // «Не рисуй монету, оставь книгу». The two nouns have the same input ID.
  assert.ok(scores[2][2] > 0.5);
  assert.ok(scores[5][0] > 0.5);
  assert.deepEqual(sequence([], model), []);
});

test('slots keeps repeated mentions separate and uses context on either side', () => {
  const result = slots('Книгу оставь, лампу убери, книгу на фон', model);
  assert.deepEqual(result.map(item => item.key), ['book', 'lamp', 'book']);
  assert.ok(result[0].main > 0.5);
  assert.ok(result[1].ban > 0.5);
  assert.ok(result[2].back > 0.5);
  const list = slots('Убери книгу и ручку, оставь лампу', model);
  assert.deepEqual(list.map(item => item.key), ['book', 'pen', 'lamp']);
  assert.ok(list[0].ban > 0.5 && list[1].ban > 0.5 && list[2].main > 0.5);
  assert.deepEqual(slots('Начнём с тишины', model), []);
});

const encode = data => Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64');

function tokenProjection() {
  const data = new Float32Array((1 + labels.length) * dimension);
  const bias = Array(labels.length).fill(0);
  // Row zero is the centre. Project onto the first and last coordinates.
  data[0] = 2;
  data[dimension - 1] = -1;
  data[dimension] = 5;
  data[3 * dimension - 1] = 5;
  data[labels.length * dimension] = -5;
  bias[0] = -1;
  return { matrix: encode(data), bias };
}

test('tokenScores rejects malformed projection and token dimensions', () => {
  const params = tokenProjection();
  const short = Buffer.from(params.matrix, 'base64').subarray(0, -4).toString('base64');
  assert.throws(() => tokenScores({ ...params, matrix: short }), /Invalid token projection/);
  assert.throws(() => tokenScores({ ...params, bias: params.bias.slice(1) }), /Invalid token projection/);
  const score = tokenScores(params);
  for (const size of [0, dimension - 1, dimension + 1, 2 * dimension - 1]) {
    assert.throws(() => score(new Float32Array(size)), /Invalid token shape/);
  }
});

test('tokenScores pools centred unit vectors by log-mean-exp and records separate peaks', () => {
  const tokens = new Float32Array(3 * dimension);
  // After centring and normalisation: (3/5, 4/5), (0, -1), (0, 0).
  for (const [i, [x, y]] of [[5, 3], [2, -9], [2, -1]].entries()) {
    tokens[i * dimension] = x;
    tokens[(i + 1) * dimension - 1] = y;
  }
  const { logits, peaks } = tokenScores(tokenProjection())(tokens);
  assert.equal(logits.length, labels.length);
  assert.equal(peaks.length, labels.length);
  assert.deepEqual(peaks.slice(0, 2), [2, 4]);
  assert.equal(peaks.at(-1), 0);
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12);
  close(logits[0], Math.log((Math.exp(2) + 2 * Math.exp(-1)) / 3));
  close(logits[1], Math.log((Math.exp(4) + Math.exp(-5) + 1) / 3));
  close(logits.at(-1), Math.log((Math.exp(-3) + 2) / 3));
  assert.ok(logits.slice(2, -1).every(value => value === 0));
});

test('scorer rejects a stale encoder or reordered classes before decoding weights', () => {
  const reordered = [labels[1], labels[0], ...labels.slice(2)];
  assert.throws(() => scorer({ revision: 'stale', labels }), /Incompatible CPU ranker/);
  assert.throws(() => scorer({ revision, labels: reordered }), /Incompatible CPU ranker/);
  assert.throws(() => scorer({ revision, labels: labels.slice(0, -1) }), /Incompatible CPU ranker/);
});

test('scorer ranks every object by fused probability and omits the rejection class', () => {
  const linear = new Float32Array((1 + 2 * labels.length) * dimension);
  linear[2 * dimension] = 1;
  const rank = scorer({
    revision, labels, token: tokenProjection(),
    linear: { dimension, data: encode(linear) },
    // A one-split tree favours the second class by its title projection.
    fusion: { bias: 0, trees: [[[0, 0.5, 1, 2], [-1], [1]]] },
  });
  const input = describe('Тишина');
  const mean = new Float32Array(dimension);
  mean[0] = 1;
  const results = rank({ input, means: input.views.map(() => mean), tokens: new Float32Array(dimension) });
  assert.equal(results.length, labels.length - 1);
  assert.deepEqual(new Set(results.map(r => r.key)), new Set(labels.slice(0, -1)));
  assert.equal(results[0].key, labels[1]);
  assert.ok(results[0].p > 0.5 && results.slice(1).every(r => r.p < 0.5));
});
