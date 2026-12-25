import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODEL, MODEL_REVISION, createLocalEncoder } from '../semantic.mjs';

export const encoders = {
  mini: { model: MODEL, revision: MODEL_REVISION, dimension: 384 },
  e5: { model: 'Xenova/multilingual-e5-base', revision: '1ec9243030a27d1a115d5c340572074c125b58b2', dimension: 768 },
};

export function makeEncoder(id, directory = process.env.MODEL_CACHE_DIR) {
  if (id === 'mini') return createLocalEncoder(directory);
  const { model, revision } = encoders[id];
  const cache = directory ? resolve(directory) : fileURLToPath(new URL('../../.cache/models/', import.meta.url));
  const snapshot = join(cache, model, revision);
  let encoder;
  return async texts => {
    encoder ??= (async () => {
      const { pipeline } = await import('@huggingface/transformers');
      const local = ['config.json','tokenizer_config.json','tokenizer.json','onnx/model_quantized.onnx']
        .every(file => existsSync(join(snapshot,file)));
      return pipeline('feature-extraction', local ? snapshot.replaceAll('\\','/') : model, {
        device:'cpu', dtype:'q8', cache_dir:cache, local_files_only:local, ...(!local && { revision }),
      });
    })().catch(error => { encoder = undefined; throw error; });
    const pipeline = await encoder;
    const vectors = await pipeline(texts.map(s => 'query: ' + s), { pooling:'mean', normalize:true });
    return vectors.tolist();
  };
}
