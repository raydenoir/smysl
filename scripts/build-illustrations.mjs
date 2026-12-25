// Run with node scripts/build-illustrations.mjs or add --check for a read-only comparison.
// Coordinates refer to the full-size artwork. The pen projects a plane before stroking
// so the width of the outline stays consistent on vertical and horizontal surfaces.
import { readFileSync, writeFileSync } from 'node:fs';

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

// Laptop with a slightly reclined display, code window and recessed keyboard.
function laptop(p, detail) {
  const deck = p.plane(0, 0, 0.866, -0.5, 0.866, 0.5);
  p.plane(125, 26, 0.866, -0.5, 0.866, 0.5).rect(0,0,700,460,35,ink,0);
  p.path('M398 247.25L523 247.25L597 191L457 183Z', ink, 0);
  slab(deck,700,460,35,26,white,lilac);
  deck.rect(46,45,608,260,18,ink);
  const rows = detail ? 5 : 4;
  const columns = detail ? 13 : 10;
  const dy = 242 / rows, dx = 590 / columns;
  repeat(rows, row => {
    const space = row === rows-1;
    repeat(columns, col => {
      if (space && col > 2 && col < columns-2) return;
      deck.rect(57+col*dx,56+row*dy,dx*(space && col === 2 ? columns-4 : 1)-4,dy-5,6,
        row === 0 && col === columns-1 ? rose : lilac, 1.6);
    });
  });
  deck.rect(230,320,240,116,14,lilac,2.4);
  if (detail) {
    const ports = p.plane(0,0,0.866,0.5,0,1);
    ports.rect(98,8,51,10,5,ink,0);
    ports.rect(160,8,51,10,5,ink,0);
    ports.oval(228,13,5,5,ink,0);
  }
  deck.rect(25,-12,650,32,14,ink);
  const back = p.plane(-21,-10,0.866,-0.5,0.17,0.96);
  back.rect(0,-450,700,450,30,iris);
  back.path('M6.7 -8.5L26.9 12.4L94 -37L61 -136L20 -105Z',iris,0);
  back.line('M7.2 -7.8L27.4 13.1',3);
  const screen = p.plane(0,0,0.866,-0.5,0.17,0.96);
  screen.rect(0,-450,700,450,30,white);
  screen.rect(9,-440,682,427,25,ink,0);
  screen.oval(350,-425,4,4,white,0);
  screen.rect(22,-411,656,372,12,lilac,0);
  screen.rect(114,-376,475,304,18,iris);
  screen.rect(104,-385,475,304,18,white);
  screen.path('M104 -333L104 -367Q104 -385 122 -385L561 -385Q579 -385 579 -367L579 -333Z',yellow);
  if (detail) {
    [rose,white,ink].forEach((fill,i) => screen.oval(137+29*i,-359,8,8,fill,2.2));
    screen.line('M151 -283L256 -283M151 -243L214 -243M177 -202L247 -202M151 -162L226 -162',11);
  }
  const code = screen.plane(detail ? 410 : 340, -205);
  code.line('M-48 -48L-103 0L-48 48M48 -48L103 0L48 48',16);
  code.path('M12 -74L39 -74L-12 74L-39 74Z',rose);
}

// Ceramic processor and bent gull-wing leads on all four sides.
function chip(p, detail) {
  const count = detail ? 8 : 5, gap = 264/count;
  const board = p.plane(0,0,0.866,-0.5,0.866,0.5);
  const shadow = p.plane(65,64,0.866,-0.5,0.866,0.5);
  shadow.rect(-17,-17,354,354,20,ink,0);
  function leads(sign, rear) {
    // First axis runs along an edge. Second axis points out from the package.
    const origin = rear ? 0 : 320;
    repeat(count, i => {
      const along = 28 + i * gap;
      const x = (along+origin)*0.866, y = sign*(along-origin)*0.5;
      const direction = rear ? -1 : 1;
      const a = p.plane(x,y,0.866,0.5*sign,direction*0.866,-direction*0.5*sign);
      const width = detail ? 18 : 30;
      const foot = a.plane(sign*61,-sign*direction*61);
      foot.rect(0,32,width,46,3,yellow,2.4);
      const leg = p.plane(x+direction*32*0.866,y-direction*16*sign,0.866,0.5*sign);
      leg.rect(0,25,width,36,0,white,2.5);
      a.plane(sign*25,-sign*direction*25).rect(0,-6,width,38,0,yellow,2.5);
    });
  }
  leads(-1,true);
  leads(1,false);
  slab(board,320,320,22,56,iris,ink);
  leads(1,true);
  leads(-1,false);
  slab(board.plane(43,13),264,264,16,15,white,lilac);
  board.rect(60,30,230,230,14,yellow);
  board.rect(111,81,128,128,7,iris);
  board.rect(124,94,102,102,5,lilac,2.2);
  if (detail) {
    for (const [x,y] of [[85,55],[85,235],[265,55],[265,235]]) board.oval(x,y,8,8,ink,0);
    board.line('M124 138L158 138L158 94M184 94L184 123L226 123M124 160L153 160L153 196M226 160L192 160L192 196');
  }
}

