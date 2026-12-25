// Frozen decision rules from 71adfd9. Share the encoder and the original Jev
// concept catalog, but never the new parser, thresholds or training samples.
import { createHash } from 'node:crypto';
import { encode, cosine, MODEL_REVISION } from '../../server/semantic.mjs';
import { concepts, objectNames } from '../../server/concepts.mjs';

function excludedObjects(prompt) {
  const text = prompt.toLowerCase().replaceAll('ё','е');
  const names = { book: /книг/, phone: /телефон/, puzzle: /пазл/, coin: /монет/, headphones: /наушник/, lamp: /ламп/, flowers: /цвет(?:ы|ов|ами)/, folder: /папк/, pen: /ручк/, wallet: /кошел/ };
  const excluded = new Set();
  for (const match of text.matchAll(/(?:^|\s)(?:без|никаких|не нужны|не используй|не добавляй)\s+([^,.!?;]+)/g)) {
    const clause = match[1].split(/\s+(?:но|зато)\s+/)[0];
    for (const [key, pattern] of Object.entries(names)) if (pattern.test(clause)) excluded.add(key);
  }
  if (/не про (?:деньги|финансы)/.test(text)) { excluded.add('coin'); excluded.add('wallet'); }
  return excluded;
}

function namedObjects(prompt) {
  const words = prompt.toLowerCase().replaceAll('ё','е').split(/[^a-zа-я]+/);
  const forms = {
    book: ['книга','книги','книгу','книгой','book'], phone: ['телефон','телефона','телефоном','phone'],
    puzzle: ['пазл','пазлы','пазлов','пазлами','puzzle'], coin: ['монета','монеты','монету','монетой','coin'],
    headphones: ['наушники','наушников','наушниках','наушниками','headphones'], lamp: ['лампа','лампы','лампу','лампой','lamp'],
    flowers: ['цветы','цветов','цветами','букет','flowers'], folder: ['папка','папки','папку','папкой','folder'],
    pen: ['ручка','ручки','ручку','ручкой','pen'], wallet: ['кошелек','кошелька','кошельком','кошельке','кошельки','wallet'],
  };
  const keys = new Map(Object.entries(forms).flatMap(([key, names]) => names.map(name => [name, key])));
  return [...new Set(words.map(word => keys.get(word)).filter(Boolean))];
}

function literalInterpretation(text, excluded) {
  const keys = namedObjects(text).filter(key => !excluded.has(key));
  if (!keys.length) return null;
  if (keys.length > 6) return { source: 'semantic', confidence: 'tentative', matches: [] };
  return {
    source: 'semantic', confidence: 'confident',
    matches: keys.map(key => ({ key, name: objectNames[key], role: 'main', supporting: false, reason: 'Этот объект прямо назван в замысле.' })),
  };
}

export function previousInterpreter(embedding = encode) {
  if (MODEL_REVISION !== '2c4055b12046f11709e9df2c122e59ffbdc2f900'
    || createHash('sha256').update(JSON.stringify(concepts)).digest('hex') !== '4bb7f55a60ce4600298f92d87f2fb4048a3728ed941a33914699f64a9bb56fc0') {
    throw Error('The previous system requires the original MiniLM revision and concept catalog.');
  }
  const anchors = concepts.flatMap(c => c.phrases.map(text => ({ concept: c, text })));
  let vectors;
  const cache = new Map();
  let queue = Promise.resolve();
  async function rank(prompt) {
    if (!vectors) vectors = embedding(anchors.map(a => a.text)).catch(error => { vectors = undefined; throw error; });
    const reference = await vectors;
    const [query] = await embedding([prompt]);
    const best = new Map();
    anchors.forEach((anchor, i) => {
      const score = cosine(query, reference[i]);
      if (!best.has(anchor.concept.key) || best.get(anchor.concept.key).score < score) {
        best.set(anchor.concept.key, { key: anchor.concept.key, score, concept: anchor.concept });
      }
    });
    return [...best.values()].sort((a, b) => b.score - a.score);
  }
  async function run(prompt) {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 200) throw new Error('Введите замысел длиной от 1 до 200 символов.');
    const text = prompt.trim();
    if (cache.has(text)) return cache.get(text);
    const excluded = excludedObjects(text);
    const literal = literalInterpretation(text, excluded);
    if (literal) return literal;
    const ranked = (await rank(text)).filter(r => !excluded.has(r.key));
    const first = ranked[0];
    if (!first) return { source: 'semantic', confidence: 'tentative', matches: [] };
    const matches = first.score < .42 ? [] : ranked.filter(r => r.score >= Math.max(first.score >= .5 ? .48 : .42, first.score * .78)).slice(0, 2).map(r => ({
      key: r.key, name: objectNames[r.key], role: 'main', score: r.score, reason: `Образ «${r.concept.label}».`, supporting: false,
    }));
    if (first.score >= .52 && matches.length < 3) for (const companion of first.concept.support) {
      if (excluded.has(companion.key) || matches.some(m => m.key === companion.key)) continue;
      matches.push({ key: companion.key, name: objectNames[companion.key], role: companion.role ?? 'main', score: null, reason: companion.reason, supporting: true });
      if (matches.length === 3) break;
    }
    const result = { source: 'semantic', confidence: first.score >= .55 ? 'confident' : 'tentative', matches };
    if (cache.size >= 100) cache.clear();
    cache.set(text, result);
    return result;
  }
  return {
    rank,
    interpret(prompt) {
      // Keep CPU inference serial so simultaneous clicks do not multiply memory use.
      const next = queue.then(() => run(prompt));
      queue = next.catch(() => {});
      return next;
    },
  };
}
