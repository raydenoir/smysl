import { ink, white, yellow, rose, blush, lilac, iris, repeat, angle, slab } from './drawing.mjs';

// Horizontal planes use world x, y. On upright panels the second coordinate
// measures down from the top of the panel so artwork can be laid out locally.
const a = Math.sqrt(3) / 2;
const floor = (p, x, y, z) => p.plane(a*(x+y), (y-x)/2-z, a,-.5,a,.5);
const front = (p, x, y, z) => p.plane(a*(x+y), (y-x)/2-z, a,-.5,0,1);
const side = (p, x, y, z) => p.plane(a*(x+y), (y-x)/2-z, a,.5,0,1);

// The visible strip starts and ends at tangencies to the two quadratic
// corners of the bezel. The lid's normal changes when it tilts back.
function bezel(face, w, h, r, depth, color, edge, drop = depth) {
  const f = depth / (depth + drop), g = 1 - f;
  const u = r*f*f, v = r*g*g;
  face.plane(-depth,-drop).path(
    `M${u+depth} ${h-v+drop}L${u} ${h-v}Q0 ${h-r*g} 0 ${h-r}L0 ${r}Q0 0 ${r} 0L${w-r} 0Q${w-r*f} 0 ${w-u} ${v}L${w-u+depth} ${v+drop}Z`, edge);
  face.rect(0,0,w,h,r,color);
}

function cast(deck, w, h, r, reach) {
  const dx = .58*reach, dy = .42*reach, u = .58**2*r, v = .42**2*r;
  deck.rect(dx,dy,w,h,r,ink,0);
  deck.path(`M${u} ${h-v}L${u+dx} ${h-v+dy}L${w-u+dx} ${v+dy}L${w-u} ${v}Z`,ink,0);
}

function laptop(p, detail) {
  cast(floor(p,0,0,0),700,460,35,154);
  const deck = floor(p,0,0,28);
  slab(deck,700,460,35,28,white,lilac);
  const edge = front(p,0,460,28);
  edge.path('M277 0L423 0Q418 13 404 13L296 13Q282 13 277 0Z',ink,2.6);
  const ports = side(p,0,0,28);
  for (const x of [70,138]) {
    ports.rect(x,7,50,13,6,ink,0);
    if (detail) ports.rect(x+9,10,32,3,1,lilac,0);
  }
  ports.oval(214,14,7,7,ink,0);
  if (detail) repeat(5, i => ports.rect(313+10*i,7,5,14,2,ink,0));

  // Three variable-width bottom rows and a separate row of function keys.
  deck.rect(50,53,600,246,16,ink);
  const row = (y, height, keys, fn = false) => {
    const unit = 588 / keys.reduce((sum,key) => sum + key, 0);
    let x = 58;
    keys.forEach((units, i) => {
      const w = units*unit-5;
      const color = fn && !i ? rose : units > 2 || fn ? white : lilac;
      deck.rect(x-2.5,y+2.5,w,height,6,iris,0);
      deck.rect(x,y,w,height,6,color,1.9);
      x += unit*units;
    });
  };
  if (detail) {
    row(60,22,Array(14).fill(1),true);
    row(89,34,[...Array(12).fill(1),2]);
    row(130,34,[1.5,...Array(11).fill(1),1.5]);
    row(171,34,[1.8,...Array(10).fill(1),2.2]);
    row(212,34,[2.3,...Array(9).fill(1),2.7]);
    row(253,34,[1,1,1,1.5,5,1.5,1,1,1]);
  } else {
    row(64,46,Array(10).fill(1),true);
    row(121,46,[1.5,...Array(7).fill(1),1.5]);
    row(178,46,[2,...Array(6).fill(1),2]);
    row(235,46,[1,1,1,4,1,1,1]);
  }
  deck.rect(226,315,248,116,15,lilac,2.7);
  if (detail) deck.line('M231 419L231 329Q231 321 241 321L468 321',2.1);
  deck.rect(33,3,634,31,12,ink);
  for (const x of [63,544]) deck.rect(x,4,93,26,6,iris);

  const tilt = angle(13), s = Math.sin(tilt), c = Math.cos(tilt);
  const screen = p.plane(8*a,4-28,a,-.5,a*s,c+s/2).plane(0,-441);
  const drop = 23*(c-s)/(c+s);
  bezel(screen,700,441,30,23*c-drop*s,white,iris,drop);
  screen.rect(11,10,678,415,22,ink,0);
  screen.oval(350,25,5,5,white,0);
  screen.rect(23,39,654,360,10,lilac,0);
  // A file window, with a folded tab and a small source editor in front.
  screen.path('M72 328L72 98Q72 82 88 82L207 82L235 107L489 107Q505 107 505 122L505 328Z',yellow);
  screen.rect(91,124,458,219,15,ink);
  screen.rect(82,114,458,219,15,white);
  if (detail) screen.line('M115 154L199 154M115 184L171 184M115 214L194 214M115 244L159 244',6.5);
  screen.rect(247,96,378,278,18,ink);
  screen.rect(236,85,378,278,18,white);
  screen.path('M236 138L236 103Q236 85 254 85L596 85Q614 85 614 103L614 138Z',rose);
  [white,yellow,ink].forEach((fill,i) => screen.oval(266+28*i,112,8,8,fill,2.4));
  if (detail) screen.line('M542 112L579 112',4);
  const code = screen.plane(425,247);
  code.line('M-62 -52L-128 0L-62 52M62 -52L128 0L62 52',15);
  code.path('M17 -78L42 -78L-17 78L-42 78Z',iris);
}

