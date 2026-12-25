import { createHash } from 'node:crypto';
import { probability } from '../../server/confidence.mjs';

export const hash = data => createHash('sha256').update(data).digest('hex');
const mean = values => values.reduce((a,b) => a+b, 0) / values.length;

// Standardise on each training fold only. Collapse centering & scaling into
// the exported intercept and coefficients for a small runtime scorer.
export function fit(rows) {
  if (!rows.length) throw Error('Empty calibration fold');
  const fields = Object.keys(rows[0].features);
  const centers = fields.map(field => mean(rows.map(r => r.features[field])));
  const scales = fields.map((field, j) => Math.sqrt(mean(rows.map(r => (r.features[field] - centers[j]) ** 2))) || 1);
  const x = rows.map(r => [1, ...fields.map((field,j) => (r.features[field] - centers[j]) / scales[j])]);
  const weights = x[0].map(() => 0);
  // Deterministic full-batch logistic loss with L2 penalty. No intercept penalty.
  for (let it = 0; it < 600; it++) {
    const grad = weights.map((w, j) => j ? .04 * w : 0);
    for (const [i, v] of x.entries()) {
      const z = v.reduce((s,f,j) => s + f * weights[j], 0);
      const err = (1 / (1 + Math.exp(-z)) - Number(rows[i].pass)) / rows.length;
      for (let j = 0; j < v.length; j++) grad[j] += v[j] * err;
    }
    for (let j = 0; j < weights.length; j++) weights[j] -= .2 * grad[j];
  }
  const betas = fields.map((_,j) => weights[j+1] / scales[j]);
  const bias = weights[0] - centers.reduce((s, v, j) => s + v * betas[j], 0);
  return { bias, weights: Object.fromEntries(fields.map((f,j) => [f, betas[j]])) };
}

export const fold = group => parseInt(hash(group).slice(0,8), 16) % 5;
export function crossFit(rows) {
  const estimators = Array.from({ length: 5 }, (_, i) => fit(rows.filter(r => fold(r.group) !== i)));
  return rows.map(r => ({ ...r, p: probability(r.features, estimators[fold(r.group)]) }));
}

export function risk(rows, threshold, total = rows.length) {
  const active = rows.filter(r => !r.features.unresolved && r.p >= threshold);
  const errors = active.filter(r => !r.pass).length;
  return { threshold, n: active.length, errors, coverage: active.length / total, risk: active.length ? errors / active.length : null };
}

export function chooseThreshold(rows, total, target = .1, min = 20) {
  // Fixed grid, choose the broadest feasible operating point. If none meets
  // the empirical target, show every nonempty proposal for review.
  const grid = Array.from({ length: 100 }, (_, i) => risk(rows, i / 100, total));
  return grid.find(r => r.n >= min && r.risk <= target) ?? risk(rows, 1.01, total);
}

export function reliability(rows, baseRate) {
  if (!rows.length) return null;
  const bins = Array.from({ length: 10 }, (_, i) => {
    const group = rows.filter(r => Math.min(9, Math.floor(10 * r.p)) === i);
    return group.length && { lower: i/10, n: group.length, predicted: mean(group.map(r => r.p)), observed: mean(group.map(r => +r.pass)) };
  }).filter(Boolean);
  return {
    n: rows.length, brier: mean(rows.map(r => (r.p - Number(r.pass)) ** 2)),
    constantBrier: mean(rows.map(r => (baseRate - Number(r.pass)) ** 2)),
    ece: bins.reduce((s, b) => s + b.n * Math.abs(b.predicted - b.observed), 0) / rows.length,
    bins,
  };
}
