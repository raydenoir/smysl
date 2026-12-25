import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

// Exercise the real distribution, API, model and SVG delivery, without a browser.
const { values: { ranker } } = parseArgs({ options: { ranker: { type: 'boolean' } } });
const provider = ranker ? 'ranker' : 'local';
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
  for (const [prompt, keys] of prompts) {
    const start = performance.now();
    const response = await fetch(url + '/api/interpret', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.method, ranker ? 'sets-v6' : 'hybrid-v3');
    assert.ok(!('features' in result || 'p' in result || 'ranking' in result));
    if (ranker) assert.equal(result.confidence, 'tentative');
    if (keys.includes('chip')) assert.equal(result.matches.find(m => m.key === 'chip').role, 'background');
    assert.deepEqual(result.matches.map(m => m.key).sort(), keys);
    if (keys.includes('clock')) assert.equal(result.matches.find(m => m.key === 'clock').role, 'background');
    console.log(`${prompt} → ${keys.join(', ') || '∅'} (${(performance.now() - start).toFixed(1)} ms)`);
  }
  const variants = async prompt => {
    const response=await fetch(url+'/api/interpret',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({prompt,variants:true})});
    assert.equal(response.status,200);
    return (await response.json()).variants;
  };
  assert.deepEqual(await variants('Только книга и лампа'),[]);
  if(ranker){
    for(const variants of [false,true]){
      const response=await fetch(url+'/api/interpret',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({prompt:'Как накопить на отпуск',multipleThemes:true,variants})});
      assert.equal(response.status,200);
      const data=await response.json();
      const answers=variants?data.variants:[data];
      assert.ok(answers.length);
      for(const answer of answers)assert.equal(answer.method,'sets-v6-multi');
      if(!variants)assert.deepEqual(data.matches.map(m=>m.key).sort(),['bank','suitcase']);
    }
    const choices=await variants('Как накопить на отпуск');
    assert.ok(choices.length>0&&choices.length<=2);
    for(const choice of choices){
      assert.equal(choice.method,'sets-v6');
      assert.ok(choice.matches.length>0);
      assert.notDeepEqual(choice.matches.map(m=>m.key).sort(),['bank','suitcase']);
    }
    console.log('On-demand alternatives OK');
  }
} finally {
  server.kill();
  await exited;
}
