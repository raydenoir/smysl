import assert from 'node:assert/strict';
import { categories } from './metrics.mjs';

// Review regressions against a fixed, committed reference. Never refresh it
// automatically from the same run that is being checked.
export function makeReference({ split, pipeline, runs }) {
  const rows = runs.hybrid.rows;
  const ids = fn => rows.filter(fn).map(r => r.id);
  return {
    split, pipeline, ids: ids(() => true), passed: ids(r => r.pass),
    unsafe: ids(r => r.violations.length), roleErrors: ids(r => r.roleErrors.length),
    automatic: ids(r => r.automatic), autoErrors: ids(r => r.automatic && !r.pass),
  };
}

export function checkRegression(reference, rows) {
  assert.deepEqual(rows.map(r => r.id), reference.ids, 'Different evaluation population');
  const regressions = [];
  const count = (list, fn) => list.filter(fn).length;
  function compare(label, list) {
    const delta = count(list, r => r.pass) - count(list, r => reference.passed.includes(r.id));
    if (delta < -1) regressions.push(label + ' ' + delta);
  }
  compare('total', rows);
  for (const cat of categories) compare(cat, rows.filter(r => r.category === cat));
  for (const r of rows) {
    if (r.violations.length && !reference.unsafe.includes(r.id)) regressions.push('new ban violation ' + r.id);
    if (r.roleErrors.length && !reference.roleErrors.includes(r.id)) regressions.push('new role error ' + r.id);
    if (r.automatic && !r.pass && !reference.autoErrors.includes(r.id)) regressions.push('new automatic error ' + r.id);
  }
  if (count(rows, r => r.automatic) < reference.automatic.length - 2) regressions.push('automatic coverage fell');
  if (regressions.length) throw Error('Quality gate failed: ' + regressions.join(', '));
}
