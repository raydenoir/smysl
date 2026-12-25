import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { interpreter } from '../../server/semantic.mjs';

// Downstream integration only. A successful export says nothing about whether
// a set was relevant or an illustration was visually pleasing.
const split = process.argv[2] ?? 'blind';
assert.ok(['transfer', 'blind', 'holdout', 'dev'].includes(split));
const rows = JSON.parse(await readFile(new URL('../../tests/fixtures/ideas-' + split + '.json', import.meta.url), 'utf8'));
const vite = await createServer({
  configFile: false, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom',
});
try {
  const { newScene, arrangeChoices, validateScene } = await vite.ssrLoadModule('/src/model.ts');
  const { loadSceneAssets } = await vite.ssrLoadModule('/src/assets.ts');
  const { layerBounds } = await vite.ssrLoadModule('/src/layout.ts');
  const { exportSVG } = await vite.ssrLoadModule('/src/svg.ts');
  const formats = [[1200, 800], [1000, 1000], [1200, 630], [800, 1200], [900, 1600]];
  const base = newScene();
  const out = '.cache/evaluation/scenes/' + split;
  await mkdir(out, { recursive: true });
  let exported = 0, nonempty = 0, spaced = 0;
  for (const { id, text } of rows) {
    const { matches } = await interpreter.interpret(text);
    if (!matches.length) continue;
    nonempty++;
    const choices = matches.map(({ key, role }) => ({ key, role }))
      .sort((a, b) => Number(a.role === 'main') - Number(b.role === 'main'));
    for (const [width, height] of formats) for (const detail of ['S', 'L']) {
      const scene = { ...base, title: text, prompt: text, width, height, detail };
      scene.layers = arrangeChoices(choices, scene.layout, 0, scene);
      assert.ok(validateScene(scene), id);
      assert.deepEqual(scene.layers.map(l => [l.key, l.role]), choices.map(c => [c.key, c.role]), id);
      assert.equal(new Set(scene.layers.map(l => l.size)).size, 1, id);
      if (scene.layers.length > 1) {
        const boxes = scene.layers.map(layer => layerBounds(layer, scene));
        for (const [i, a] of boxes.entries()) for (const b of boxes.slice(0,i)) {
          const dx = Math.abs(a.x-b.x) - (a.width+b.width)/2;
          const dy = Math.abs(a.y-b.y) - (a.height+b.height)/2;
          assert.ok(Math.max(dx,dy) >= .02 * Math.min(width,height) - 1e-6,
            `${id} · ${width}×${height} ${detail} · layer gap ${Math.max(dx,dy)}`);
        }
        spaced++;
      }
      await loadSceneAssets(scene);
      const svg = exportSVG(scene);
      assert.doesNotMatch(svg, /<image\b|\b(?:NaN|Infinity)\b/, id);
      assert.equal([...svg.matchAll(/<g id="layer-/g)].length, choices.length, id);
      if (width === 1200 && height === 800 && detail === 'L') await writeFile(`${out}/${id}.svg`, svg);
      exported++;
    }
  }
  console.log(`${nonempty}/${rows.length} non-empty suggestions × ${formats.length} formats × S/L: ${exported} valid exports. ${spaced} multi-layer layouts with at least 2% clearance.`);
} finally {
  await vite.close();
}
