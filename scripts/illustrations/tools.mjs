import { ink, white, yellow, rose, lilac, iris, repeat, slab } from './drawing.mjs';

const iso = Math.sqrt(3) / 2;
const tabletop = (p, x, y) => p.plane(x, y, iso, -.5, iso, .5);

// The ring runs behind the bow and reappears through the punched opening.
// The bit is a single milled profile with each exposed edge extruded vertically.
function key(p, detail) {
  const depth = 14;
  const cut = [[119,42],[201,42],[217,26],[233,42],[250,42],[278,14],[306,42],[325,42],
    [339,28],[353,42],[380,42],[427,-5],[391,-41],[119,-41]];
  const blade = 'M' + cut.map(v=>v.join(' ')).join('L') + 'Z';
  const shadow = tabletop(p, 72, depth-5);
  shadow.path(blade,ink,0);
  shadow.rect(-101,-115,245,230,71,ink,0);
  const rim = 'M-56 0C-56 -111 -224 -111 -224 0C-224 111 -56 111 -56 0Z'
    + 'M-71 0C-71 91 -209 91 -209 0C-209 -91 -71 -91 -71 0Z';
  tabletop(p,40,9).path(rim,ink,0);
  const base = tabletop(p,0,depth);
  const face = tabletop(p,0,0);
  base.path(blade,white);
  // A 14 px drop on screen is (-14,+14) in this plane.
  for (let i=cut.length-2; i>=0; i--) {
    const [x,y]=cut[i], [u,v]=cut[i+1];
    if (u-x+v-y < -.001) continue;
    face.path(`M${x} ${y}L${u} ${v}L${u-depth} ${v+depth}L${x-depth} ${y+depth}Z`,v<y?ink:white,2.4);
  }
  face.path(blade,yellow);
  face.rect(154,-23,239,14,7,ink,0);
  face.rect(157,-21,236,10,5,white,1.8);
  if (detail) {
    face.line('M157 -31L343 -31M350 -31L371 -31',1.8);
    face.line('M158 2L267 2',1.8);
  }
  slab(face.plane(109,-59),38,118,6,18,white,lilac);
  if (detail) face.line('M119 -59L119 59M137 -59L137 59',2);

  // Closed contours let both roles use the same two-tone palette.
  base.path('M-140 -83.25C-182 -83.25 -224 -55.5 -224 0C-224 111 -56 111 -56 0L-71 0C-71 91 -209 91 -209 0C-209 -45.5 -174.5 -68.25 -140 -68.25Z',white,2.8);
  if (detail) base.line('M-196 51C-214 36 -219 15 -216 -6',2);
  const bow = tabletop(p,0,-12);
  slab(bow.plane(-109,-116),231,232,72,29,white,lilac);
  bow.rect(-100,-107,213,214,65,yellow,2.2);
  bow.rect(-73,-57,37,114,18,ink,2.4);
  bow.path('M-69 -20L-45 -44Q-39 -41 -39 -29L-39 33Q-39 53 -55 53Q-69 53 -69 35Z',lilac,2);
  const clasp = 'M-166 -42.25C-123 -42.25 -74 -36 -70 4Q-62 13 -55 7C-55 -46 -121 -57.25 -166 -57.25';
  bow.path(clasp,white,2.7);
  bow.oval(38,0,55,55,ink,0);
  bow.oval(41,-3,52,52,iris,2.7);
  // A tiny embossed keyhole is legible even at card size.
  bow.path('M30 -3C11 -17 22 -36 41 -36C60 -36 71 -17 52 -3L59 26Q60 31 55 31L27 31Q22 31 23 26Z',white,2.5);
  if (detail) {
    bow.line('M-50 -94L62 -94M-59 -94L-69 -92',1.8);
    bow.line('M104 -47L104 29',1.8);
  }
}

// Each bar is a solid rectangular prism in the same coordinate system as
// the foot. The polyline sits in the vertical plane through their centres.
function chart(p, detail) {
  const floor = tabletop(p,0,0);
  const w = 673, d = 232;
  tabletop(p,122,16).rect(0,0,w,d,26,ink,0);
  p.path('M201 148L326 132L396 64L262 91Z',ink,0);
  slab(floor,w,d,26,33,white,lilac);
  if (detail) {
    const front = p.plane(iso*d,.5*d,iso,-.5,0,1);
    front.line('M19 24L649 24',2);
    repeat(3,i => front.oval(38+14*i,11,3.8,3.8,ink,0));
  }
  const heights = [110,220,174,314], fills=[yellow,iris,rose,yellow];
  const width=113, depth=129;
  for (let i=3;i>=0;i--) {
    const x = 43+158*i, y=50, h=heights[i];
    const v = p.plane(iso*(x+y), (y-x)/2);
    const cap = tabletop(v,0,-h);
    const side = v.plane(0,-h,iso,.5,0,1);
    const front = v.plane(iso*depth,depth/2-h,iso,-.5,0,1);
    const shadow = tabletop(v,0,0);
    shadow.path(`M0 0L${width} 0L${width+30} 27L${width+30} ${depth+23}L32 ${depth+23}L0 ${depth}Z`,ink,0);
    side.rect(0,0,depth,h,0,fills[i]);
    front.rect(0,0,width,h,0,fills[i]);
    cap.rect(0,0,width,depth,0,white);
    if (detail) {
      front.line(`M9 10L9 ${h-10}`,1.9);
      repeat(3, j => side.line(`M0 ${h-16-j*13}L${j%2?13:24} ${h-16-j*13}`,2.1));
    }
  }
  const arrow = p.plane(iso*116,15,iso,-.5,0,1);
  const edge = [[21,-222],[222,-389],[393,-309],[553,-468],[497,-495],[687,-568],[641,-386],[601,-429],[401,-233],[232,-315],[63,-178]];
  const line = 'M'+edge.map(v=>v.join(' ')).join('L')+'Z';
  const offset = 19;
  arrow.plane(-offset,-offset).path(line,ink,2.8);
  for (let i=0;i<edge.length;i++) {
    const [x,y]=edge[i], [a,b]=edge[(i+1)%edge.length];
    if (a-x < b-y) continue;
    arrow.path(`M${x} ${y}L${a} ${b}L${a-offset} ${b-offset}L${x-offset} ${y-offset}Z`,white,2.7);
  }
  arrow.path(line,rose,3.2);
  if (detail) arrow.line('M52 -231L217 -369M415 -304L555 -444',1.9);
}
export { key, chart };