function chip(p, detail) {
  const count = detail ? 7 : 5, gap = 264/count;
  cast(floor(p,-160,-160,8),320,320,18,139);
  const w = detail ? 21 : 30;
  const start = i => (i-(count-1)/2)*gap-w/2;
  repeat(count, i => {
    cast(floor(p,-228,start(i),0),33,w,1,10);
    cast(floor(p,start(i),195,0),w,33,1,10);
  });
  // A pair of mirrored combs shares the same bend, foot and contact heights.
  // Paint pins from far to near and hide the roots of the rear pair.
  function leads(sheet, sign) {
    repeat(count, i => {
      const along = start(i);
      const pin = floor(sheet,sign*160,along,0).plane(0,0,sign,0);
      const top = pin.plane(sign*39,-39);
      if (detail && sign < 0) side(sheet,-228,along,5).rect(0,0,w,5,0,ink,1.8);
      pin.plane(sign*5,-5).rect(35,0,33,w,0,yellow,2.4);
      const wall = side(sheet,sign*195,along,39);
      wall.rect(0,0,w,34,0,white,2.4);
      top.rect(-2,0,37,w,1,yellow,2.4);
      if (detail && sign < 0) {
        const profile = front(sheet,-160,along+w,0);
        profile.path('M-68 -5L-35 -5L-35 -39L0 -39L0 -34L-30 -34L-30 0L-68 0Z',ink,1.8);
      }
    });
  }
  const mirrored = p.plane(0,0,-1,0);
  for (const sheet of [p,mirrored]) leads(sheet,1);
  slab(floor(p,-160,-160,61),320,320,18,53,iris,ink);
  for (const sheet of [p,mirrored]) leads(sheet,-1);

  const face = floor(p,-160,-160,61);
  face.oval(23,297,9,9,white,2.6);
  if (detail) {
    repeat(count, i => {
      const contact = 160 + (i-(count-1)/2)*gap;
      face.line(`M0 ${contact}L32 ${contact}M288 ${contact}L320 ${contact}M${contact} 0L${contact} 32M${contact} 288L${contact} 320`,2.1);
    });
  }
  slab(floor(p,-129,-129,75),258,258,17,14,white,lilac);
  const lid = floor(p,-111,-111,85);
  slab(lid,222,222,13,10,yellow,ink);
  lid.rect(37,37,148,148,10,lilac);
  lid.rect(48,48,126,126,6,white,2.3);
  lid.rect(48,48,79,79,6,iris,2.3);
  lid.line('M127 94L174 94M94 127L94 174M127 127L174 127M127 127L127 174',2.4);
  if (detail) {
    for (const [x,y] of [[20,20],[20,202],[202,20],[202,202]]) lid.oval(x,y,6,6,ink,0);
    lid.line('M57 81L57 57L81 57',2.3);
  }
}