// A cloud-shaped drive with a status panel and a raised transfer arrow.
function cloud(p, detail) {
  p.path('M18 448L-25 424L466 296C764 273 758 353 563 385L199 447Q188 451 174 451L23 451Z',ink,0);
  const shape = 'M112 361C-25 361 -43 166 82 140C79 62 173 21 233 76C330 -86 541 27 505 178C620 164 650 361 521 361Z';
  p.plane(-43,-14,0.94,-0.18).path(shape,lilac);
  const face = p.plane(0,0,0.94,-0.18);
  face.path(shape,white);
  if (detail) {
    face.line('M233 76Q216 106 209 139M82 140Q105 135 126 145M505 178Q475 181 459 196');
    face.path('M310 103L402 195L349 195L349 285L271 285L271 195L218 195Z',ink);
  }
  face.path('M300 97L392 189L339 189L339 279L261 279L261 189L208 189Z',rose);
  const base = p.plane(18,368,0.94,-0.18);
  base.path('M0 0L-49 -26L-49 57L0 83Z',iris);
  base.path('M0 0L-49 -26L480 -26L529 0Z',lilac);
  base.rect(0,0,529,83,4,lilac);
  base.rect(27,25,detail ? 261 : 326,31,15,ink);
  if (detail) base.line('M311 24L311 57M324 24L324 57M337 24L337 57',4);
  base.oval(429,41,17,17,yellow);
  base.oval(483,41,17,17,rose);
}

function robot(p, detail) {
  p.oval(323,622,264,66,ink,0);
  // Feet and articulated arms.
  for (const [x,y] of [[137,568],[290,580]]) {
    const foot = p.plane(x,y);
    foot.rect(-26,-70,52,101,14,ink);
    foot.path('M-79 51L-79 40C-79 -12 54 -26 59 26L59 49C59 85 -79 87 -79 51Z',iris);
    foot.path('M-79 38C-79 -15 59 -25 59 30C59 73 -79 77 -79 38Z',white);
    if (detail) foot.line('M-42 16Q-15 2 24 11');
  }
  p.oval(103,410,59,61,ink);
  p.path('M111 375C34 345 -6 447 18 510L84 503Q71 449 132 443Z',white);
  p.oval(53,514,36,34,iris);
  p.path('M91 521C54 481 -18 520 9 574Q19 594 33 584L33 565Q41 541 59 563L64 579Q86 587 91 557Z',yellow);
  p.rect(171,283,138,88,22,ink);
  const chest = p.plane(0,0,1,0.08);
  chest.rect(119,318,262,220,72,lilac);
  chest.rect(91,325,255,220,72,white);
  chest.rect(143,371,146,101,26,lilac);
  chest.path('M216 449C206 441 167 417 183 397Q202 381 216 401Q231 381 249 397C265 417 226 442 216 449Z',rose);
  if (detail) chest.line('M196 508L196 489M216 508L216 489M236 508L236 489',5);
  p.oval(362,439,38,49,ink);
  p.path('M354 471C377 507 521 483 507 357L443 350Q428 411 375 401C345 398 332 451 354 471Z',white);
  p.oval(477,351,36,31,iris);
  p.spin(480,328,197).path('M-46 5C-46 -36 38 -39 46 12Q49 56 26 56L14 23Q0 6 -14 23L-24 56Q-50 56 -46 5Z',yellow);
  if (detail) p.line('M412 399Q451 415 449 465M425 393Q463 398 464 455');
  // A tilted antenna and visor.
  p.line('M240 129L256 33',14);
  p.oval(256,30,30,30,rose);
  p.oval(51,208,43,61,iris);
  p.rect(53,94,384,252,95,lilac);
  const face = p.plane(22,80,1,0.064);
  face.rect(0,0,366,251,93,white);
  face.rect(22,35,313,173,68,lilac);
  face.rect(21,40,306,169,66,ink);
  face.oval(100,115,21,34,yellow,0);
  face.oval(237,115,21,34,yellow,0);
  if (detail) {
    face.oval(76,158,19,8,rose,0);
    face.oval(259,158,19,8,rose,0);
    face.line('M361 77L361 155',6);
  }
  face.path('M149 143Q168 169 188 143Q171 180 149 143Z',white,0);
  p.oval(411,225,47,63,iris);
  p.oval(422,225,36,59,yellow);
  if (detail) p.oval(423,225,21,36,blush,2.2);
}

