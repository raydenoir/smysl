import { readFile } from 'node:fs/promises';
import { lexicalKeys } from '../server/topics.mjs';
import { parsePrompt } from '../server/prompt-objects.mjs';
import { interpreter, MODEL, MODEL_REVISION } from '../server/semantic.mjs';

const cases = JSON.parse(await readFile(new URL('../tests/fixtures/ideas.json', import.meta.url), 'utf8'));
let semantic = 0, lexical = 0;
const check = (keys, row) => (!keys.length && row.allowClarification ||
  (row.exact ? keys.join(',') === row.exact.join(',') : row.anyOf.length ? row.anyOf.includes(keys[0]) : !keys.length))
  && !(row.exclude ?? []).some(k => keys.includes(k));
console.log(`${MODEL}@${MODEL_REVISION}`);
for (const [index, row] of cases.entries()) {
  const started = performance.now();
  const result = await interpreter.interpret(row.prompt);
  if (index === 0) {
    const initialMs = performance.now() - started;
    const repeatStarted = performance.now();
    await interpreter.interpret(row.prompt);
    console.log(`First local interpretation: ${initialMs.toFixed(1)} ms; repeat: ${(performance.now() - repeatStarted).toFixed(1)} ms`);
  }
  const keys = result.matches.map(m => m.key);
  const good = check(keys, row);
  semantic += Number(good);
  lexical += Number(check(lexicalKeys(parsePrompt(row.prompt)), row));
  console.log(`${good ? 'PASS' : 'FAIL'} ${row.prompt} → ${keys.join(', ') || 'уточнение запроса'} (${result.confidence})`);
}
console.log(`Semantic: ${semantic}/${cases.length}; lexical baseline: ${lexical}/${cases.length}`);
if (semantic < cases.length * .85) process.exitCode = 1;
