import { createInterpreter, createLocalEncoder, interpreter } from './semantic.mjs';
import { createJevInterpreter } from './jev.mjs';
import { createRanker } from './learning/predict.mjs';
import { makeEncoder } from './learning/encoder.mjs';
import spec from './learning/selection.json' with { type: 'json' };
import e5 from './learning/e5.json' with { type: 'json' };

export function createInterpretProvider(config = process.env) {
  const provider = config.INTERPRET_PROVIDER || (config.TYPESAFE_API_KEY ? 'jev' : 'ranker');
  if (provider === 'ranker') {
    return createRanker(e5, spec.config.e5, makeEncoder(e5.meta.id, config.MODEL_CACHE_DIR));
  }
  if (provider === 'local') {
    return config.MODEL_CACHE_DIR ? createInterpreter(createLocalEncoder(config.MODEL_CACHE_DIR)) : interpreter;
  }
  if (provider === 'jev') return createJevInterpreter({ apiKey: config.TYPESAFE_API_KEY, model: config.TYPESAFE_MODEL || 'jev-latest' });
  throw new Error('Режим подбора не поддерживается. Укажите ranker, local или jev в INTERPRET_PROVIDER.');
}