// Structured satchel, gussets, double stitching and an enamel clasp.
function briefcase(p, detail) {
  const b = p.plane(8,10,0.94,-0.23);
  b.path('M-80 437L493 437C631 438 890 557 707 558L133 558Q88 558 29 534Z',ink,0);
  b.path('M-101 -43Q-101 -82 -66 -82L512 -82Q533 -82 545 -72L638 6L68 95L37 534Q16 534 3 525L-91 455Q-101 446 -101 426Z',lilac);
  b.path('M-89 -37Q-93 -65 -64 -62L3 -8L10 509L-85 441Z',iris);
  b.path('M-65 -55L-21 -12L-13 492L-57 439Z',ink);
  b.path('M-102 -40Q-102 -83 -63 -83L513 -83Q532 -83 546 -71L636 4L6 55Q-14 -20 -102 -40Z',rose);
  b.rect(0,0,649,534,35,blush);
  if (detail) b.path('M19 93L19 494Q19 515 42 515L610 515Q630 515 630 494L630 92','none',2.4,'11 11');
  b.path('M0 69L649 69L649 225Q649 249 620 256L339 334Q322 339 302 334L28 257Q0 248 0 228Z',ink);
  b.path('M-100 -59Q-89 -65 -65 -50L-14 -10Q0 1 0 32L0 212Q0 233 28 242L302 319Q321 324 339 319L620 241Q649 235 649 215L649 37Q649 0 612 0L23 0Q-5 0 -18 -12L-82 -64Z',rose);
  if (detail) b.line('M17 29L17 206Q17 222 35 227L305 302Q322 308 337 302L614 225Q632 221 632 207L632 31',2.3,'11 10');
  b.rect(273,223,105,143,17,ink);
  b.rect(255,215,124,145,19,yellow);
  b.rect(270,237,94,58,14,white);
  b.oval(317,326,10,10,ink,0);
  b.line('M317 326L317 341',7);
  const handle = 'M166 -37L166 -96Q166 -162 228 -162L326 -162Q390 -162 390 -96L390 -37L352 -37L352 -96Q352 -124 326 -124L228 -124Q204 -124 204 -96L204 -37Z';
  b.plane(-11,-9).path(handle,ink);
  b.path(handle,white);
  for (const x of [185,371]) {
    b.rect(x-28,-59,56,36,8,yellow);
    if (detail) b.oval(x,-41,6,6,ink,0);
  }
}

// A rolled diploma. Each long edge meets the cut through the curled sheet.
function diploma(p, detail) {
  const body = p.spin(0,0,-28);
  body.path('M-24 99Q-6 144 62 151L635 151C709 148 689 55 637 33L589 0Z',ink,0);
  body.path('M-3 -111L556 -111C633 -109 626 111 555 111L0 111Z',white);
  body.path('M0 111L554 111Q608 111 615 22L20 22Z',yellow);
  body.oval(0,0,62,111,white);
  body.oval(0,0,48,93,blush,2.4);
  body.path('M60 22C36 112 -34 93 -33 -14C-32 -89 29 -94 29 -4C29 51 -13 45 -13 -3Q-14 -36 2 -33','none',2.4);
  if (detail) {
    body.line('M93 89L506 89M95 77L202 77M377 77L509 77');
    body.line('M488 -96Q543 -68 536 7M503 -96Q556 -70 552 7');
  }
  body.path('M200 -111C291 -111 281 111 203 111L304 111C391 111 390 -111 310 -111Z',rose);
  if (detail) body.line('M216 -111C304 -111 299 111 219 111M294 -111C376 -111 374 111 289 111',2.2);
  const knot = body.spin(314,16,24);
  knot.path('M-18 25L-91 200L-35 177L-14 228L31 31Z',rose);
  knot.path('M11 18L121 176L68 159L57 210L-32 19Z',rose);
  knot.oval(0,0,77,77,yellow);
  knot.oval(0,0,62,62,yellow,2.2);
  knot.star(0,0,46,white);
}

