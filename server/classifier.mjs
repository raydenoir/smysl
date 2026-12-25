import training from './training.json' with { type: 'json' };
import { concepts } from './concepts.mjs';

export const examples = [
  ...Object.entries(training).flatMap(([key, texts]) => texts.map(text => ({ key, text }))),
  // The ten-object baseline predates the savings and career classes.
  ...concepts.flatMap(({ key, phrases }) => phrases.map(text => ({
    key: /создавать запас|денежный резерв/.test(text) ? 'bank' : /Строить карьеру/.test(text) ? 'briefcase' : key, text,
  }))),
];

export function cosine(a, b) {
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
}

// Kernel ridge regression on frozen sentence vectors. Solve (K + λI) A = Y
// once for all labels with a Cholesky factor. No inverse or random initialisation.
function fit(vectors, targets, lambda) {
  const L = vectors.map((v, i) => {
    const row = new Float64Array(i + 1);
    for (let j = 0; j <= i; j++) row[j] = kernel(cosine(v, vectors[j]));
    row[i] += lambda;
    return row;
  });
  for (let i = 0; i < L.length; i++) {
    for (let j = 0; j <= i; j++) {
      let value = L[i][j];
      for (let k = 0; k < j; k++) value -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(value) : value / L[j][j];
    }
  }
  for (const y of targets) {
    for (let i = 0; i < L.length; i++) {
      for (let j = 0; j < i; j++) y[i] -= L[i][j] * y[j];
      y[i] /= L[i][i];
    }
    for (let i = L.length - 1; i >= 0; i--) {
      for (let j = i + 1; j < L.length; j++) y[i] -= L[j][i] * y[j];
      y[i] /= L[i][i];
    }
  }
  return targets;
}

const kernel = similarity => similarity * (1 + similarity) / 2;

export async function trainClassifier(embedding, samples = examples) {
  const labels = [...new Set(samples.map(row => row.key))];
  const vectors = [];
  // Bounded batches also keep padding and ONNX memory use under control.
  for (let i = 0; i < samples.length; i += 32) {
    vectors.push(...await embedding(samples.slice(i, i + 32).map(row => row.text)));
  }
  const targets = labels.map(key => Float64Array.from(samples, row => Number(row.key === key)));
  const weights = fit(vectors, targets, .35);
  return vector => {
    const similarities = vectors.map(v => cosine(v, vector));
    const features = similarities.map(kernel);
    return labels.map((key, index) => {
      let nearest = -1, score = 0;
      for (let i = 0; i < samples.length; i++) {
        score += weights[index][i] * features[i];
        if (samples[i].key === key) nearest = Math.max(nearest, similarities[i]);
      }
      return { key, score, nearest };
    }).sort((a, b) => b.score - a.score);
  };
}
