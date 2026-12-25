import { createInterpreter, createLocalEncoder, interpreter } from './semantic.mjs';
import { createJevInterpreter } from './jev.mjs';
import { createQwen } from './qwen.mjs';

export function cascade(local, qwen) {
  return { async interpret(text) {
    const proposal = await local.interpret(text);
    if (proposal.confidence === 'confident') return proposal;
    try { return await qwen.interpret(text); }
    catch { return proposal; }
  } };
}

export function createInterpretProvider(config = process.env) {
  const provider = config.INTERPRET_PROVIDER || (config.TYPESAFE_API_KEY ? 'jev' : 'local');
  if (provider === 'qwen') return createQwen({ port: config.QWEN_PORT });
  if (provider === 'local' || provider === 'cascade') {
    const local = config.MODEL_CACHE_DIR ? createInterpreter(createLocalEncoder(config.MODEL_CACHE_DIR)) : interpreter;
    return provider === 'local' ? local : cascade(local, createQwen({ port: config.QWEN_PORT }));
  }
  if (provider === 'jev') return createJevInterpreter({ apiKey: config.TYPESAFE_API_KEY, model: config.TYPESAFE_MODEL || 'jev-latest' });
  throw new Error('INTERPRET_PROVIDER должен быть local, cascade, qwen или jev.');
}