function card(p, detail) {
  cast(floor(p,0,0,0),428,270,24,106);
  const card = floor(p,0,0,12);
  slab(card,428,270,24,12,rose,white);

  // The guilloché runs right up to the two tangent edges of the card.
  card.path('M242 0L404 0Q428 0 428 24L428 149C341 149 328 46 242 0Z',blush);
  card.path('M303 0L404 0Q428 0 428 24L428 121C367 92 370 39 303 0Z',lilac);
  if (detail) card.line('M274 0C348 39 356 103 428 133',2.1);
  card.oval(377,53,28,28,yellow);
  card.oval(337,53,28,28,white);
  card.path('M357 33Q341 53 357 73Q373 53 357 33Z',iris,2.4);

  const chip = card.plane(34,59);
  chip.rect(0,0,96,79,14,yellow);
  chip.path('M25 25L35 16L61 16L71 25L71 54L61 63L35 63L25 54Z',yellow,2.5);
  chip.line('M0 25L25 25M0 54L25 54M71 25L96 25M71 54L96 54',2.4);
  if (detail) chip.line('M35 16L35 0M61 63L61 79M35 63L17 79M61 16L79 0',2.3);
  repeat(detail ? 4 : 3, i => {
    const wave = card.plane(156+i*13,98);
    const h = 12+7*i;
    wave.line(`M0 ${-h}Q${h*.68} 0 0 ${h}`,4.6);
  });
  repeat(4, i => {
    const group = card.plane(34+96*i,170);
    if (!detail) group.line('M0 5L61 5',10);
    else repeat(4, n => group.rect(n*20,0,10,16,5,ink,0));
  });
  card.line('M34 224L121 224M139 224L197 224',7);
  if (detail) {
    card.line('M331 224L353 224M368 224L390 224',6);
    card.line('M358 232L364 215',3);
  }
}

function cloud(p, detail) {
  cast(floor(p,0,0,0),496,180,21,163);
  for (const z of [64,139]) {
    const rack = floor(p,0,0,z);
    slab(rack,496,180,21,64,white,lilac);
    if (z === 64) slab(floor(p,11,11,75),474,158,14,11,ink,ink);
    const panel = front(p,0,180,z);
    panel.rect(25,15,279,34,16,ink,0);
    panel.rect(38,28,detail ? 179 : 250,7,3,white,0);
    if (detail) {
      panel.oval(277,32,8,8,z === 64 ? rose : yellow,0);
      repeat(3, i => panel.rect(329+12*i,18,6,28,3,ink,0));
      const vents = side(p,0,0,z);
      repeat(6, i => vents.rect(42+16*i,15,7,34,3,ink,0));
    }
    panel.oval(404,32,15,15,yellow);
    panel.oval(454,32,15,15,z === 64 ? white : rose);
  }
  floor(p,92,55,139).rect(0,0,366,81,10,ink,0);
  const face = front(p,0,126,409);
  // Two lobes run out behind the front panel. The seams terminate at the
  // tangent points instead of leaving two displaced outlines on the rim.
  face.path('M-42 170C-100 112 -67 13 14 12C18 -47 68 -77 120 -59C173 -126 270 -135 325 -80L395 -10L399 154L28 240Z',lilac);
  face.path('M337 39C355 -6 385 -7 404 12L474 82L444 184L335 111Z',lilac);
  face.path('M94 270C67 270 45 257 28 240C-30 182 3 83 84 82C88 23 138 -7 190 11C243 -56 340 -65 395 -10C416 11 426 35 428 62C445 63 462 70 474 82C492 100 501 123 501 159C501 225 462 270 401 270Z',white);
  if (detail) {
    face.line('M84 82Q101 82 114 87M190 11Q171 34 165 65M428 62Q406 60 388 71');
    face.line('M14 12L84 82M120 -59L190 11',2.2);
  }
  const arrow = 'M261 37L359 139L304 139L304 225L218 225L218 139L163 139Z';
  face.path('M261 37L251 27L153 129L163 139L208 139L208 215L218 225L268 180Z',ink);
  face.path(arrow,rose);
}

