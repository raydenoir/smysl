import { createEditorProvider } from './editor-provider.mjs';
import { makeContextEncoder } from './cpu/encode.mjs';
import selection from './sets/selection.json' with { type: 'json' };

// Two explicit user intents share the same E5 instance. Keep answer caches
// separate because the very same title can be reviewed in either mode.
export function createStudioProvider(config=process.env,encoder){
  const mode=config.INTERPRET_PROVIDER || (config.TYPESAFE_API_KEY?'jev':'ranker');
  if(mode!=='ranker')return createEditorProvider(config);
  const encode=encoder??makeContextEncoder(config.MODEL_CACHE_DIR);
  const normal=createEditorProvider(config,encode,selection.config);
  const multiple=createEditorProvider(config,encode);
  const tag=answer=>({...answer,method:'sets-v6-multi'});
  return {
    ...normal,
    multiple:{
      async interpret(text){return tag(await multiple.interpret(text));},
      async variants(text){return (await multiple.variants(text)).map(tag);},
    },
  };
}
