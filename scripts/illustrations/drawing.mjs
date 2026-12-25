const ink = '#181817', white = 'white', yellow = '#F9ECB0', rose = '#F9A3AA', blush = '#FFE3E1';
const lilac = '#D7CDF5', iris = '#AA9BF0', violet = '#7864D7';
const round = value => Number(value.toFixed(2));
const repeat = (count, draw) => { for (let i = 0; i < count; i++) draw(i); };
const angle = degrees => degrees * Math.PI / 180;

function surface(paths, project = (x, y) => [x, y]) {
  function plane(x, y, a = 1, b = 0, c = 0, d = 1) {
    return surface(paths, (u, v) => project(x + a * u + c * v, y + b * u + d * v));
  }
  function spin(x, y, degrees) {
    const cos = Math.cos(angle(degrees)), sin = Math.sin(angle(degrees));
    return plane(x, y, cos, sin, -sin, cos);
  }
  function path(data, fill = 'none', width = 3, dash = '') {
    // All drawings use absolute M/L/Q/C/Z commands. Each numeric pair is a point.
    const d = data.replace(/(-?[\d.]+(?:e[+-]?\d+)?) (-?[\d.]+(?:e[+-]?\d+)?)/g, (_, x, y) =>
      project(+x, +y).map(round).join(' '));
    paths.push({ d, fill, width, dash });
  }
  const line = (d, width = 2.4, dash) => path(d, 'none', width, dash);
  function polygon(points, color, width) {
    path('M' + points.map(p => p.join(' ')).join('L') + 'Z', color, width);
  }
  function rect(x, y, width, height, r, color, weight) {
    const end = x + width, bottom = y + height;
    if (!r) return polygon([[x,y],[end,y],[end,bottom],[x,bottom]], color, weight);
    path(`M${x+r} ${y}L${end-r} ${y}Q${end} ${y} ${end} ${y+r}L${end} ${bottom-r}Q${end} ${bottom} ${end-r} ${bottom}L${x+r} ${bottom}Q${x} ${bottom} ${x} ${bottom-r}L${x} ${y+r}Q${x} ${y} ${x+r} ${y}Z`, color, weight);
  }
  function oval(x, y, rx, ry, color, weight) {
    const ox = rx * 0.552285, oy = ry * 0.552285;
    path(`M${x+rx} ${y}C${x+rx} ${y+oy} ${x+ox} ${y+ry} ${x} ${y+ry}C${x-ox} ${y+ry} ${x-rx} ${y+oy} ${x-rx} ${y}C${x-rx} ${y-oy} ${x-ox} ${y-ry} ${x} ${y-ry}C${x+ox} ${y-ry} ${x+rx} ${y-oy} ${x+rx} ${y}Z`, color, weight);
  }
  function star(x, y, r, color, width = 2.8) {
    const points = Array.from({ length: 10 }, (_, i) => {
      const t = angle(i * 36), length = r * (i % 2 ? 0.49 : 1);
      return [x + length * Math.sin(t), y - length * Math.cos(t)];
    });
    polygon(points, color, width);
  }
  return { path, line, plane, spin, rect, oval, star };
}

// In the isometric plane (-drop, drop) points straight down on the page.
function slab(p, w, h, r, drop, top, side) {
  const t = r / 4;
  const edge = p.plane(-drop,drop);
  edge.path(`M${t+drop} ${t-drop}L${t} ${t}Q0 ${2*t} 0 ${r}L0 ${h-r}Q0 ${h} ${r} ${h}L${w-r} ${h}Q${w-2*t} ${h} ${w-t} ${h-t}L${w-t+drop} ${h-t-drop}Z`, side);
  p.rect(0, 0, w, h, r, top);
}

export { ink, white, yellow, rose, blush, lilac, iris, violet, round, repeat, angle, surface, slab };
