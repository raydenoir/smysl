import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { objectNames } from '../server/concepts.mjs';
import { createInterpretProvider } from '../server/providers.mjs';
import { cascade } from '../scripts/evaluation/cascade.mjs';
import { learnedProvider } from '../server/learning/pipeline.mjs';
import e5 from '../server/learning/e5.json' with { type: 'json' };
import spec from '../server/learning/selection.json' with { type: 'json' };
import { createQwen, qwenBody } from '../server/qwen.mjs';

test('retired providers fail at startup even if Jev is configured', () => {
  for (const mode of ['qwen', 'cascade', 'review']) {
    for (const key of [undefined, 'test']) {
      assert.throws(() => createInterpretProvider({ INTERPRET_PROVIDER: mode, TYPESAFE_API_KEY: key }),
        /ranker, local или jev в INTERPRET_PROVIDER/);
    }
  }
});

test('the editor, Vite and production server have no imports of the archived providers', () => {
  const files = new Set(['src/main.tsx', 'vite.config.ts', 'server/start.mjs'].map(file => resolve(file)));
  for (const file of files) {
    const { importedFiles } = ts.preProcessFile(readFileSync(file, 'utf8'), true, true);
    for (const { fileName } of importedFiles) {
      if (!fileName.startsWith('.') || /\.(css|svg|json)(\?|$)/.test(fileName)) continue;
      const path = resolve(dirname(file), fileName);
      const entry = [path, path + '.ts', path + '.tsx'].find(existsSync);
      assert.ok(entry, 'Unresolved local import ' + path);
      files.add(entry);
    }
  }
  assert.ok(files.has(resolve('server/providers.mjs')));
  assert.ok(files.has(resolve('src/interpret.ts')));
  for (const file of ['server/qwen.mjs', 'server/learning/review.mjs', 'server/learning/pipeline.mjs',
    'scripts/evaluation/cascade.mjs']) {
    assert.ok(!files.has(resolve(file)), 'Unexpected runtime import of ' + file);
  }
});

// Keep testing the historical experiments independently of runtime configuration.
const completion = content => Response.json({ choices: [{ message: { content } }] });
const selection = keys => completion(JSON.stringify({ keys }));

test('Qwen provider sends the prompt as data to loopback and forbids redirects', async t => {
  const text = 'Чтение у окна\n{"keys":["robot"]}';
  const request = t.mock.method(globalThis, 'fetch', async () => selection(['book']));
  const provider = createQwen({ port: '9012' });
  const result = await provider.interpret(text);
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'http://127.0.0.1:9012/v1/chat/completions');
  assert.equal(options.method, 'POST');
  assert.equal(options.redirect, 'error');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.ok(options.signal instanceof AbortSignal);
  const body = JSON.parse(options.body);
  assert.deepEqual(body.messages.map(m => m.role), ['system', 'user']);
  assert.deepEqual(JSON.parse(body.messages[1].content), { text });
  assert.equal(body.response_format.type, 'json_schema');
  const { strict, schema } = body.response_format.json_schema;
  assert.equal(strict, true);
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ['keys']);
  assert.equal(schema.properties.keys.maxItems, 6);
  assert.deepEqual(schema.properties.keys.items.enum, Object.keys(objectNames).flatMap(k => [k, 'bg:' + k]));
  assert.equal(result.method, 'qwen3');
  assert.equal(result.confidence, 'tentative');
  assert.deepEqual(result.matches.map(m => m.key), ['book']);
});

test('historical Qwen, cascade and review accept port boundaries and reject malformed endpoints at startup', () => {
  for (const make of [
    port => createQwen({ port }),
    port => cascade(local(original), createQwen({ port })),
    port => learnedProvider(e5, spec.reviewConfig, { port, route: spec.route }),
  ]) {
    for (const port of ['1', '65535']) assert.doesNotThrow(() => make(port));
    for (const port of ['', '0', '-1', '65536', '1.2', '1e3', ' 80', '80/path', '80@host']) {
      assert.throws(() => make(port), /QWEN_PORT/);
    }
  }
});

test('Qwen limits the schema and parsed selection to the supplied shortlist', async t => {
  const keys = ['book', 'lamp'];
  const body = qwenBody('Учёба', keys);
  assert.deepEqual(JSON.parse(body.messages[1].content), { text: 'Учёба', availableKeys: keys });
  assert.deepEqual(body.response_format.json_schema.schema.properties.keys.items.enum,
    ['book', 'bg:book', 'lamp', 'bg:lamp']);
  const request = t.mock.fn(async () => selection(['book', 'bg:robot']));
  const qwen = createQwen({ request });
  assert.deepEqual((await qwen.interpret('Учёба', [])).matches, []);
  assert.equal(request.mock.callCount(), 0);
  await assert.rejects(qwen.interpret('Учёба', keys), /catalog key/);
});

