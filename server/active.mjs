import { createInterpretProvider as previous } from './providers.mjs';
import { makeContextEncoder } from './cpu/encode.mjs';
import { createSets } from './sets/predict.mjs';
import model from './sets/model.json' with { type: 'json' };
import selection from './sets/selection.json' with { type: 'json' };

export function createInterpretProvider(config = process.env) {
  const name=config.INTERPRET_PROVIDER || (config.TYPESAFE_API_KEY ? 'jev' : 'ranker');
  if(name==='ranker')return createSets(model,selection.config,makeContextEncoder(config.MODEL_CACHE_DIR));
  return previous(config);
}