// Cup with two open handles, a stepped pedestal and a raised star.
function trophy(p, detail) {
  p.path('M116 617L201 523C489 443 729 501 641 549Q567 593 294 616Q192 625 116 617Z',ink,0);
  const base = p.plane(116,477,0.93,-0.2);
  base.path('M0 0L-73 -57L217 -57L290 0Z',white);
  base.path('M-73 -57L0 0L0 141L-73 84Z',iris);
  base.rect(0,0,290,141,1,lilac);
  base.rect(44,27,202,84,7,yellow);
  if (detail) {
    base.line('M99 62L191 62M117 79L173 79',4.5);
    for (const x of [62,228]) base.oval(x,69,4.5,4.5,ink,0);
  }
  p.path('M133 399Q133 374 227 374Q321 374 321 399L321 411C321 453 133 453 133 411Z',rose);
  p.oval(227,399,94,34,yellow);
  p.path('M192 236C180 333 227 343 159 392C157 422 296 422 295 392C231 355 272 307 262 236Z',yellow);
  p.oval(227,278,56,22,rose);
  for (const side of [-1,1]) {
    const handle = p.plane(227,0,side,0,0,1);
    handle.path('M126 15L222 15C277 15 275 120 207 174Q179 194 55 229L66 191C226 160 238 48 216 48L128 48Z',yellow);
    if (detail) handle.line('M220 26C260 27 253 118 186 172');
  }
  p.path('M58 -28C67 345 391 345 396 -28Z',yellow);
  p.path('M58 -28C58 -98 396 -98 396 -28L396 -6C396 60 58 60 58 -6Z',yellow);
  p.oval(227,-28,169,50,yellow);
  p.oval(227,-28,151,36,ink);
  p.path('M87 -15C139 -53 314 -53 367 -15C319 15 141 17 87 -15Z',rose,0);
  p.star(227,128,76,rose);
  if (detail) {
    p.star(227,128,55,blush,2.1);
    p.line('M91 39Q106 128 145 164M119 42Q126 76 132 89');
  }
}

// Payment card with a contactless mark, chip and masked groups of digits.
function card(p, detail) {
  const deck = p.plane(0,0,0.866,-0.5,0.866,0.5);
  p.plane(81,11,0.866,-0.5,0.866,0.5).rect(0,0,428,270,24,ink,0);
  p.path('M228 140L320 140L346 96L260 95Z',ink,0);
  slab(deck,428,270,24,11,rose,white);
  deck.rect(32,64,91,78,13,yellow,2.6);
  deck.rect(56,83,43,41,9,yellow,2.3);
  deck.line('M32 89L56 89M32 115L56 115M99 89L123 89M99 115L123 115M77 64L77 83M77 124L77 142',2.2);
  repeat(detail ? 4 : 3, i => {
    const wave = deck.plane(151+i*13,103);
    const h = 12+7*i;
    wave.line(`M0 ${-h}Q${h*0.68} 0 0 ${h}`,4.6);
  });
  repeat(4, i => {
    if (!detail) deck.plane(31+99*i,175).line('M0 0L60 0',9);
    else repeat(4, n => deck.oval(37+99*i+n*20,175,5,7,ink,0));
  });
  if (detail) deck.line('M35 222L126 222M142 222L195 222',7);
  deck.oval(306,60,31,31,white);
  deck.oval(352,60,31,31,yellow);
  deck.path('M329 39Q345 60 329 81Q313 60 329 39Z',iris,2.6);
}

// Three-quarter view of a piggy bank. Only the exposed part of the coin is drawn.
function bank(p, detail) {
  p.path('M148 478C177 398 586 386 717 442C847 500 710 563 470 572L255 572Z',ink,0);
  // Leave the contour at both edges of the curled tail.
  p.path('M548 317C645 369 704 241 648 241C603 241 648 355 718 271Q722 257 705 262C645 326 629 256 648 256C683 260 628 344 548 301Z',rose);
  const leg = 'M-42 -52L-36 37Q-32 58 33 46Q44 42 46 12L55 -53Z';
  p.plane(175,480).path(leg,rose);
  p.plane(451,471).path(leg,rose);
  p.path('M116 243C130 163 70 94 99 90Q154 87 221 163L203 227Z',rose);
  p.path('M94 302C99 199 192 115 351 112C539 102 631 199 633 321Q635 420 573 462L562 531Q559 557 477 548L467 515Q404 542 309 534L303 559Q291 581 212 567L198 511C113 488 65 401 94 302Z',rose);
  p.path('M331 153Q400 115 495 146L455 186Q416 165 331 153Z',ink);
  const coin = p.plane(418,55,0.87,0.24,-0.06,1);
  coin.path('M-65 114C-145 60 -126 -101 -11 -109C103 -124 152 47 62 100Z',white);
  coin.path('M-75 114C-157 11 -83 -146 37 -84C101 -48 113 55 54 100Z',yellow);
  if (detail) coin.path('M-59 110C-107 53 -101 -96 19 -74C88 -58 101 62 32 102',yellow,2.4);
  coin.path('M-35 -43L4 -43C55 -43 56 24 6 24L-16 24L-16 38L14 38L14 51L-16 51L-16 69L-35 69L-35 51L-48 51L-48 38L-35 38L-35 24L-48 24L-48 9L-35 9ZM-16 -27L-16 9L2 9C31 9 31 -27 2 -27Z',white,2.5);
  p.path('M318 154Q412 143 465 177L464 211L318 201Z',rose,0);
  p.line('M318 154Q412 143 465 177',5);
  p.path('M267 216C276 136 355 98 357 124Q358 192 305 244',rose);
  if (detail) p.path('M290 213Q302 157 342 146Q332 194 290 213Z',blush,2.4);
  p.oval(123,287,8,15,ink,0);
  p.oval(249,312,11,19,ink,0);
  if (detail) {
    p.oval(289,355,29,14,blush,0);
    p.line('M511 201Q578 236 590 306');
  }
  p.path('M90 323L123 315C217 305 225 457 134 452L83 445Z',rose);
  p.oval(87,384,69,63,blush);
  p.oval(57,383,10,19,ink,0);
  p.oval(105,387,11,19,ink,0);
  p.line('M180 445Q202 453 212 429',4);
}

