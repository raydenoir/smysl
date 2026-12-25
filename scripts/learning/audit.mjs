import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { corpus, normalized, read } from './data.mjs';

// Keep split names fixed. No fixture values, individual hashes or parser errors
// belong in either output, including when a file is malformed.
const previous = ['smoke', 'dev', 'test', 'extra', 'holdout', 'calibration', 'blind', 'transfer'];
const criteria = { minCharacters: 12, minDistinctTokens: 3, minJaccard: 0.8 };

function prepare({ text, prompt, group }) {
  const input = text ?? prompt;
  const key = normalized(input);
  const chars = Array.from(key);
  const trigrams = new Set();
  if (chars.length >= criteria.minCharacters) {
    for (let i = 2; i < chars.length; i++) trigrams.add(chars[i - 2] + chars[i - 1] + chars[i]);
  }
  const tokens = new Set(input.toLowerCase().replaceAll('ё', 'е').match(/[\p{L}\d]+/gu));
  if (tokens.size < criteria.minDistinctTokens) tokens.clear();
  return { key, group, trigrams, tokens };
}

function summarize(rows) {
  const groups = new Set(rows.map(r => r.group).filter(Boolean));
  return {
    rows: rows.length,
    groups: groups.size,
    ungrouped: rows.filter(r => !r.group).length,
    uniqueNormalized: new Set(rows.map(r => r.key)).size,
    emptyNormalized: rows.filter(r => !r.key).length,
    trigramEligible: rows.filter(r => r.trigrams.size).length,
    tokenEligible: rows.filter(r => r.tokens.size).length,
  };
}

function near(a, b) {
  if (a.size > b.size) return near(b, a);
  if (!a.size || a.size / b.size < criteria.minJaccard) return false;
  let common = 0;
  for (const value of a) if (b.has(value)) common++;
  return common / (a.size + b.size - common) >= criteria.minJaccard;
}

function compare(left, right) {
  let exactPairs = 0, trigramPairs = 0, tokenPairs = 0, nearPairs = 0;
  const exactRows = new Set(), nearRows = new Set();
  for (const a of left) {
    for (const b of right) {
      if (a.key === b.key) {
        exactPairs++;
        exactRows.add(a);
        continue;
      }
      const trigram = near(a.trigrams, b.trigrams);
      const token = near(a.tokens, b.tokens);
      if (trigram) trigramPairs++;
      if (token) tokenPairs++;
      if (trigram || token) {
        nearPairs++;
        nearRows.add(a);
      }
    }
  }
  const groups = rows => new Set(Array.from(rows, r => r.group).filter(Boolean)).size;
  return {
    exactPairs, exactLeftRows: exactRows.size, exactLeftGroups: groups(exactRows),
    trigramPairs, tokenPairs, nearPairs, nearLeftRows: nearRows.size, nearLeftGroups: groups(nearRows),
  };
}

function audit() {
  const splits = { train: corpus().map(prepare) };
  if (!splits.train.length) throw Error();
  for (const name of [...previous, 'locked', 'selection']) {
    const path = name === 'smoke' ? 'tests/fixtures/ideas.json' : `tests/fixtures/ideas-${name}.json`;
    if (name === 'selection' && !existsSync(path)) continue;
    splits[name] = read(path).map(prepare);
    if (!splits[name].length) throw Error();
  }
  const { locked, selection, train } = splits;
  const others = Object.entries(splits).filter(([name]) => name !== 'locked');
  const lockedVs = Object.fromEntries(others.map(([name, rows]) => [name, compare(locked, rows)]));
  // Count each affected locked row and family once across all reference splits.
  lockedVs.all = compare(locked, others.flatMap(([, rows]) => rows));
  return {
    status: selection ? 'complete' : 'incomplete: missing selection',
    criteria,
    samples: Object.fromEntries(Object.entries(splits).map(([name, rows]) => [name, summarize(rows)])),
    lockedVs,
    selectionVsTrain: selection ? compare(selection, train) : null,
  };
}

try {
  const report = audit();
  mkdirSync('.cache/ml', { recursive: true });
  writeFileSync('.cache/ml/audit.json', JSON.stringify(report, null, 2) + '\n');
  console.log(report.status);
  console.table(report.samples);
  console.table(report.lockedVs);
  if (report.selectionVsTrain) console.table({ selectionVsTrain: report.selectionVsTrain });
  if (report.lockedVs.all.exactPairs || report.selectionVsTrain?.exactPairs) process.exitCode = 1;
} catch {
  console.error('Audit failed. Check input files, schemas and output permissions.');
  process.exitCode = 1;
}
