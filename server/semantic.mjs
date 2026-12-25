import { stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { objectNames } from './concepts.mjs';
import { examples, trainClassifier } from './classifier.mjs';
import { topicConstraints } from './topics.mjs';
import collection from './collection.json' with { type: 'json' };
import { attributes, decision } from './confidence.mjs';
export { cosine } from './classifier.mjs';
import { parsePrompt } from './prompt-objects.mjs';
export { excludedObjects, namedObjects } from './prompt-objects.mjs';

export const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const MODEL_REVISION = '2c4055b12046f11709e9df2c122e59ffbdc2f900';
const MODEL_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'];

async function hasModelSnapshot(directory) {
  try {
    const files = await Promise.all(MODEL_FILES.map(name => stat(join(directory, name))));
    return files.every(file => file.isFile() && file.size > 0);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

export function createLocalEncoder(cacheDir) {
  const cache = cacheDir ? resolve(cacheDir) : fileURLToPath(new URL('../.cache/models/', import.meta.url));
  const snapshot = join(cache, MODEL, MODEL_REVISION);
  let encoder;
  return async texts => {
    if (!encoder) encoder = (async () => {
      const { pipeline } = await import('@huggingface/transformers');
      const options = { dtype: 'q8', device: 'cpu', cache_dir: cache };
      if (await hasModelSnapshot(snapshot)) {
        // A disk path keeps the library's preliminary file discovery offline as well.
        return pipeline('feature-extraction', snapshot.replaceAll('\\', '/'), { ...options, local_files_only: true });
      }
      return pipeline('feature-extraction', MODEL, { ...options, revision: MODEL_REVISION });
    })().catch(error => { encoder = undefined; throw error; });
    const pipe = await encoder;
    const result = await pipe(texts, { pooling: 'mean', normalize: true });
    return result.tolist();
  };
}
export const encode = createLocalEncoder(process.env.MODEL_CACHE_DIR);

const descriptions = {
  ...Object.fromEntries(collection.items.map(({ key, label }) => [key, label])),
  book: 'Книга передаёт интерес к чтению, учёбе и новым знаниям.',
  phone: 'Телефон помогает показать общение на расстоянии и цифровые сервисы.',
  headphones: 'Наушники напоминают о звуке и возможности отгородиться от шума.',
  puzzle: 'Детали пазла соединяются в целое, как части решения или усилия команды.',
  wallet: 'Кошелёк связывает сюжет с личным бюджетом и сбережениями.',
  coin: 'Монета помогает показать стоимость, доход или вложение.',
  lamp: 'Свет лампы передаёт момент, когда появляется идея или приходит ясность.',
  flowers: 'Цветы передают заботу, благодарность или рост.',
  folder: 'Папка собирает разрозненные материалы и помогает показать порядок в делах.',
  pen: 'Ручка помогает показать, как мысль превращается в запись или план.',
  clock: 'Будильник напоминает о распорядке дня и ограниченном времени.',
  envelope: 'Конверт связывает отправителя письма с адресатом.',
  target: 'Мишень показывает, к какому результату мы стремимся.',
};

function views(topic) {
  // Keep the entire utterance as context. A few clauses recover weaker intents
  // without running the encoder separately for every token or every candidate.
  const parts = topic.split(/[,;.!?]+|\s+(?:и|плюс|а также|затем|но|чтобы)\s+/)
    .map(s => s.trim()).filter(s => s.length >= 5);
  return parts.length >= 2 ? [...new Set([topic, ...parts])].slice(0, 4) : [topic];
}

function candidates(parsed, rankings, useCues, catalog) {
  const { included } = parsed;
  const { cues, excluded } = topicConstraints(parsed);
  if (catalog) for (const key of cues.keys()) if (!catalog.has(key)) cues.delete(key);
  if (!useCues) cues.clear();
  const hasExcludedCue = [...cues.keys()].some(key => excluded.has(key));
  const matches = [];
  for (const candidate of rankings[0]) {
    let { key, score, nearest } = candidate;
    if (key === 'none' || included.includes(key) || excluded.has(key)) continue;
    const cue = cues.get(key);
    // Strong evidence from a clause counts even if a different topic dominates
    // the whole sentence. Compare against the negative class in the same view.
    let negative = rankings[0].find(r => r.key === 'none').score;
    let separateClause = false;
    for (const part of rankings.slice(1)) {
      if (part[0].key !== key || part[0].score - .1 <= score) continue;
      score = part[0].score - .1;
      nearest = part[0].nearest;
      negative = part.find(r => r.key === 'none').score;
      separateClause = true;
    }
    const margin = score - negative;
    if (cue) {
      if (negative > .53 && margin < -.32 && nearest < .55) continue;
    } else {
      if (score < .38 || margin < .10 || nearest < .46) continue;
      if ((included.length || cues.size) && score < .56) continue;
      if (hasExcludedCue && !separateClause) continue;
    }
    const strength = score + .25 * nearest + (cue ? .62 : 0);
    matches.push({ key, strength, cue, score, margin, nearest, confident: cue ? margin > .05 || score > .25 : margin > .30 && score > .56 });
  }
  matches.sort((a, b) => b.strength - a.strength);
  const selected = [];
  for (const m of matches) {
    if (!m.cue && selected.length && m.strength < Math.max(.76, matches[0].strength * .72)) continue;
    // A named finance object already covers that topic. If it is banned,
    // the other one is available only for an actual financial request.
    if (['wallet', 'coin'].includes(m.key)
      && [...included, ...selected.map(s => s.key)].some(k => k === 'wallet' || k === 'coin')) continue;
    selected.push(m);
  }
  return selected.slice(0, Math.min(3, 6 - included.length));
}

export function createInterpreter(embedding = encode, { useCues = true, catalog, calibrate = useCues && !catalog } = {}) {
  const samples = catalog ? examples.filter(s => s.key === 'none' || catalog.has(s.key)) : examples;
  let classifier;
  const cache = new Map();
  let queue = Promise.resolve();
  async function rank(topic) {
    classifier ??= trainClassifier(embedding, samples).catch(error => { classifier = undefined; throw error; });
    const classify = await classifier;
    return (await embedding(views(topic))).map(classify);
  }
  async function run(prompt) {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 200) throw new Error('Введите замысел длиной от 1 до 200 символов.');
    const text = prompt.trim();
    if (cache.has(text)) return structuredClone(cache.get(text));
    const parsed = parsePrompt(text, catalog);
    const { included, background, only, topic } = parsed;
    if (included.length > 6) return { result: { source: 'semantic', method: 'hybrid-v2', confidence: 'tentative', matches: [] } };
    const matches = included.map(key => ({
      key, name: objectNames[key], role: background.has(key) ? 'background' : 'main',
      reason: background.has(key) ? 'Вы попросили поместить этот объект на фон.' : 'Этот объект прямо назван в замысле.',
      supporting: false,
    }));
    let confident = true;
    let selected = [], rankings;
    if (topic && !only && included.length < 6 && /[a-zа-я]/.test(topic)) {
      rankings = await rank(topic);
      selected = candidates(parsed, rankings, useCues, catalog);
      for (const { key, cue, confident: strong } of selected) {
        confident &&= strong;
        const reason = cue && cue.word.length <= 50 ? `«${cue.word}» — ${cue.label}. ${descriptions[key]}` : descriptions[key];
        matches.push({ key, name: objectNames[key], role: 'main', reason, supporting: false });
      }
      if (!selected.length) confident = false;
    }
    const features = attributes(text, parsed, selected, rankings?.[0]);
    const legacy = confident && !!matches.length;
    const { p, automatic } = calibrate && matches.length ? decision(features) : { automatic: legacy };
    const result = { source: 'semantic', method: 'hybrid-v2', confidence: automatic ? 'confident' : 'tentative', matches };
    const analysis = { result, features, legacy, p };
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(text, analysis);
    return structuredClone(analysis);
  }
  function analyze(prompt) {
    // Serial inference bounds CPU and memory. Identical queued requests hit the cache.
    const next = queue.then(() => run(prompt));
    queue = next.catch(() => {});
    return next;
  }
  return {
    async rank(prompt) { return (await rank(prompt))[0].filter(r => r.key !== 'none'); },
    analyze,
    async interpret(prompt) { return (await analyze(prompt)).result; },
  };
}

export const interpreter = createInterpreter();