// Stepped columns. All corners share one baseline and one depth vector.
function chart(p, detail) {
  const b = p.plane(0,0,0.95,-0.24);
  b.path('M0 0L697 0Q776 -3 709 -46L600 -102L-72 -84Z',ink,0);
  const bars = [[0,155,yellow],[180,258,rose],[360,334,iris],[540,499,white]];
  for (const [x,h,color] of bars) {
    const s = b.plane(x,-h);
    s.path(`M0 0L-72 -84L-72 ${h-84}L0 ${h}Z`,color);
    s.path('M0 0L-72 -84L48 -84L120 0Z',color);
    s.rect(0,0,120,h,0,color);
    if (detail) {
      s.line(`M-13 9L-13 ${h-37}`,3);
      if (x === 540) repeat(4,i => s.plane(20,33+i*31).line('M0 0L33 0',3));
    }
  }
  const arrow = 'M-59 -355L153 -543L289 -480L483 -648L432 -689L602 -724L554 -556L519 -607L298 -417L161 -480L-21 -319Z';
  b.plane(12,-52).path(arrow,ink);
  b.plane(0,-62).path(arrow,rose);
}

// Wide-body jet in a shallow bank. The wings share an axis, while the nearer
// wing and its engine cross in front of the fuselage.
function plane(p, detail) {
  const fuselage = p.spin(0,0,-24);
  const outline = 'M-1 0C6 -35 58 -41 98 -69Q135 -95 225 -91L658 -77C781 -73 882 -41 920 -21Q938 -11 916 2L799 47Q725 72 635 79L212 88C99 87 -12 53 -1 0Z';
  const shadow = fuselage.plane(113,153);
  shadow.path('M3 19C21 -36 66 -64 141 -65L296 -65L230 -323L309 -323L531 -74L745 -67L755 -176L804 -176L897 -36Q945 -4 897 24L819 49L929 163Q938 176 921 176L875 173L721 71L545 78L784 322Q801 338 772 338L691 338L305 85L165 85Q4 84 3 19Z',ink,0);
  const farWing = 'M316 -39L223 -312Q220 -331 236 -330L284 -330Q295 -330 310 -314L565 -44Z';
  fuselage.path(farWing,yellow);
  fuselage.path('M223 -312L189 -374L234 -374Q251 -374 274 -342L289 -329L224 -329Z',rose);
  if (detail) fuselage.line('M265 -307L429 -81M245 -255L354 -255');
  function engine(x,y) {
    const jet = fuselage.plane(x,y);
    jet.path('M0 -47L118 -42Q159 -41 159 0Q159 36 118 42L0 47Z',white);
    jet.path('M89 -43Q142 1 89 43L119 42Q160 41 160 0Q160 -41 119 -42Z',iris);
    jet.oval(0,0,31,47,white);
    jet.oval(0,0,23,37,ink);
    jet.oval(6,0,10,16,lilac,0);
    if (detail) jet.line('M30 -44Q62 0 30 44');
  }
  fuselage.path('M221 -169L305 -206L316 -161L228 -128Z',iris);
  engine(172,-153);
  fuselage.path('M761 -46L737 -153L792 -153L902 -42Z',yellow);
  fuselage.path(outline,white);
  fuselage.path('M4 28Q113 65 212 58L720 53L872 19Q740 75 633 79L212 88Q67 91 4 28Z',lilac);
  fuselage.path('M684 -56L851 -222Q862 -233 878 -233L922 -233L863 -42Z',rose);
  fuselage.path('M745 -115L902 -164L889 -129L705 -78Z',yellow);
  fuselage.path('M743 8L906 156Q918 166 942 166L979 166L866 -5Z',yellow);
  // Cockpit windscreen and the row of cabin windows.
  fuselage.path('M36 -36L88 -40L131 -62L110 -71Q98 -71 91 -65Z',ink,4);
  fuselage.path('M139 -64L151 -61L137 -42L100 -34Z',ink,3);
  const count = detail ? 14 : 9;
  repeat(count,i => fuselage.rect(231+i*(421/count),-38,detail ? 14 : 22,24,7,ink,0));
  for (const x of [175,678]) {
    const door = fuselage.plane(x,-44);
    door.rect(0,0,34,72,8,white,2.4);
    if (detail) door.rect(9,8,16,19,5,ink,0);
  }
  const wing = 'M276 26L454 21Q495 20 522 48L795 294L749 338Q730 353 697 337L317 99Q263 59 276 26Z';
  fuselage.plane(0,9).path(wing,iris);
  fuselage.path(wing,yellow);
  fuselage.path('M695 336L747 293L787 280Q808 276 801 291L779 321Q765 340 695 336Z',rose);
  if (detail) {
    fuselage.line('M454 21L708 282L748 294M596 168L535 199M472 131L524 95');
    fuselage.line('M832 -20L893 7');
  }
  engine(377,192);
}

