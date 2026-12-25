import fs from 'node:fs';
import { join, parse, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { objectNames } from '../../server/concepts.mjs';

const fields = ['schemaVersion', 'prompt', 'source', 'method', 'confidence', 'proposal', 'rating', 'corrected'];
// Schema v1 also covers downloads from retired providers.
const recordedMethods = ['hybrid-v2', 'hybrid-v3', 'ranker', 'cpu-v5', 'sets-v6', 'sets-v6-multi', 'jev', 'qwen3'];
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validChoices = (items, max) => Array.isArray(items) && items.length <= max && items.every(item =>
  record(item) && Object.keys(item).length === 2 && typeof item.key === 'string'
  && Object.hasOwn(objectNames, item.key) && ['main', 'background'].includes(item.role));

function valid(row) {
  return record(row) && Object.keys(row).every(key => fields.includes(key)) && row.schemaVersion === 1
    && typeof row.prompt === 'string' && row.prompt.trim().length > 0 && row.prompt.length <= 200
    && ['semantic', 'lexical'].includes(row.source)
    && (row.method === undefined || (row.source === 'semantic' && recordedMethods.includes(row.method)))
    && ['confident', 'tentative'].includes(row.confidence)
    && ['good', 'partial', 'poor'].includes(row.rating)
    && validChoices(row.proposal, 6) && new Set(row.proposal.map(item => item.key)).size === row.proposal.length
    && (row.corrected === null || validChoices(row.corrected, 60));
}

function summary() {
  return {
    n: 0, rating: { good: 0, partial: 0, poor: 0 },
    withoutReference: 0, withReference: 0, emptyReference: 0,
    exact: 0, corrected: 0, objectsChanged: 0, rolesOnly: 0,
    added: 0, removed: 0, roleChanges: 0,
  };
}

// Proposals contain unique keys. A person may keep a layer and add copies in either role.
function count(totals, { rating, proposal, corrected }) {
  totals.n++;
  totals.rating[rating]++;
  if (corrected === null) { totals.withoutReference++; return; }
  totals.withReference++;
  if (!corrected.length) totals.emptyReference++;
  let removed = 0, roleChanges = 0;
  for (const { key, role } of proposal) {
    const copies = corrected.filter(item => item.key === key);
    if (!copies.length) removed++;
    else if (!copies.some(item => item.role === role)) roleChanges++;
  }
  const added = corrected.length - proposal.length + removed;
  totals.added += added;
  totals.removed += removed;
  totals.roleChanges += roleChanges;
  if (added || removed) totals.objectsChanged++;
  else if (roleChanges) totals.rolesOnly++;
  else totals.exact++;
  if (added || removed || roleChanges) totals.corrected++;
}

function readFeedback(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > 32 * 1024) return null;
    return JSON.parse(fs.readFileSync(fd, 'utf8'));
  } finally { fs.closeSync(fd); }
}

// Compare the choice multisets without storing prompt text in any report field.
const choices = items => items?.map(({ key, role }) => key + ':' + role).sort() ?? null;

export function summarizeFeedback(directory) {
  if (!directory || /^[/\\]{2}/.test(directory)) throw new Error('Expected a local directory');
  const root = resolve(directory);
  let path = parse(root).root;
  for (const name of root.slice(path.length).split(sep)) {
    path = join(path, name);
    if (!fs.lstatSync(path).isDirectory()) throw new Error('Expected a directory without links');
  }
  const report = { files: 0, invalid: 0, duplicates: 0, overall: summary(), byMethod: {} };
  const seen = new Set();
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.startsWith('smysl-feedback') || !entry.name.endsWith('.json')) continue;
    report.files++;
    let row;
    try { row = readFeedback(join(root, entry.name)); }
    catch { report.invalid++; continue; }
    if (!valid(row)) { report.invalid++; continue; }
    const method = row.method ?? row.source;
    const id = JSON.stringify([row.prompt, method, row.confidence, row.rating, choices(row.proposal), choices(row.corrected)]);
    if (seen.has(id)) { report.duplicates++; continue; }
    seen.add(id);
    count(report.overall, row);
    count(report.byMethod[method] ??= summary(), row);
  }
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) {
    console.error('Укажите каталог командой node scripts/evaluation/feedback.mjs <локальный каталог с оценками>');
    process.exitCode = 1;
  } else {
    try { console.log(JSON.stringify(summarizeFeedback(process.argv[2]), null, 2)); }
    catch {
      console.error('Не удалось прочитать локальный каталог. Проверьте путь, права доступа и отсутствие символьных ссылок.');
      process.exitCode = 1;
    }
  }
}
