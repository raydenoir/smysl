import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hash } from '../learning/data.mjs';

for (const name of ['model.json','selection.json']) {
  const built=hash(readFileSync('.cache/sets/'+name));
  const shipped=hash(readFileSync('server/sets/'+name));
  assert.equal(built,shipped,'Different training artifact: '+name);
  console.log(name,built);
}