function compass(p, detail) {
  p.oval(105,32,260,143,ink,0);
  const rim = p.plane(0,0,1,0,0,0.59);
  const loop = rim.spin(0,0,-27);
  loop.path('M-73 -315C-73 -410 73 -410 73 -315C73 -220 -73 -220 -73 -315ZM52 -315C52 -381 -52 -381 -52 -315C-52 -249 52 -249 52 -315Z',yellow);
  loop.rect(-39,-286,78,66,8,rose);
  if (detail) loop.line('M-21 -285L-21 -255M0 -285L0 -255M21 -285L21 -255');
  p.path('M-249 0L249 0L249 50C249 252 -249 252 -249 50Z',iris);
  rim.oval(0,0,249,249,yellow);
  rim.oval(0,0,227,227,ink);
  rim.oval(0,5,219,216,white);
  const ticks = detail ? 48 : 12;
  repeat(ticks,i => {
    const major = i % (ticks/4) === 0;
    const mark = rim.spin(0,0,i*360/ticks);
    mark.line(major ? 'M0 -204L0 -167' : 'M0 -204L0 -191',major ? 7 : 3.2);
  });
  if (detail) {
    rim.oval(0,0,140,140,'none',2);
    repeat(4, i => rim.spin(0,0,90*i).path('M-23 0L0 -158L23 0Z',lilac,2));
  }
  const needle = rim.spin(0,0,41);
  needle.plane(12,8).path('M0 -199L47 0L0 199L-47 0Z',ink);
  needle.path('M0 -199L47 0L-47 0Z',rose);
  needle.path('M0 199L47 0L-47 0Z',lilac);
  needle.path('M0 -199L47 0L0 0Z',blush,2.4);
  needle.path('M0 199L-47 0L0 0Z',iris,2.4);
  p.oval(0,0,32,19,ink);
  p.oval(0,-10,32,19,yellow);
}

// Hard-shell travel case with a telescopic handle, two sets of wheels and a tag.
function suitcase(p, detail) {
  const box = p.plane(0,0,0.96,0.22);
  box.path('M34 644C25 594 471 378 646 467C740 519 505 617 405 650L118 650Z',ink,0);
  for (const [x,y] of [[137,485],[491,485],[63,600],[391,600]]) {
    const wheel = box.plane(x,y);
    wheel.rect(-15,-75,45,91,16,ink);
    wheel.oval(18,9,38,38,ink);
    wheel.oval(-3,10,30,39,white);
    wheel.oval(-3,10,15,20,iris);
  }
  box.rect(103,-107,438,576,77,iris);
  box.path('M17 29L125 -90Q144 -107 176 -107L464 -107Q541 -107 541 -34L541 403Q541 439 513 468L423 553L42 327Z',iris);
  box.path('M17 29L125 -90Q144 -107 176 -107L464 -107Q504 -107 525 -86L416 25Z',lilac);
  box.rect(52,-52,442,575,77,ink);
  box.rect(40,-40,442,575,77,iris);
  box.rect(0,0,442,575,77,yellow);
  for (const x of [65,143,221,299,377]) {
    const ridge = box.plane(x,0);
    ridge.rect(-18,60,36,455,18,white,2.4);
    if (detail) ridge.line('M-8 83L-8 495',2);
  }
  for (const x of [168,384]) {
    box.rect(x-13,-302,26,238,11,white);
    box.rect(x-24,-85,48,35,8,ink);
    if (detail) box.line(`M${x-13} -165L${x+13} -165`,3);
  }
  box.rect(140,-327,271,53,24,ink);
  box.rect(130,-320,271,53,24,rose);
  if (detail) box.rect(211,-312,100,10,5,white,2.1);
  box.path('M176 -11L176 -43Q176 -74 213 -74L265 -74Q302 -74 302 -43L302 -11L273 -11L273 -40Q273 -47 265 -47L213 -47Q205 -47 205 -40L205 -11Z',ink);
  box.rect(164,-31,53,26,6,white);
  box.rect(261,-31,53,26,6,white);
  // A ticket on a loop, and a circular mountain sticker.
  const ticket = box.spin(317,69,-23);
  ticket.path('M-46 33L-10 -3Q0 -13 10 -3L46 33L46 142L-46 142Z',rose);
  ticket.oval(0,24,9,9,white);
  box.line('M288 -38Q367 -51 326 91',6);
  if (detail) {
    ticket.rect(-30,56,60,67,6,white,2.2);
    ticket.line('M-14 78L14 78M-14 93L13 93M-14 108L-5 108',3);
  }
  const sticker = box.spin(139,385,-14);
  sticker.oval(0,0,83,83,white);
  sticker.oval(0,0,70,70,lilac,2.3);
  sticker.oval(30,-29,16,16,yellow);
  sticker.path('M-66 23L-18 -38L6 2L22 -14L62 32Q1 114 -66 23Z',iris);
  sticker.path('M-43 -6L-18 -38L2 -4L-12 -11L-21 -2L-30 -12Z',white,2.2);
}

