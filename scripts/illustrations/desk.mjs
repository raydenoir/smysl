import { ink, white, yellow, rose, blush, lilac, iris } from './drawing.mjs';

const axis = Math.sqrt(3) / 2;
const floor = (p, x, y) => p.plane(x, y, axis, -0.5, axis, 0.5);
const face = (p, x, y) => p.plane(x, y, axis, -0.5);

// The front half of a turned rim. Both edges share the same tangent.
function rim(p, y, r, depth, side, top) {
  const edge = p.plane(0, y + depth, r, 0, 0, r / 2);
  const lift = -2 * depth / r;
  edge.path(`M-1 ${lift}L-1 0C-1 0.552285 -0.552285 1 0 1C0.552285 1 1 0.552285 1 0L1 ${lift}Z`,side);
  p.oval(0, y, r, r/2, top);
}

function cup(p, detail) {
  // Saucer with a foot ring, a sloping well and a raised white edge.
  p.path('M-84 344Q-5 390 176 361C494 308 446 106 190 96L-86 145Z',ink,0);
  p.path('M-262 210C-262 421 262 421 262 210Z',lilac);
  p.oval(0,210,262,131,white);
  p.oval(0,210,238,119,yellow,2.4);
  if (detail) p.oval(0,220,163,81.5,yellow,2.1);
  p.oval(41,220,136,68,ink,0);

  // The spoon rests on the near quadrant and projects beyond the rim.
  const spoon = floor(p,0,210).plane(47,124);
  const silver = 'M-44 -9C-64 -9 -65 -37 -111 -37C-178 -37 -178 37 -111 37C-65 37 -64 9 -44 9C20 9 93 12 161 19C206 24 206 -24 161 -19C93 -12 20 -9 -44 -9Z';
  spoon.plane(3,10).path(silver,ink,2.4);
  spoon.path(silver,white,2.4);
  if (detail) spoon.line('M-136 5Q-122 26 -90 14',2.2);

  // Foot, bowl and rolled lip.
  rim(p,205,97,16,white,white);
  p.path('M-171 8C-166 137 -135 243 0 243C135 243 166 137 171 8Z',rose);
  p.oval(0,8,171,85.5,white);
  p.oval(0,8,155,77.5,ink,0);
  p.path('M-153.7 18C-140 -66 140 -66 153.7 18C140 106 -140 106 -153.7 18Z',yellow,0);
  p.oval(0,8,155,77.5,'none',2.4);
  // A milk rosette follows the horizontal surface of the drink.
  const milk = p.plane(0,22,1,0,0,0.5).spin(0,0,-28);
  milk.path('M0 79C-18 37 -91 13 -81 -42Q-66 -94 0 -49Q66 -94 81 -42C91 13 18 37 0 79Z',white,2);
  if (detail) {
    for (const sign of [-1,1]) {
      milk.plane(0,0,sign,0).path('M95 -41C112 7 28 54 28 80C53 54 153 16 95 -41Z',white,0);
    }
    p.line('M129 91Q122 154 84 190M114 104L110 124',2.2);
  }
  // The near handle sits in a vertical plane. Its exposed edges run
  // back along the second ground axis, including inside the opening.
  const handle = p.plane(0,0,-axis,0.5);
  const loop = 'M127 28C157 28 183 -3 229 -3C299 -3 289 128 221 154C180 170 119 141 87 154Q77 132 105 111C128 106 174 124 207 116C255 104 263 34 225 34C187 34 156 66 121 66Q109 46 127 28Z';
  handle.path('M135 21Q93 34 119 66L143 43ZM87 154Q62 133 105 111L116 133Z',ink,0);
  handle.plane(16,-16).path(loop,blush);
  handle.path('M127 28L143 12L177 20L146 44ZM105 111L121 95L155 108L133 132Z',blush,0);
  handle.line('M127 28L143 12M105 111L121 95',3);
  handle.path(loop,white);
}

