import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Exercise the real distribution, API, model and SVG delivery, without a browser.
const review = process.argv.includes('--review');
const ranker = review || process.argv.includes('--ranker');
const provider = review ? 'review' : ranker ? 'ranker' : 'local';
const server = spawn(process.execPath, ['server/start.mjs'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: '0', INTERPRET_PROVIDER: provider, TRUSTED_PROXY_IPS: '' },
  stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true,
});
const exited = once(server, 'exit');
try {
  const [output] = await Promise.race([
    once(server.stdout, 'data', { signal: AbortSignal.timeout(15000) }),
    exited.then(([code]) => { throw Error('HTTP server exited early: ' + code); }),
  ]);
  const url = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(url);
  assert.equal((await fetch(url)).status, 200);
  const assets = (await readdir('dist/assets')).filter(path => path.endsWith('.svg'));
  const catalog = await Promise.all(['manifest', 'additions'].map(async name =>
    JSON.parse(await readFile(`design/library/${name}.json`, 'utf8')).assets));
  const expected = new Set(await Promise.all(catalog.flat().map(async item =>
    readFile(join('design/library', item.path), 'utf8'))));
  for (const asset of assets) {
    const response = await fetch(url + '/assets/' + asset);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^image\/svg\+xml/);
    const svg = await response.text();
    assert.equal(svg, await readFile(join('dist/assets', asset), 'utf8'));
    expected.delete(svg);
  }
  assert.equal(expected.size, 0, 'Some catalog files are missing from the production build');
  console.log(`${assets.length} SVG assets match the distribution, including the complete catalog.`);
  const prompts = ranker ? [
    ['Только книга и лампа', ['book', 'lamp']],
    ['Только ноутбук и робот, на фоне микросхема, без карты', ['chip', 'laptop', 'robot']],
    ['Космический пингвин на Марсе', []],
    ['Как накопить на отпуск', ['bank', 'suitcase']],
  ] : [
    ['Учёба в своём темпе, будильник на фоне, без ручки', ['book', 'clock']],
    ['Конверт и мишень вместо лампы', ['envelope', 'target']],
    ['Музыка помогает учиться', ['book', 'headphones']],
    ['Только ноутбук и робот, на фоне микросхема, без карты', ['chip', 'laptop', 'robot']],
    ['Покажи чемодан с компасом, но без самолёта', ['compass', 'suitcase']],
    ['Космический пингвин на Марсе', []],
  ];
  let reviewed = 0;
  for (const [prompt, keys] of prompts) {
    const start = performance.now();
    const response = await fetch(url + '/api/interpret', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    if (review && result.method === 'qwen3') reviewed++;
    else assert.equal(result.method, ranker ? 'ranker' : 'hybrid-v3');
    assert.ok(!('features' in result || 'p' in result || 'ranking' in result));
    if (ranker) assert.equal(result.confidence, 'tentative');
    if (keys.includes('chip')) assert.equal(result.matches.find(m => m.key === 'chip').role, 'background');
    assert.deepEqual(result.matches.map(m => m.key).sort(), keys);
    if (keys.includes('clock')) assert.equal(result.matches.find(m => m.key === 'clock').role, 'background');
    console.log(`${prompt} → ${keys.join(', ') || '∅'} (${(performance.now() - start).toFixed(1)} ms)`);
  }
  if (review) assert.ok(reviewed > 0, 'Expected a live response from the Qwen reviewer');
} finally {
  server.kill();
  await exited;
}