function shield(p, detail) {
  p.path('M248 611C287 563 332 490 525 470C704 453 755 532 608 560L320 615Q267 621 248 611Z',ink,0);
  const contour = 'M0 0Q126 98 267 97C267 392 201 524 0 640C-201 524 -267 392 -267 97Q-126 98 0 0Z';
  const face = p.plane(259,-25,0.89,-0.23);
  p.plane(214,-46,0.89,-0.23).path('M0 0Q-126 98 -267 97C-267 392 -201 524 0 640L149 165Z',iris);
  p.path('M-24 112L21 133L259 -25L214 -46Q102 81 -24 112Z',lilac);
  p.path('M214 -46Q326.14 23.02 451.63 -10.41L496.63 10.59L428 109L259 -25Z',lilac);
  const edge = face.plane(0,318,0.88,0,0,0.88);
  face.path(contour,white);
  edge.plane(0,-318).path(contour,ink);
  face.plane(0,52,0.83,0,0,0.83).path(contour,lilac);
  face.path('M0 52Q105 133 221.61 132.51C221.61 377.36 166.83 486.92 0 583.2Z',iris);
  if (detail) {
    face.plane(0,76,0.75,0,0,0.75).line(contour,2.4,'11 11');
    for (const [x,y] of [[0,24],[0,616],[-249,117],[249,117]]) face.oval(x,y,9,9,yellow,2.4);
  }
  const check = 'M-158 301L-111 254L-36 329L116 169L164 215L-36 427Z';
  face.plane(-8,12).path(check,ink);
  face.path(check,yellow);
}

// Flat key with a punched bow, patterned stem and stepped cuts.
function key(p, detail) {
  const bow = 'M87 -47C45 -132 -102 -114 -102 0C-102 114 45 132 87 47L114 47L114 63L146 63L146 41L366 41L386 23L413 23L458 -18L428 -46L397 -46L375 -20L350 -46L320 -46L297 -12L264 -46L146 -46L146 -63L114 -63L114 -47Z';
  const hole = 'M-4 0C-4 46 -71 46 -71 0C-71 -46 -4 -46 -4 0Z';
  const item = (dx,dy) => p.plane(dx,dy,0.91,-0.44,0.54,0.66);
  item(80,21).path(bow+hole,ink,0);
  item(0,19).path(bow+hole,white);
  const face = item(0,0);
  face.path('M455 -22L458 -18L445.76 2.62L400.76 43.62L373.76 43.62L353.76 61.62L133.76 61.62L133.76 83.62L101.76 83.62L101.76 67.62L73 67.62L88 26Z',white);
  face.path('M-86 -52L-98.24 -31.38L-54 75L68 62L72 -67Z'+hole,white,0);
  face.line('M-87 -52L-99.24 -31.38M458 -18L445.76 2.62M413 23L400.76 43.62M366 41L353.76 61.62M146 63L133.76 83.62');
  face.path(bow+hole,yellow);
  face.rect(115,-62,30,124,3,blush);
  face.rect(173,6,218,14,7,white,2.5);
  if (detail) {
    face.path('M-74 -44C-37 -85 66 -80 64 1C63 50 12 86 -47 67','none',2.4);
    for (const x of [23,44]) face.oval(x,2,4,4,ink,0);
  }
}

