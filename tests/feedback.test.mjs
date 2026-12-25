import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs, { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { summarizeFeedback } from '../scripts/evaluation/feedback.mjs';

const book = { key: 'book', role: 'main' }, cup = { key: 'cup', role: 'background' };
const base = {
  schemaVersion: 1, prompt: 'PRIVATE_QUERY', source: 'semantic', method: 'hybrid-v2',
  confidence: 'confident', rating: 'good', proposal: [book, cup], corrected: [cup, book],
};
const cli = (...args) => spawnSync(process.execPath, [
  fileURLToPath(new URL('../scripts/evaluation/feedback.mjs', import.meta.url)), ...args,
], { encoding: 'utf8' });

function folder(t) {
  const tmp = realpathSync(tmpdir());
  const root = mkdtempSync(join(tmp, 'smysl-reviews-'));
  t.after(() => {
    assert.equal(dirname(root), tmp);
    rmSync(root, { recursive: true, force: true });
  });
  let index = 0;
  const add = patch => writeFileSync(join(root, `smysl-feedback (${++index}).json`), JSON.stringify({ ...base, ...patch }));
  return { root, add };
}

test('separates missing and empty references, deduplicates downloads and ignores layer order', t => {
  const { root, add } = folder(t);
  add({});
  add({ proposal: [cup, book], corrected: [book, cup] });
  add({ corrected: null });
  add({ rating: 'poor', corrected: [] });
  add({ source: 'lexical', method: undefined, proposal: [], corrected: [] });
  const { files, invalid, duplicates, overall, byMethod } = summarizeFeedback(root);
  assert.deepEqual([files, invalid, duplicates], [5, 0, 1]);
  assert.deepEqual(overall, {
    n: 4, rating: { good: 3, partial: 0, poor: 1 },
    withoutReference: 1, withReference: 3, emptyReference: 2,
    exact: 2, corrected: 1, objectsChanged: 1, rolesOnly: 0,
    added: 0, removed: 2, roleChanges: 0,
  });
  assert.equal(byMethod.lexical.exact, 1);
  assert.equal(byMethod['hybrid-v2'].n, 3);
});

test('counts role-only fixes, combined edits and repeated objects without matching one copy twice', t => {
  const { root, add } = folder(t);
  const background = { ...book, role: 'background' };
  add({ method: 'qwen3', rating: 'partial', corrected: [background, cup] });
  add({ method: 'jev', rating: 'poor', corrected: [background, background] });
  add({ method: undefined, rating: 'partial', corrected: [background, book, cup] });
  const { overall, byMethod } = summarizeFeedback(root);
  assert.equal(overall.corrected, 3);
  assert.equal(overall.objectsChanged, 2);
  assert.equal(overall.rolesOnly, 1);
  assert.equal(overall.roleChanges, 2);
  assert.equal(byMethod.qwen3.rolesOnly, 1);
  assert.equal(byMethod.jev.removed, 1);
  assert.equal(byMethod.jev.added, 1);
  assert.equal(byMethod.semantic.roleChanges, 0);
  assert.equal(byMethod.semantic.added, 1);
});

test('rejects malformed, oversized and out-of-schema input, including unknown methods and keys', t => {
  const { root, add } = folder(t);
  const invalid = [
    { schemaVersion: 2 }, { prompt: ' ' }, { prompt: 'x'.repeat(201) }, { source: 'preset' },
    { method: '__proto__' }, { rating: 'unknown' }, { confidence: 'high' }, { corrected: undefined },
    { proposal: [book, book] }, { proposal: [null] }, { corrected: Array(61).fill(book) },
    { corrected: [{ key: 'constructor', role: 'main' }] }, { corrected: [{ ...cup, role: 'foreground' }] },
    { corrected: [{ ...cup, extra: true }] }, { extra: 'private' },
  ];
  invalid.forEach(add);
  writeFileSync(join(root, 'smysl-feedback.json'), '{');
  writeFileSync(join(root, 'smysl-feedback-big.json'), ' '.repeat(33000) + JSON.stringify(base));
  const report = summarizeFeedback(root);
  assert.equal(report.invalid, invalid.length + 2);
  assert.equal(report.overall.n, 0);
  assert.deepEqual(report.byMethod, {});
});

test('CLI only reports counts, without reading unrelated files or subdirectories', t => {
  const { root, add } = folder(t);
  add({});
  const nested = join(root, 'sub');
  mkdirSync(nested);
  const other = join(nested, 'smysl-feedback.json');
  writeFileSync(other, JSON.stringify({ ...base, method: 'jev' }));
  writeFileSync(join(root, 'smysl-project.json'), JSON.stringify(base));
  writeFileSync(join(root, 'smysl-feedback.json.tmp'), 'invalid');
  writeFileSync(join(root, 'smysl-feedback-PRIVATE_FILE.json'), '{PRIVATE_CONTENT');
  const output = cli(root);
  assert.equal(output.status, 0);
  assert.equal(output.stderr, '');
  assert.doesNotMatch(output.stdout, /PRIVATE/);
  const report = JSON.parse(output.stdout);
  assert.deepEqual([report.files, report.invalid, report.overall.n], [2, 1, 1]);
  const missing = cli(join(root, 'PRIVATE_MISSING'));
  assert.equal(missing.status, 1);
  assert.doesNotMatch(missing.stderr + missing.stdout, /PRIVATE/);
  assert.equal(cli().status, 1);
});

test('refuses linked folders and skips file symlinks', t => {
  const { root } = folder(t);
  const nested = join(root, 'sub');
  mkdirSync(nested);
  const other = join(nested, 'smysl-feedback.json');
  writeFileSync(other, JSON.stringify(base));
  const alias = join(root, 'smysl-feedback-alias.json');
  try {
    symlinkSync(nested, alias, 'junction');
  } catch (error) {
    if (process.platform !== 'win32' || error.code !== 'EPERM') throw error;
    t.diagnostic('Windows denied the temporary junction. Using a simulated lstat result.');
    const stat = fs.lstatSync;
    t.mock.method(fs, 'lstatSync', path => path === alias ? { isDirectory: () => false } : stat(path));
  }
  assert.throws(() => summarizeFeedback(alias));
  try {
    symlinkSync(other, join(root, 'smysl-feedback-link.json'), 'file');
  } catch (error) {
    if (process.platform !== 'win32' || error.code !== 'EPERM') throw error;
    t.diagnostic('Windows denied the temporary file symlink. Using a simulated directory entry.');
    const list = fs.readdirSync;
    t.mock.method(fs, 'readdirSync', (path, options) => [
      ...list(path, options), { name: 'smysl-feedback-link.json', isFile: () => false, isSymbolicLink: () => true },
    ]);
  }
  assert.equal(summarizeFeedback(root).files, 0);
});