function trophy(p, detail) {
  // Square pedestal and inset plaque. The upper platform is centred
  // under the axis of rotation of the stem.
  p.path('M0 589L135 563C436 526 539 367 219 380L-173 489Z',ink,0);
  const base = floor(p,0,389);
  p.path(`M${-200*axis} 389L0 489L0 589L${-200*axis} 489Z`,iris);
  const plate = face(p,0,489);
  plate.rect(0,0,200,100,0,lilac);
  base.rect(-100,-100,200,200,0,white);
  plate.rect(23,21,154,58,5,yellow);
  if (detail) {
    plate.line('M66 44L134 44M78 58L122 58',3.3);
    for (const x of [38,162]) plate.oval(x,50,4,4,ink,0);
  }

  p.oval(17,384,94,47,ink,0);
  rim(p,366,89,20,rose,yellow);
  p.path('M-68 366C-9 339 -21 291 -30 257L30 257C21 291 9 339 68 366C68 410 -68 410 -68 366Z',yellow);
  rim(p,246,39,19,ink,yellow);
  rim(p,230,51,19,rose,yellow);

  // Each handle has a broad front and a narrower return. Draw the far
  // handle before the bowl so only the exposed part of its loop shows.
  function handle(side) {
    const grip = p.plane(0,0,side*axis,-side/2);
    const loop = 'M120 41C172 37 184 -12 243 -12C311 -12 297 75 235 116C185 149 132 119 90 148Q78 141 94 118C126 89 179 119 216 90C259 56 270 19 238 19C209 19 174 67 114 66Q105 52 120 41Z';
    if (side < 0) grip.path('M130 32Q91 37 114 66L132 55ZM90 148Q64 138 94 118L108 133Z',ink,0);
    grip.plane(-side*17,-17).path(loop,blush);
    if (side < 0) {
      grip.path('M120 41L137 24L172 27L122 62ZM94 118L111 101L138 104L125 128Z',blush,0);
      grip.line('M120 41L137 24M94 118L111 101',3);
    }
    grip.path(loop,yellow);
  }
  handle(1);
  p.path('M-157 0C-157 170 -79 239 0 239C79 239 157 170 157 0Z',yellow);
  rim(p,0,163,20,yellow,yellow);
  p.oval(0,0,147,73.5,ink,0);
  p.path('M-143 16C-123 -59 123 -59 143 16C122 91 -122 91 -143 16Z',yellow,0);
  p.oval(0,0,147,73.5,'none',2.4);
  if (detail) {
    p.line('M-123 33C-91 -18 91 -18 123 33',2.1);
    p.line('M-78 102Q-68 139 -47 162M-63 110L-56 126',2.2);
  }
  handle(-1);
  const badge = face(p,44,162);
  badge.star(-6,-6,50,ink);
  // Join the five tips to the back of the raised enamel.
  for (let i=0; i<5; i++) {
    const theta = 2*Math.PI*i/5;
    const x = 50*Math.sin(theta), y = -50*Math.cos(theta);
    badge.path(`M0 0L${x} ${y}L${x-6} ${y-6}L-6 -6Z`,ink,2.8);
  }
  badge.star(0,0,50,rose);
  if (detail) badge.star(0,0,35,blush,2.2);
}

function diploma(p, detail) {
  // Along the roll, an end point (u,v) of the circular section is
  // (u, u+v). Its top and bottom tangencies occur at u = +/-54.
  const body = face(p,0,0);
  const end = 'C-24.18 -108 24.18 -59.65 54 0C83.82 59.65 83.82 108 54 108';
  const arc = x => body.plane(x,0);
  body.path('M0 58L89 147Q100 158 119 158L645 158C726 158 679 91 620 62Z',ink,0);
  body.path('M-54 -108L496 -108C525.82 -108 574.18 -59.65 604 0C633.82 59.65 633.82 108 604 108L54 108Z',white);
  body.path('M54 0L604 0C633.82 59.65 633.82 108 604 108L54 108Z',yellow);
  const cut = body.plane(0,0,1,1);
  cut.oval(0,0,76.37,76.37,white);
  cut.oval(0,0,64,64,ink,2.3);
  cut.oval(1,5,60,59,blush,2.3);
  cut.line('M-56 24C-71 -40 10 -86 43 -28C71 24 -5 72 -32 23C-53 -18 4 -50 24 -18C39 7 9 33 -10 15C-22 4 -12 -12 0 -11',2.3);
  if (detail) {
    body.line('M94 87L591 87M95 77L143 77M540 77L588 77',2.1);
    for (const x of [489,503]) arc(x).line('M-54 -108C-24.18 -108 24.18 -59.65 54 0',2.1);
  }

  // Bound ribbon wraps around the cylinder. The tails fall over the
  // near edge, with the stamped medallion sitting on top of them.
  arc(262).path('M-54 -108L32 -108C61.82 -108 110.18 -59.65 140 0C169.82 59.65 169.82 108 140 108L54 108C83.82 108 83.82 59.65 54 0C24.18 -59.65 -24.18 -108 -54 -108Z',rose);
  if (detail) for (const x of [274,336]) arc(x).line('M-54 -108'+end,2.1);
  const knot = body.plane(378,51);
  knot.path('M-75 121L-64 124L28 25L-26 8ZM57 176L68 179L80 142L114 154L125 157L32 9L-23 23Z',ink,0);
  knot.path('M-31 6L-124 90L-86 91L-75 121L17 22Z',rose);
  knot.path('M-23 23L57 176L69 139L114 154L21 6Z',rose);
  knot.oval(-9,-9,73,73,ink);
  knot.oval(0,0,73,73,yellow);
  if (detail) knot.oval(0,0,60,60,yellow,2.3);
  knot.star(0,0,46,white);
}