// A long-handled spoon behind a cup of coffee on a saucer.
function cup(p, detail) {
  p.oval(126,298,277,113,ink,0);
  p.path('M-256 243C-231 458 226 458 256 243Z',iris);
  p.oval(0,235,257,142,white);
  p.oval(0,235,228,121,yellow,2.2);
  if (detail) p.oval(0,235,170,91,yellow,2.2);
  p.oval(30,249,150,62,ink,0);
  const spoon = p.spin(10,229,14);
  const silver = 'M47 -15C47 -43 -56 -41 -56 -2C-56 34 47 41 47 4Q142 2 234 12C267 15 264 -26 238 -24Q131 -15 47 -15Z';
  spoon.plane(2,7).path(silver,ink);
  spoon.path(silver,white,2.5);
  p.path('M101 68C311 -52 290 192 115 205L114 168C204 150 232 56 135 99Z',rose);
  p.path('M121 60C324 -35 277 199 134 206L123 173C220 154 236 52 140 102Z',white);
  p.path('M-169 63Q-155 277 -74 285Q7 312 77 284Q158 260 169 63Z',rose);
  p.oval(0,63,169,86,white);
  p.oval(0,63,151,72,ink);
  p.path('M-148 76C-119 9 117 8 148 76C119 155 -117 155 -148 76Z',yellow,0);
  // Milk rosette.
  p.path('M0 107C-22 81 -99 76 -71 51Q-49 32 0 64Q49 32 71 51C99 76 22 81 0 107Z',white,2);
  if (detail) {
    p.path('M-86 61C-145 65 -81 95 -29 99Q-78 81 -86 61ZM86 61C145 65 81 95 29 99Q78 81 86 61Z',white,0);
    p.line('M-138 147Q-116 239 -86 251M-118 157L-106 191');
  }
}

// Desk calendar on a folding support. Wire loops sit in punched eyelets.
function calendar(p, detail) {
  const s = p.plane(0,0,0.94,-0.22);
  s.path('M-84 509L374 319L737 328Q795 335 772 375L662 505Q652 518 619 518L-84 518Z',ink,0);
  s.path('M0 0L610 0L709 382L97 382Z',iris);
  s.path('M-86 518L97 382L709 382L526 518Z',lilac);
  s.path('M526 518L610 0L709 382Z',iris);
  s.path('M555 471L613 95L685 374Z',ink);
  const page = s.plane(0,0,1,0,-0.17,1);
  page.rect(0,0,613,518,12,lilac);
  page.rect(-3,-8,613,507,12,white);
  page.path('M-3 100L-3 4Q-3 -8 9 -8L598 -8Q610 -8 610 4L610 100Z',rose);
  const loops = detail ? 6 : 4;
  repeat(loops,i => {
    const ring = page.plane(55+i*497/(loops-1),46);
    ring.oval(0,0,19,17,ink);
    ring.line('M-3 0C-19 -91 28 -130 53 -51',10);
    ring.path('M-11 0C-26 -97 36 -138 62 -51L46 -51C20 -104 -7 -76 5 -1Z',white,2.5);
  });
  const marked = [3,1];
  repeat(4, row => repeat(7,col => {
    const cell = page.plane(74+col*76,165+row*85);
    if (marked[0] === col && marked[1] === row) {
      cell.oval(0,0,40,40,yellow);
      cell.line('M-21 -1L-6 14L21 -16',8);
    } else if (col+row*7>1 && col+row*7<26) {
      cell.rect(-23,-24,46,48,6,col >= 5 ? blush : lilac,2.4);
      if (detail && (col+row)%3 === 1) cell.line('M-12 0L12 0',4);
    }
  }));
}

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
const directory = new URL('../design/library/', import.meta.url);
const manifest = 'additions.json';
const catalog = JSON.parse(readFileSync(new URL(manifest, directory), 'utf8'));
const outputs = new Map();
// Keep metadata for earlier drawings and never rewrite their SVGs.
catalog.assets = catalog.assets.filter(({key}) => !Object.hasOwn(collection,key));
for (const [key,illustrate] of Object.entries(collection)) {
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
outputs.set(manifest, JSON.stringify(catalog, null, 2) + '\n');
const check = process.argv.includes('--check');
for (const [path, source] of outputs) {
  const file = new URL(path, directory);
  if (check) {
    if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== source) {
      throw new Error(`Outdated illustration file: ${path}`);
    }
  } else {
    writeFileSync(file, source);
  }
}
console.log(`${check ? 'Verified' : 'Built'} ${outputs.size - 1} SVG files and ${manifest}.`);
