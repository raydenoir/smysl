import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { createInterpreter, encode, MODEL, MODEL_REVISION } from '../server/semantic.mjs';
import { objectNames } from '../server/concepts.mjs';

const ideas = JSON.parse(
  await readFile(new URL('../benchmarks/legacy/ideas.json', import.meta.url), 'utf8'),
);
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
});
try {
  const { matchObjects } = await server.ssrLoadModule('/src/model.ts');
  let calls = 0;
  const interpreter = createInterpreter((texts) => {
    calls++;
    return encode(texts);
  });
  const rows = [];
  const seen = new Set();
  for (const [group, prompt, allowed, forbidden] of ideas) {
    if (
      seen.has(prompt) ||
      [...allowed, ...forbidden].some((key) => !Object.hasOwn(objectNames, key)) ||
      (group === 'absent') !== (allowed.length === 0)
    )
      throw new Error('Invalid case: ' + prompt);
    seen.add(prompt);
    const before = calls;
    const result = await interpreter.interpret(prompt);
    const score = (matches) => {
      const keys = matches.map((item) => item.key);
      return {
        keys,
        correct: allowed.length ? allowed.includes(keys[0]) : keys.length === 0,
        violation: keys.some((key) => forbidden.includes(key)),
      };
    };
    rows.push({
      group,
      prompt,
      usedEncoder: calls !== before,
      lexical: score(matchObjects(prompt).slice(0, 6)),
      editor: score(result.matches),
    });
  }
  const metrics = {};
  for (const group of new Set(rows.map((r) => r.group))) {
    const subset = rows.filter((r) => r.group === group);
    metrics[group] = { n: subset.length };
    for (const method of ['lexical', 'editor']) {
      metrics[group][method] = {
        correct: subset.filter((r) => r[method].correct).length,
        violations: subset.filter((r) => r[method].violation).length,
      };
    }
  }
  console.log(JSON.stringify({ model: MODEL, revision: MODEL_REVISION, metrics, rows }, null, 2));
} finally {
  await server.close();
}