// A small desktop companion. Shoulder bearings and ear pads use
// circular caps on their actual mounting planes.
function robot(p, detail) {
  function drum(cap, radius, length, rim, color) {
    const b = radius, c = .552285*b, d = length*Math.SQRT2;
    cap.spin(0,0,-45).path(`M0 ${-b}L${d} ${-b}C${d+c} ${-b} ${d+b} ${-c} ${d+b} 0C${d+b} ${c} ${d+c} ${b} ${d} ${b}L0 ${b}Z`,rim);
    cap.oval(0,0,b,b,color);
  }

  function claw(base, rotation) {
    const shape = 'M-42 9C-42 -47 42 -47 42 9Q42 29 26 44L14 38L17 14Q17 -4 0 -4Q-17 -4 -17 14L-14 38L-26 44Q-42 29 -42 9Z';
    const panel = base.spin(0,0,rotation);
    base.plane(-7,-7).spin(0,0,rotation).path(shape,ink);
    // Bridge the thickness at both tips of the open gripper.
    const ct = Math.cos(angle(rotation)), st = Math.sin(angle(rotation));
    const dx = -7*(ct+st), dy = -7*(ct-st);
    for (const sign of [-1,1]) {
      const x = 26*sign, y = 14*sign;
      panel.path(`M${x} 44L${x+dx} ${44+dy}L${y+dx} ${38+dy}L${y} 38Z`,ink);
    }
    panel.path(shape,yellow);
    if (detail) panel.oval(0,-18,5,5,white,2.2);
  }

  // The arms taper towards rotating cuffs at their wrists.
  function farArm() {
    p.oval(153,-255,37,44,ink);
    p.path('M143 -233C195 -216 211 -207 206 -186L266 -180C272 -222 243 -251 178 -277C143 -291 122 -244 143 -233Z',white);
    p.oval(236,-184,30,27,iris);
    claw(p.plane(231,-156,a,-.5,0,1),20);
  }
  function nearArm() {
    drum(side(p,-151,0,204),49,44,ink,iris);
    p.path('M-117 -171C-96 -120 -172 -90 -218 -116Q-266 -141 -260 -207L-204 -200Q-206 -155 -176 -164Q-140 -206 -117 -171Z',white);
    if (detail) p.line('M-173 -163Q-187 -145 -167 -108M-182 -163Q-197 -140 -178 -108');
    p.oval(-232,-201,30,27,iris);
    claw(p.plane(-239,-229,a,-.5,0,1),163);
  }

  for (const x of [-65,65]) cast(floor(p,x-53,-56,0),106,156,47,181);
  for (const x of [65,-65]) {
    const foot = (z) => floor(p,x-53,-56,z);
    slab(foot(15),106,156,47,15,iris,iris);
    slab(foot(46),106,156,47,31,white,white);
    if (detail) foot(46).line('M16 116Q22 139 53 139Q84 139 90 116',2.4);
    const leg = p.plane(x*a,-x/2);
    leg.path('M-29 -128L29 -128L29 -46C29 -27 -29 -27 -29 -46Z',ink);
    leg.path('M-31 -66C-31 -44 31 -44 31 -66L31 -82C31 -60 -31 -60 -31 -82Z',lilac);
  }
  farArm();

  const chest = front(p,-110,63,263);
  bezel(chest,220,154,38,126,white,lilac);
  chest.rect(51,26,118,92,19,ink);
  chest.rect(46,21,118,92,19,lilac);
  chest.path('M105 95C90 83 63 65 76 48Q90 33 105 53Q120 33 134 48C147 65 120 83 105 95Z',rose);
  if (detail) chest.line('M87 129L87 140M105 129L105 140M123 129L123 140',5);
  p.path('M-52 -335L52 -335L52 -263C52 -227 -52 -227 -52 -263Z',ink);
  nearArm();

  const head = front(p,-163,75,509);
  bezel(head,326,204,67,150,white,lilac);
  head.rect(20,25,286,154,55,iris);
  head.rect(20,32,279,147,51,ink);
  for (const x of [91,228]) head.oval(x,94,17,28,yellow,0);
  head.path('M139 119Q159 140 179 119Q160 154 139 119Z',white,0);
  if (detail) {
    for (const x of [69,250]) head.oval(x,130,15,7,rose,0);
    head.oval(163,13,5,5,ink,0);
    head.plane(-132,-132).line('M0 137L0 67Q0 0 67 0L259 0Q292.5 0 309.25 16.75');
  }
  const ear = side(p,-190,0,407);
  drum(ear,53,27,iris,white);
  ear.oval(0,0,39,39,yellow);
  if (detail) ear.oval(0,0,22,22,blush,2.4);

  const socket = p.plane(-26*a,-13-509);
  socket.oval(0,0,31,17,ink);
  socket.oval(0,-7,31,17,white);
  socket.line('M0 -7L-18 -89',12);
  socket.oval(-18,-89,26,26,rose);
}

export { laptop, chip, robot, cloud, card };
