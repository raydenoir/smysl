import assert from 'node:assert/strict';
import { objectNames } from '../../server/concepts.mjs';

export const categories = ['single', 'figurative', 'multi', 'constraints', 'reject'];
const normalize = text => text.toLowerCase().replaceAll('ё', 'е').replace(/[^\p{L}\d]/gu, '');

export function validateCases(cases, reserved = []) {
  const ids = new Set(), texts = new Set(reserved.map(normalize));
  assert.ok(cases.length, 'Empty evaluation split');
  for (const { id, text, category, group, must, allowed, forbidden, roles = {} } of cases) {
    assert.ok(id && !ids.has(id) && group && categories.includes(category), id);
    assert.ok(text.trim().length && text.length <= 200 && !texts.has(normalize(text)), `Duplicate or invalid prompt: ${id}`);
    ids.add(id);
    texts.add(normalize(text));
    for (const keys of [allowed, forbidden, must.flat()]) {
      assert.ok(keys.every(key => Object.hasOwn(objectNames, key)) && new Set(keys).size === keys.length, id);
    }
    assert.ok(must.every(options => options.length && options.every(key => allowed.includes(key))), id);
    assert.ok(forbidden.every(key => !allowed.includes(key)), id);
    for (const [key, role] of Object.entries(roles)) {
      assert.ok(must.some(opts => opts.length === 1 && opts.includes(key)) && ['background','main'].includes(role), id);
    }
    assert.equal(category === 'reject', must.length === 0, id);
    assert.equal(category === 'reject', allowed.length === 0, id);
    if (category === 'multi') assert.ok(must.length >= 2, id);
  }
}

// Evaluate every proposed layer, even when the editor would first ask for approval.
export function judge(row, { matches, confidence }) {
  const keys = matches.map(m => m.key);
  assert.ok(keys.length <= 6 && new Set(keys).size === keys.length
    && keys.every(key => Object.hasOwn(objectNames, key)), row.id);
  const missed = row.must.filter(options => !options.some(key => keys.includes(key)));
  const extra = keys.filter(key => !row.allowed.includes(key));
  const violations = keys.filter(key => row.forbidden.includes(key));
  const roles = Object.entries(row.roles ?? {});
  const roleErrors = roles.filter(([key, role]) => matches.find(m => m.key === key)?.role !== role).map(([key]) => key);
  return {
    roles: roles.length, roleErrors, background: matches.filter(m => m.role === 'background').map(m => m.key),
    id: row.id, category: row.category, group: row.group, keys, missed, extra, violations,
    required: row.must.length, hasBan: row.forbidden.length > 0,
    automatic: !!keys.length && confidence === 'confident',
    pass: !missed.length && !extra.length && !violations.length && !roleErrors.length,
  };
}

const sum = (rows, fn) => rows.reduce((acc, r) => acc + Number(fn(r)), 0);
const ratio = (a, b) => b ? a / b : null;

export function summarize(rows) {
  const positives = rows.filter(r => r.required);
  const negatives = rows.filter(r => !r.required);
  const prohibitions = rows.filter(r => r.hasBan);
  const automatic = rows.filter(r => r.automatic);
  const required = sum(rows, r => r.required);
  const proposed = sum(rows, r => r.keys.length);
  const hits = sum(rows, r => r.pass);
  return {
    n: rows.length, hits, strict: ratio(hits, rows.length),
    roles: sum(rows, r => r.roles), roleErrors: sum(rows, r => r.roleErrors.length),
    recall: ratio(required - sum(rows, r => r.missed.length), required),
    precision: ratio(proposed - sum(rows, r => r.extra.length), proposed),
    rejected: sum(negatives, r => r.pass), negatives: negatives.length,
    violations: sum(prohibitions, r => r.violations.length > 0), prohibitions: prohibitions.length,
    missedAll: sum(positives, r => !r.keys.length),
    automatic: automatic.length, automaticErrors: sum(automatic, r => !r.pass),
    review: sum(rows, r => r.keys.length > 0 && !r.automatic),
  };
}

// Resample entire prompt families, retaining the pair of decisions for each prompt.
export function pairedDelta(before, after, iterations = 5000) {
  assert.equal(before.length, after.length);
  let wins = 0, losses = 0;
  const byGroup = new Map();
  for (const [i, row] of before.entries()) {
    assert.equal(row.id, after[i].id);
    const diff = Number(after[i].pass) - Number(row.pass);
    if (diff > 0) wins++;
    if (diff < 0) losses++;
    const family = byGroup.get(row.group) ?? { diff: 0, count: 0 };
    family.diff += diff;
    family.count++;
    byGroup.set(row.group, family);
  }
  const families = [...byGroup.values()];
  let seed = 20261225;
  const deltas = Array.from({ length: iterations }, () => {
    let diff = 0, count = 0;
    for (let j = 0; j < families.length; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const family = families[Math.floor(seed / 2 ** 32 * families.length)];
      diff += family.diff;
      count += family.count;
    }
    return diff / count;
  }).sort((a, b) => a - b);
  return {
    groups: families.length, wins, losses, change: (wins - losses) / before.length,
    interval95: [.025, .975].map(p => deltas[Math.floor(iterations * p)]),
  };
}
