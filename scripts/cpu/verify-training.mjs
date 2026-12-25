import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hash } from '../learning/data.mjs';

for (const name of ['slots.json','ranker.json','selection.json']) {
  const built=hash(readFileSync('.cache/cpu/'+name));
  const shipped=hash(readFileSync('server/cpu/'+name));
  assert.equal(built,shipped,'Different training artifact: '+name);
  console.log(name,built);
}
