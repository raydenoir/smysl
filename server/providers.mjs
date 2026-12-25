import { createInterpreter, createLocalEncoder, interpreter } from './semantic.mjs';
import { createJevInterpreter } from './jev.mjs';
import { createCPU } from './cpu/predict.mjs';
import { makeContextEncoder } from './cpu/encode.mjs';
import spec from './cpu/selection.json' with { type: 'json' };
import weights from './cpu/ranker.json' with { type: 'json' };
import gru from './cpu/slots.json' with { type: 'json' };
import e5 from './learning/e5.json' with { type: 'json' };

export function createInterpretProvider(config = process.env) {
  const provider = config.INTERPRET_PROVIDER || (config.TYPESAFE_API_KEY ? 'jev' : 'ranker');
  if (provider === 'ranker') {
    const { config: policy } = spec.models.find(row => row.name === 'cpu');
    return createCPU(weights, gru, policy, makeContextEncoder(config.MODEL_CACHE_DIR), e5);
  }
  if (provider === 'local') {
    return config.MODEL_CACHE_DIR ? createInterpreter(createLocalEncoder(config.MODEL_CACHE_DIR)) : interpreter;
  }
  if (provider === 'jev') return createJevInterpreter({ apiKey: config.TYPESAFE_API_KEY, model: config.TYPESAFE_MODEL || 'jev-latest' });
  throw new Error('Режим подбора не поддерживается. Укажите ranker, local или jev в INTERPRET_PROVIDER.');
}
