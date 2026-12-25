// Capture once on the target hardware. This process never grades its inputs.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createQwen, qwenBody } from '../../server/qwen.mjs';
import { createInterpreter } from '../../server/semantic.mjs';
import { parsePrompt } from '../../server/prompt-objects.mjs';
import { lexicalKeys } from '../../server/topics.mjs';

const [method, root] = process.argv.slice(2);
const digest = data => createHash('sha256').update(data).digest('hex');
const split = process.argv.includes('--transfer') ? 'transfer' : 'blind';
const rows = JSON.parse(await readFile('tests/fixtures/ideas-' + split + '.json', 'utf8'));
const record = {
  method, input: digest(JSON.stringify(rows.map(({id, text}) => [id, text]))),
  node: process.version, predictions: [],
};
let client;
if (method === 'baseline' || method === 'v2') {
  record.revision = method === 'v2' ? 'a023a0c' : '0c824b7';
  if (!root || root.startsWith('--')) throw Error('Expected path to checkout of ' + record.revision);
  const previous = await import(pathToFileURL(resolve(root, 'server/semantic.mjs')));
  client = previous.createInterpreter(previous.createLocalEncoder(process.env.MODEL_CACHE_DIR || '.cache/models'));
} else if (['direct', 'rerank'].includes(method)) {
  client = createQwen({ port: process.env.QWEN_PORT });
  record.request = digest(JSON.stringify(qwenBody('')));
  record.model = process.env.QWEN_ID || 'user-supplied';
} else throw Error('Use baseline, v2, direct or rerank');
const retriever = createInterpreter();
async function retrieve(text) {
  const parsed = parsePrompt(text);
  const keys = [...lexicalKeys(parsed), ...(await retriever.rank(text)).map(item => item.key)];
  return [...new Set(keys)].filter(key => !parsed.excluded.has(key)).slice(0, 8);
}
const warmup = 'Открываем кружок вечернего чтения для взрослых';
await client.interpret(warmup, method === 'rerank' ? await retrieve(warmup) : undefined);
for (const { id, text } of rows) {
  const start = performance.now();
  const shortlist = method === 'rerank' ? await retrieve(text) : undefined;
  const { confidence, matches } = await client.interpret(text, shortlist);
  const ms = +(performance.now() - start).toFixed(2);
  const keys = matches.map(m => (m.role === 'background' ? 'bg:' : '') + m.key);
  record.predictions.push({ id, keys, automatic: confidence === 'confident', ms, shortlist });
  if (record.predictions.length % 50 === 0) console.log(method, record.predictions.length);
}
const directory = '.cache/records/' + split;
await mkdir(directory, { recursive: true });
await writeFile(directory + '/' + method + '.json', JSON.stringify(record) + '\n');