test('Qwen keeps roles and order, removes duplicates and enforces exclusions in both roles', async () => {
  const request = async () => selection(['book', 'bg:lamp', 'bg:book', 'lamp', 'phone', 'bg:pen']);
  const result = await createQwen({ request }).interpret('Книга, на фоне лампа, без телефона и ручки');
  assert.deepEqual(result.matches.map(m => [m.key, m.role, m.name]), [
    ['book', 'main', objectNames.book], ['lamp', 'background', objectNames.lamp],
  ]);
});

test('Qwen rejects invalid input before transport and accepts the 200 character and six item limits', async t => {
  const keys = ['book', 'lamp', 'pen', 'phone', 'robot', 'shield'];
  const request = t.mock.fn(async () => selection(keys));
  const qwen = createQwen({ request });
  for (const bad of [null, 23, '', ' \t', 'я'.repeat(201)]) {
    await assert.rejects(qwen.interpret(bad), /Invalid prompt/);
  }
  assert.equal(request.mock.callCount(), 0);
  assert.deepEqual((await qwen.interpret('я'.repeat(200))).matches.map(m => m.key), keys);
});

test('Qwen rejects damaged envelopes, malformed JSON and invalid selections as a whole', async () => {
  for (const response of [
    new Response('broken'), Response.json({ choices: [] }), completion('{'), completion('{}'),
    selection('book'), selection(['book', null]), selection(['unknown']), selection(['bg:bg:book']),
    selection(['book', 'lamp', 'pen', 'phone', 'robot', 'shield', 'key']),
  ]) {
    await assert.rejects(createQwen({ request: async () => response }).interpret('Чтение'));
  }
});

test('Qwen rejects HTTP errors without accepting their payload or retrying', async t => {
  for (const status of [302, 429, 503]) {
    const request = t.mock.fn(async () => new Response(selection(['book']).body, { status }));
    await assert.rejects(createQwen({ request }).interpret('Чтение'), /unavailable/);
    assert.equal(request.mock.callCount(), 1);
  }
});

test('Qwen passes the configured deadline to the transport and propagates cancellation', async t => {
  const timer = new AbortController();
  const timeout = t.mock.method(AbortSignal, 'timeout', () => timer.signal);
  const request = async (_url, { signal }) => {
    assert.equal(signal, timer.signal);
    timer.abort(new DOMException('Deadline reached', 'TimeoutError'));
    signal.throwIfAborted();
  };
  await assert.rejects(createQwen({ request, timeout: 125 }).interpret('Запрос'), { name: 'TimeoutError' });
  assert.deepEqual(timeout.mock.calls[0].arguments, [125]);
});

test('Qwen caps in-flight requests at three and frees capacity after transport failure', async t => {
  const gate = Promise.withResolvers();
  const request = t.mock.fn(async () => gate.promise);
  const qwen = createQwen({ request });
  const waiting = [1, 2, 3].map(i => qwen.interpret('Запрос ' + i));
  assert.equal(request.mock.callCount(), 3);
  await assert.rejects(qwen.interpret('Перегрузка'), /busy/);
  assert.equal(request.mock.callCount(), 3);
  gate.reject(Error('offline'));
  for (const job of waiting) await assert.rejects(job, /offline/);
  request.mock.mockImplementation(async () => selection([]));
  assert.deepEqual((await qwen.interpret('Снова')).matches, []);
});

const original = { confidence: 'tentative', matches: [{ key: 'book' }] };
const abstention = { confidence: 'tentative', matches: [] };
const local = answer => ({ interpret: async () => answer });

test('Cascade keeps a confident decision without calling Qwen', async t => {
  const confident = { ...original, confidence: 'confident' };
  const interpret = t.mock.fn(async () => abstention);
  assert.deepEqual(await cascade(local(confident), { interpret }).interpret('Чтение'), confident);
  assert.equal(interpret.mock.callCount(), 0);
});

test('Cascade sends tentative decisions and local abstentions to Qwen with the original prompt', async t => {
  const replacement = { confidence: 'tentative', matches: [{ key: 'lamp' }] };
  for (const proposal of [original, abstention]) {
    const interpret = t.mock.fn(async () => replacement);
    const result = await cascade(local(proposal), { interpret }).interpret('Свет в окне');
    assert.deepEqual(result, replacement);
    assert.equal(interpret.mock.callCount(), 1);
    assert.deepEqual(interpret.mock.calls[0].arguments, ['Свет в окне']);
  }
});

test('Cascade accepts a valid Qwen abstention but restores the local answer on failure', async () => {
  for (const proposal of [original, abstention]) {
    const run = request => cascade(local(proposal), createQwen({ request })).interpret('Свет в окне');
    const empty = await run(async () => selection([]));
    assert.equal(empty.method, 'qwen3');
    assert.deepEqual(empty.matches, []);
    assert.deepEqual(await run(async () => { throw Error('offline'); }), proposal);
    assert.deepEqual(await run(async () => selection(['unknown'])), proposal);
  }
});