function bank(p, detail) {
  // Feet land on the four corners of a horizontal rectangle. The far
  // hind foot is hidden by the belly.
  p.path('M-217 211L31 31C299 -73 507 -9 442 103Q427 141 251 205L31 285Q-52 306 -98 282Z',ink,0);
  p.path('M-249 110L-242 196C-238 221 -168 221 -164 197L-151 110Z',rose);
  const tail = face(p,253,-45);
  tail.path('M83 -44C143 -42 67 54 -9 -5L-4 -21C63 33 111 -27 82 -28',rose);
  tail.path('M83 -44C27 -45 63 58 147 16Q155 11 148 2Q145 -2 139 2C70 36 51 -28 82 -28',rose);
  p.path('M-212 -53C-211 -93 -257 -178 -234 -186Q-191 -200 -117 -132L-146 -69Z',rose);
  p.path('M-285 59C-285 -105 -98 -225 93 -225C178 -225 279 -174 279 -53C279 27 255 57 235 85L229 138C226 161 154 161 150 138L148 135C96 186 42 204 -15 214L-23 268C-27 294 -106 294 -110 268L-118 217C-219 207 -285 156 -285 59Z',rose);
  if (detail) {
    p.line('M-118 217Q-103 220 -95 218M-15 214Q-28 217 -42 217M148 135Q157 126 165 114',2.2);
    p.line('M207 -133Q253 -75 234 -5',2.2);
  }

  // The slot and coin have a common long axis. The near lip cuts the
  // coin off along the curve of the back.
  const coin = face(p,82,-192);
  coin.path('M-115 36Q-8 -3 89 36L116 63Q0 26 -88 63Z',ink);
  coin.path('M-99 43C-149 -24 -101 -119 -18 -119C65 -119 113 -24 63 43L81 61L-81 61Z',white);
  coin.path('M-81 61C-131 -6 -83 -101 0 -101C83 -101 131 -6 81 61Z',yellow);
  if (detail) coin.line('M-67 58C-118 -6 -72 -88 0 -88C72 -88 118 -6 67 58',2.4);
  coin.path('M-30 -67L8 -67C59 -67 59 -4 9 -4L-13 -4L-13 6L17 6L17 19L-13 19L-13 32L-30 32L-30 19L-43 19L-43 6L-30 6L-30 -4L-43 -4L-43 -17L-30 -17ZM-13 -52L-13 -17L6 -17C33 -17 33 -52 6 -52Z',white,2.4);
  coin.path('M-88 63Q0 26 116 63L116 88L-88 88Z',rose,0);
  coin.line('M-88 63Q0 26 116 63',3);
  // Folded ear and cheek.
  const ear = p.plane(-21,0);
  ear.path('M-107 -61C-113 -122 -57 -189 -21 -174Q-3 -166 -9 -113Q-15 -64 -62 -38',rose);
  if (detail) ear.path('M-85 -75C-82 -117 -52 -149 -31 -151Q-21 -87 -85 -75Z',blush,2.3);
  p.oval(-235,-19,8,17,ink,0);
  p.oval(-132,59,11,21,ink,0);
  if (detail) p.oval(-90,98,27,13,blush,0);
  p.line('M-205 165Q-180 177 -167 150',4);

  // The snout projects toward the viewer, parallel to the long axis.
  const snout = p.plane(-279,95,axis,0.5);
  snout.plane(44,-44).oval(0,0,76,57,rose);
  snout.path('M-60.8 -34.2L-16.8 -78.2L104.8 -9.8L60.8 34.2Z',rose,0);
  snout.line('M-60.8 -34.2L-16.8 -78.2M60.8 34.2L104.8 -9.8',3);
  snout.oval(0,0,76,57,blush);
  for (const x of [-27,27]) snout.oval(x,0,11,20,ink,0);
}

function shield(p, detail) {
  const panel = face(p,0,0);
  p.path('M-47 543L32 468Q167 397 311 407C488 420 476 495 331 528Q101 574 0 570Z',ink,0);
  // The exposed edge is an extrusion normal to the front face.
  // Follow the rear profile up to its tangent to the extrusion at t = 0.70329.
  panel.path('M-302 35C-302 227 -274.30 338.87 -190.38 422.79L-138.38 474.79L-250 87Z',iris);
  panel.path('M-302 35Q-170 37 -52 -52L0 0Q-118 89 -250 87Z',lilac);
  panel.path('M-52 -52Q66 37 198 35L250 87Q118 89 0 0Z',lilac);
  const contour = 'M0 0Q118 89 250 87C250 360 194 471 0 570C-194 471 -250 360 -250 87Q-118 89 0 0Z';
  panel.path(contour,white);
  const inset = scale => panel.plane(0,(1-scale)*285,scale,0,0,scale);
  inset(0.87).path(contour,ink);
  inset(0.81).path(contour,lilac);
  inset(0.81).path('M0 0Q118 89 250 87C250 360 194 471 0 570Z',iris);
  if (detail) {
    inset(0.73).line(contour,2.3,'11 11');
    for (const [x,y] of [[0,20],[0,550],[-232,101],[232,101]]) panel.oval(x,y,8,8,yellow,2.4);
  }
  const check = 'M-143 273L-104 234L-34 304L108 162L147 201L-34 382Z';
  panel.path(check,ink);
  panel.plane(10,10).path(check,yellow);
}

export { cup, trophy, diploma, bank, shield };
