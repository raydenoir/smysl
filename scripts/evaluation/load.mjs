import { once } from 'node:events';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { parsePrompt } from '../../server/prompt-objects.mjs';
import { createInterpretProvider } from '../../server/providers.mjs';
import { semanticMiddleware } from '../../server/semantic-plugin.mjs';
import { encoders } from '../../server/learning/encoder.mjs';
import selection from '../../server/learning/selection.json' with { type: 'json' };
import dev from '../../tests/fixtures/ideas-dev.json' with { type: 'json' };

// The first request includes loading the local snapshot but no network download.
const ranker = process.argv.includes('--ranker');
const { model, revision } = encoders[ranker ? selection.id : 'mini'];
const cache = process.env.MODEL_CACHE_DIR || '.cache/models';
for (const name of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']) {
  const file = await stat(join(cache, model, revision, name));
  if (!file.isFile() || !file.size) throw Error(`Incomplete local model: ${name}`);
}
const provider = createInterpretProvider({ INTERPRET_PROVIDER: ranker ? 'ranker' : 'local', MODEL_CACHE_DIR: cache });

// Exclude literal-only requests. Sample across the ordered categories, with
// disjoint inputs for the two uncached runs and identical inputs for the replay.
const prompts = [...new Set(dev.map(row => row.text.trim()))].filter(text => {
  const { topic, included, only } = parsePrompt(text);
  return !only && included.length < 6 && /[a-zа-я]/.test(topic);
});
if (prompts.length < 41) throw Error('Need 41 distinct dev prompts requiring inference');
const [first, ...sample] = Array.from({ length: 41 }, (_, i) => prompts[Math.floor(i * prompts.length / 41)]);
const serial = sample.filter((_, i) => i % 2 === 0);
const parallel = sample.filter((_, i) => i % 2 === 1);
const round = value => +value.toFixed(2);

// Each short burst uses its own loopback listener with the standard 20/min
// limiter. The same provider retains the model and result cache across bursts.
async function burst(inputs, concurrency) {
  const middleware = semanticMiddleware(provider.interpret);
  const server = createServer((req, res) => middleware(req, res, () => res.writeHead(404).end()));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/interpret`;
  const queue = inputs.values(), times = [];
  async function worker() {
    for (const prompt of queue) {
      const start = performance.now();
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }), redirect: 'error', signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) throw Error(`Inference returned HTTP ${response.status}`);
      const result = await response.json();
      if (!Array.isArray(result.matches) || result.method !== (ranker ? 'ranker' : 'hybrid-v3')) {
        throw Error('Unexpected inference response');
      }
      times.push(performance.now() - start);
    }
  }
  try {
    const start = performance.now();
    await Promise.all(Array.from({ length: concurrency }, worker));
    const elapsed = performance.now() - start;
    times.sort((a, b) => a - b);
    const percentile = p => round(times[Math.ceil(times.length * p) - 1]);
    return {
      requests: times.length, concurrency, elapsedMs: round(elapsed),
      p50Ms: percentile(.5), p95Ms: percentile(.95), burstRps: round(times.length * 1000 / elapsed),
    };
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

const report = {
  split: 'dev', model, revision, node: process.version,
  firstRequestWithLocalWeightsMs: (await burst([first], 1)).p50Ms,
  serialUncached: await burst(serial, 1),
  serialCached: await burst(serial, 1),
  parallelUncached: await burst(parallel, 4),
  // Process high-water mark, including both server and load generator.
  processPeakRssMiB: round(process.resourceUsage().maxRSS / 1024),
};
await mkdir('.cache/evaluation', { recursive: true });
const output = ranker ? 'load-ranker.json' : 'load.json';
await writeFile(join('.cache/evaluation', output), JSON.stringify(report, null, 2) + '\n');
console.log(report);
