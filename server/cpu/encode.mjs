import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encoders } from '../learning/encoder.mjs';

export const { model, revision, dimension } = encoders.e5;

// Keep token states as well as mean-pooled vectors. One ONNX pass covers
// both models. Strip batch padding before any token-level aggregation.
export function makeContextEncoder(directory = process.env.MODEL_CACHE_DIR) {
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
    const inputs = pipeline.tokenizer(texts.map(s => 'query: ' + s), {padding:true,truncation:true});
    const states = (await pipeline.model(inputs)).last_hidden_state;
    const lengths = inputs.attention_mask.tolist().map(mask => mask.filter(Boolean).length);
    const [,padded,width] = states.dims;
    if (width !== dimension) throw Error('E5 dimension mismatch');
    return lengths.map((n,i) => {
      const start = padded * width * i;
      const data = states.data.subarray(start, start + n * width);
      const mean = new Float64Array(width);
      for (let k=0;k<data.length;k++) mean[k%width] += data[k];
      const length = Math.hypot(...mean) || 1;
      // <s>, query, colon and the terminating symbol are not words of the title.
      const tokens = n>4 ? data.slice(3*width, -width) : data.slice(0,width);
      return {mean:Float32Array.from(mean, x=>x/length),tokens};
    });
  };
}
