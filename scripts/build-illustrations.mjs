import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { surface, round, ink, violet, lilac } from './illustrations/drawing.mjs';
import * as tech from './illustrations/tech.mjs';
const { laptop, chip, robot, cloud, card } = tech;
import * as travel from './illustrations/travel.mjs';
const { plane, suitcase, briefcase, compass, calendar } = travel;
import * as desk from './illustrations/desk.mjs';
const { cup, trophy, diploma, bank, shield } = desk;
import * as tools from './illustrations/tools.mjs';
const { key, chart } = tools;

// Use one frame for both roles and levels. Sample Bézier segments with a generous
// stroke margin so a curved outline is framed by its silhouette, not its handles.
function frame(paths) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  function include(x, y) {
    left = Math.min(left,x);
    top = Math.min(top,y);
    right = Math.max(right,x);
    bottom = Math.max(bottom,y);
  }
  const arity = { M: 2, L: 2, Q: 4, C: 6 };
  for (const { d: data } of paths) {
    let x = 0, y = 0;
    for (const [,type,coords] of data.matchAll(/([MLQC])([^MLQCZ]+)/g)) {
      const points = coords.trim().split(/ +/).map(Number);
      if (points.length !== arity[type] || !points.every(Number.isFinite)) {
        throw new Error(`Invalid drawing command: ${type}${coords}`);
      }
      if (type === 'C' || type === 'Q') {
        const [u,v,a,b,c,d] = points;
        for (let i=1;i<32;i++) {
          const t = i/32, s = 1-t;
          if (type === 'C') include(s**3*x + 3*s*s*t*u + 3*s*t*t*a + t**3*c, s**3*y + 3*s*s*t*v + 3*s*t*t*b + t**3*d);
          else include(s*s*x + 2*s*t*u + t*t*a, s*s*y + 2*s*t*v + t*t*b);
        }
      }
      x = points.at(-2);
      y = points.at(-1);
      include(x, y);
    }
  }
  const span = value => Math.ceil((value+14)/2)*2;
  return {x: 7-left, y: 7-top, w: span(right-left), h: span(bottom-top)};
}

function svg(paths, bounds, small, background) {
  const {x,y,w,h} = bounds;
  const scale = small ? 0.5 : 1;
  const paint = fill => background && fill !== 'none' ? (fill === ink ? violet : lilac) : fill;
  const body = paths.map(({d,fill,width,dash}) => {
    const stroke = width ? ` stroke="${paint(ink)}" stroke-width="${round(width*(small ? 1.24 : 1))}"` : '';
    const pattern = dash ? ` stroke-dasharray="${dash}"` : '';
    return `<path d="${d}" fill="${paint(fill)}"${stroke}${pattern}/>`;
  }).join('\n');
  return `<svg width="${w*scale}" height="${h*scale}" viewBox="0 0 ${w*scale} ${h*scale}" fill="none" xmlns="http://www.w3.org/2000/svg">
<g stroke-linecap="round" stroke-linejoin="round" transform="scale(${scale}) translate(${round(x)} ${round(y)})">
${body}
</g>
</svg>\n`;
}

const collection = {
  laptop, chip, cloud, robot, briefcase, diploma, trophy, card, bank,
  chart, plane, compass, suitcase, shield, key, cup, calendar,
};
const preview = process.argv.includes('--preview');
const family = preview && process.argv[process.argv.indexOf('--preview') + 1];
const groups = { tech, travel, desk, tools };
if (preview && !Object.hasOwn(groups, family)) throw Error('Expected --preview tech, travel, desk or tools');
const base = family ? '../.cache/study/' + family + '/' : '../design/library/';
const directory = new URL(base, import.meta.url);
const manifest = 'additions.json';
const catalog = JSON.parse(readFileSync(new URL('../design/library/additions.json', import.meta.url), 'utf8'));
const outputs = new Map();
// Keep metadata for earlier drawings and never rewrite their SVGs.
catalog.assets = catalog.assets.filter(({key}) => !Object.hasOwn(collection,key));
for (const [key,illustrate] of Object.entries(family ? groups[family] : collection)) {
  const paths = { L: [], S: [] };
  illustrate(surface(paths.L), true);
  illustrate(surface(paths.S), false);
  const bounds = frame([...paths.L, ...paths.S]);
  if (!Object.values(bounds).every(Number.isFinite)) throw new Error(`Invalid viewBox for ${key}`);
  for (const size of ['L','S']) {
    for (const role of ['main','background']) {
      const path = `assets/${size}/${role}/${key}.svg`;
      const source = svg(paths[size], bounds, size === 'S', role === 'background');
      const viewBox = source.match(/viewBox="([^"]+)"/)[1];
      outputs.set(path, source);
      catalog.assets.push({ key, size, role, path, svgGeometry: { viewBox } });
    }
  }
}
if (!family) outputs.set(manifest, JSON.stringify(catalog, null, 2) + '\n');
const check = process.argv.includes('--check');
for (const [path, source] of outputs) {
  const file = new URL(family ? path.slice('assets/'.length) : path, directory);
  if (check) {
    if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== source) {
      throw new Error(`Outdated illustration file: ${path}`);
    }
  } else {
    if (family) mkdirSync(new URL('./',file), { recursive: true });
    writeFileSync(file, source);
  }
}
if (family) console.log('Preview: ' + family);
else console.log(`${check ? 'Verified' : 'Built'} ${outputs.size - 1} SVG files and ${manifest}.`);
