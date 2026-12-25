import { ink, white, yellow, rose, blush, lilac, iris, repeat } from './drawing.mjs';

// In the aircraft's own frame x runs down the cabin. The other two world
// axes project to (1/2, √3/2) for the span and (1/2, -√3/2) for height.
function plane(p, detail) {
  const c = Math.sqrt(3)/2;
  const axis = p.spin(0,0,-30);
  function deck(span, height) {
    return axis.plane(height/2,-c*height,1,0,span/2,c*span);
  }
  function upright(span, height) {
    return axis.plane((span+height)/2,c*(span-height),1,0,0.5,-c);
  }

  // A tabletop stand, its socket and a bent metal arm.
  const base = p.plane(739,83);
  base.oval(128,-2,164,94.7,ink,0);
  base.path('M36 120L164 90L92 -90L-40 -62Z',ink,0);
  base.path('M-164 0L164 0L164 28C164 80.3 90.6 122.7 0 122.7C-90.6 122.7 -164 80.3 -164 28Z',lilac);
  base.oval(0,0,164,94.7,white);
  base.oval(0,0,73,42,ink);
  const arm = upright(0,0).plane(37,-18.5);
  const support = 'M773 -491C773 -370 694 -246 509 -97L570 -78C770 -242 859 -363 859 -491Z';
  arm.plane(12,-12).path(support,ink);
  arm.path(support,white);

  const edge = 'M302 37Q302 50 348 91L582 416Q592 430 608 430L664 430';
  const foil = edge + 'L605 165L645 37Z';
  const stabilizer = 'M842 20L963 172Q971 181 983 181L1029 181L978 20Z';

  function wing(sign) {
    const top = deck(sign,-22);
    const bottom = deck(sign,-32);
    if (sign>0) bottom.path(edge+'L674 420L312 27Z',lilac);
    else bottom.path(foil,lilac);
    top.path(foil,yellow);
    if (detail) {
      top.line('M615 137L561 136L611 373L651 373M585 251L624 251M569 178L608 178',2.4);
      top.line('M393 97L564 335',2.2);
    }
    const tip = upright(430*sign,-22);
    tip.path('M608 0Q625 51 646 51L683 51L664 0Z',rose);
  }

  function turbofan(sign) {
    const y = sign*207, z = -91;
    const fan = axis.plane(295+(y+z)/2,c*(y-z));
    upright(y,z).plane(295,0).path('M42 35L114 69L178 69L134 25Z',lilac);
    fan.path('M112 -36L185 -24Q211 0 185 24L112 36Z',ink);
    fan.path('M0 -51C49 -54 108 -54 151 -43C181 -35 181 35 151 43C108 54 49 54 0 51Z',white);
    fan.path('M98 -51Q128 -49 151 -43C181 -35 181 35 151 43Q128 49 98 51C137 48 137 -48 98 -51Z',lilac);
    if (detail) fan.line('M22 -52C62 -52 62 52 22 52',2.3);
    fan.oval(0,0,29.45,51,white);
    fan.oval(0,0,22.5,39,ink);
    fan.oval(5,0,8,14,lilac,0);
  }

  turbofan(-1);
  wing(-1);
  deck(-1,28).path(stabilizer,yellow);
  // A cylindrical body with an upswept tail cone and a wrapped windscreen.
  axis.path('M0 2C0 -24 42 -35 85 -60Q120 -80 207 -80L743 -80C837 -80 965 -57 1042 -38Q1080 -27 1040 -11L870 52Q796 80 716 80L187 80C89 80 0 43 0 2Z',white);
  axis.path('M10 22C53 48 126 58 191 58L728 58Q814 58 879 37L1040 -11L870 52Q796 80 716 80L187 80C108 80 36 56 10 22Z',lilac);
  axis.path('M43 -32Q54 -40 76 -48L95 -46Q75 -26 81 -6L58 -7Q43 -17 43 -32Z',ink,1.5);
  axis.path('M103 -45L121 -38Q105 -21 107 -4L88 -5Q82 -23 103 -45Z',ink,1.5);
  axis.path('M128 -34L147 -24L130 -4L114 -4Q113 -20 128 -34Z',ink,1.5);
  const cabin = axis.plane(0,0,1,0,-0.28,1);
  const count = detail ? 17 : 10;
  repeat(count,i => cabin.rect(247+i*461/(count-1),8,detail ? 14 : 21,23,7,ink,0));
  for (const x of [180,760]) {
    cabin.rect(x,-4,35,67,9,white,2.4);
    if (detail) {
      cabin.rect(x+10,9,15,20,6,ink,0);
      cabin.line(`M${x+8} 43L${x+15} 43`,3);
    }
  }
  const fin = upright(0,0);
  fin.path('M777 63Q833 85 864 123L957 232Q971 248 987 248L1048 248L1000 45Q864 45 777 63Z',rose);
  fin.path('M900 165L1027 160L1018 121L865 124Z',yellow);
  if (detail) fin.line('M1015 247L962 58',2.3);
  deck(1,21).path('M842 20L963 172Q971 181 983 181L1029 181L1036 174L849 13Z',lilac);
  const tail = deck(1,28);
  tail.path(stabilizer,yellow);
  if (detail) tail.line('M952 36L1001 181',2.2);
  turbofan(1);
  wing(1);
}

// In the local coordinates of a front panel, its back is (-depth, -depth).
// Each diagonal joins equal tangents of the two rounded profiles.
function panel(p, w, h, r, depth, side, front) {
  const b = p.plane(-depth,-depth), t = r/4;
  b.path(`M${w-t+depth} ${t+depth}L${w-t} ${t}Q${w-2*t} 0 ${w-r} 0L${r} 0Q0 0 0 ${r}L0 ${h-r}Q0 ${h-2*t} ${t} ${h-t}L${t+depth} ${h-t+depth}Z`, side);
  p.rect(0,0,w,h,r,front);
}

// Spinner wheels and both halves of a ribbed travel case.
function suitcase(p, detail) {
  const box = p.plane(0,0,0.866,0.5);
  box.path('M66 634L197 503L408 353Q424 340 441 340L799 340Q823 340 805 358L646 517Q638 525 622 533L431 644Q424 648 409 648L77 648Q62 648 66 634Z',ink,0);
  for (const depth of [142,17]) {
    for (const x of [54,386]) {
      const wheel = box.plane(x+depth,626-depth);
      wheel.rect(-9,-75,41,75,8,ink);
      wheel.path('M-22 -22L2 -46C31 -75 75 -31 46 -2L22 22Z',ink);
      wheel.oval(0,0,31,31,white);
      wheel.oval(0,0,17,17,iris);
      if (detail) wheel.oval(0,0,6,6,ink,0);
    }
  }

  const shell = box.plane(440,0,-1,0);
  panel(shell.plane(-106,-106),440,580,80,78,lilac,lilac);
  panel(shell.plane(-84,-84),440,580,80,22,ink,ink);
  panel(shell,440,580,80,84,yellow,yellow);
  const ribs = detail ? 5 : 4;
  repeat(ribs, i => {
    const rib = box.plane(68 + i*304/(ribs-1),58);
    rib.rect(-17,0,34,464,17,white,2.4);
    if (detail) rib.line('M-7 443L-7 23Q-7 10 5 10',2.2);
  });

  // Telescoping posts and sockets rest on the back shell.
  const posts = box.plane(143,-143);
  const rail = posts.plane(0,0,1,0,1,-1);
  for (const x of [112,328]) {
    rail.rect(x-24,-20,48,40,9,ink);
    posts.rect(x-12,-229,24,229,6,white);
    posts.path(`M${x+12} 0L${x+23} -11L${x+23} -240L${x+12} -229Z`,lilac);
    if (detail) posts.line(`M${x-12} -103L${x+12} -103L${x+23} -114`,2.5);
  }
  panel(posts.plane(353,-250,-1,0),266,46,22,28,ink,rose);
  if (detail) rail.rect(-77,258,94,12,5,white,2.1);
  const grip = box.plane(27,-27);
  const handle = 'M118 0L118 -32Q118 -75 161 -75L289 -75Q322 -75 322 -42L322 0L291 0L291 -33Q291 -44 281 -44L159 -44Q149 -44 149 -33L149 0Z';
  grip.plane(13,-13).path(handle,ink);
  grip.path(handle,white);
  for (const x of [108,281]) {
    panel(grip.plane(x+51,-13,-1,0),51,21,6,27,lilac,white);
  }

  // The tag hangs over the ridges. Its loop goes around the short handle.
  const tag = box.spin(269,63,-21);
  const shape = 'M-56 39L-15 0Q0 -12 15 0L56 39L56 173Q56 185 44 185L-44 185Q-56 185 -56 173Z';
  tag.plane(7,6).path(shape,ink);
  tag.path(shape,rose);
  tag.oval(0,27,11,11,white);
  box.line('M244 -72C232 -134 305 -124 286 48L279 88',6);
  tag.rect(-40,53,80,111,6,white,2.3);
  tag.path('M0 114C-64 75 -14 58 0 81C14 58 64 75 0 114Z',rose,2.5);
  if (detail) tag.line('M-24 131L24 131M-24 146L10 146',3);
}

// A leather satchel with a continuous rolled flap, folded gusset and lock.
function briefcase(p, detail) {
  const b = p.plane(0,0,0.866,-0.5);
  b.path('M-136 286L509 286L718 351Q732 355 741 364L845 468Q865 488 844 488L204 488Q186 488 166 482L16 430Z',ink,0);
  const side = b.plane(-148,-148,1,1);
  side.path('M0 50L148 50L148 420Q148 430 134 430L21 430Q0 430 0 408Z',rose);
  side.path('M13 20L26 8L135 8L135 410L13 410Z',ink);
  side.path('M13 45L40 55L65 387L71 335L107 49L135 40L135 410L13 410Z',lilac);
  if (detail) side.line('M65 387L65 410M26 78L26 395L123 395L123 74',2,'10 9');
  b.path('M-10 45L648 45L648 393Q648 430 611 430L26 430Q-10 430 -10 393Z',white);
  if (detail) b.line('M9 112L9 389Q9 411 32 411L608 411Q629 411 629 390L629 112',2.5,'12 10');
  b.path('M-9 102L648 102L648 207Q648 238 616 245L352 296Q324 302 296 296L23 244Q-9 238 -9 206Z',ink);

  // The top silhouette is tangent to the roll halfway along the back curve.
  b.path('M-148 -98Q-148 -123 -137 -123L511 -123Q522 -123 544 -104L612 -36Q648 0 648 44L648 189Q648 220 616 227L352 278Q324 284 296 278L23 226Q-9 220 -9 188L-9 42Q-9 0 -45 -36L-104 -95Q-136 -127 -136 -83Z',rose);
  if (detail) b.line('M10 24L10 182Q10 205 36 210L300 260Q325 265 349 260L602 211Q629 206 629 184L629 24',2.5,'12 10');
  const top = b.plane(-72,-72,1,0,1,1);
  const handle = 'M196 0L196 -52Q196 -118 262 -118L386 -118Q452 -118 452 -52L452 0L416 0L416 -52Q416 -82 386 -82L262 -82Q232 -82 232 -52L232 0Z';
  for (const x of [214,434]) top.rect(x-32,-30,64,59,9,ink);
  b.plane(-90,-90).path(handle,ink);
  b.plane(-72,-72).path(handle,white);
  for (const x of [214,434]) {
    panel(b.plane(x-92,-76),56,23,6,23,blush,yellow);
    if (detail) b.oval(x-64,-64,5,5,ink,0);
  }
  panel(b.plane(271,185),106,156,18,14,ink,yellow);
  b.rect(285,204,78,56,11,ink);
  b.rect(285,204,78,47,10,white);
  b.oval(324,293,11,11,ink,0);
  b.line('M324 293L324 314',9);
}

// Circular parts lying flat have a projected minor-to-major ratio of 1/√3.
function compass(p, detail) {
  const ratio = 1/Math.sqrt(3);
  const disk = p.plane(0,0,1,0,0,ratio);
  const loop = disk.spin(0,49,-41);
  const ring = 'M-69 -336C-69 -428 69 -428 69 -336C69 -244 -69 -244 -69 -336ZM49 -336C49 -401 -49 -401 -49 -336C-49 -271 49 -271 49 -336Z';
  p.oval(82,31,239,239*ratio,ink,0);
  p.path('M-97 -74L-15 -95L179 157L97 178Z',ink,0);
  disk.spin(45,76,-41).path(ring,ink,0);
  loop.plane(0,12).path(ring,ink);
  loop.path(ring,yellow);
  loop.rect(-37,-290,74,80,10,ink);
  loop.rect(-37,-301,74,79,10,rose);
  if (detail) loop.line('M-22 -298L-22 -235M-6 -298L-6 -235M10 -298L10 -235M25 -298L25 -235');
  // The lower reveal, barrel and raised bezel have the same silhouette.
  const barrel = 'M-239 0L239 0L239 52C239 128.2 132 190 0 190C-132 190 -239 128.2 -239 52Z';
  p.path(barrel,lilac);
  p.plane(0,-14).path('M-239 14L239 14L239 52C239 128.2 132 190 0 190C-132 190 -239 128.2 -239 52Z',white);
  disk.oval(0,0,239,239,yellow);
  disk.oval(0,0,217,217,ink);
  disk.path('M-216 17C-203 -255 203 -255 216 17C208 128 117 217 0 217C-117 217 -208 128 -216 17Z',white,2.4);
  // Keep the pivot, bearings and both tips in one frame. Reserve separate
  // radial bands for the wind rose, lettering and graduation marks.
  const dial = disk.spin(0,12,32);
  const count = detail ? 48 : 16;
  repeat(count,i => {
    const major = i % (count/8) === 0;
    dial.spin(0,0,i*360/count).line(major ? 'M0 -188L0 -175' : 'M0 -188L0 -181',major ? 5 : 2.8);
  });
  if (detail) {
    dial.oval(0,0,106,106,'none',2);
    repeat(4,i => dial.spin(0,0,i*90+45).path('M-15 0L0 -104L15 0Z',lilac,2.2));
    dial.line('M-10 -139L-10 -165L10 -139L10 -165M162 -13L143 -13L143 13L162 13M143 0L158 0M-166 -13L-159 13L-152 -3L-145 13L-138 -13M9 142C4 136 -11 138 -10 146C-9 154 10 150 10 159C10 167 -5 168 -10 162',4.6);
  }
  dial.path('M-126 0L0 -23L126 0L0 23Z',white,2.3);
  dial.line('M-124 0L124 0',2);
  const tip = detail ? 121 : 145;
  dial.plane(8,5).path(`M0 -${tip}L33 0L0 ${tip}L-33 0Z`,ink);
  dial.path(`M0 -${tip}L33 0L-33 0Z`,rose);
  dial.path(`M0 ${tip}L33 0L-33 0Z`,iris);
  dial.path(`M0 -${tip}L33 0L0 0Z`,blush,2.4);
  dial.path(`M0 ${tip}L-33 0L0 0Z`,lilac,2.4);
  dial.oval(0,0,22,22,ink);
  dial.oval(-4,-6,22,22,yellow);
  if (detail) dial.oval(-4,-6,6,6,ink,0);
}

// A folded calendar. The page drops 384 units and advances 120 toward us.
function calendar(p, detail) {
  const b = p.plane(0,0,0.866,0.5);
  b.path('M-120 504L120 264L330 118L933 118Q964 118 935 147L716 366Q700 382 682 394L525 499Q516 504 504 504Z',ink,0);
  b.path('M0 0L630 0L750 264L120 264Z',lilac);
  b.path('M-120 504L510 504L750 264L120 264Z',lilac);
  const end = b.plane(630,0,1,-1);
  end.path('M0 0L120 384L-120 384Z',iris);
  end.path('M0 54L98 368L-98 368Z',ink);
  const page = b.plane(0,0,1,0,-120/384,504/384);
  page.rect(0,0,630,384,0,lilac);
  if (detail) page.line('M12 374L606 374Q620 374 620 360L620 55');
  page.rect(-7,1,630,365,8,white);
  page.path('M-7 81L-7 9Q-7 1 1 1L615 1Q623 1 623 9L623 81Z',rose);
  const loops = detail ? 6 : 4;
  repeat(loops,i => {
    const x = 53 + i*510/(loops-1);
    page.oval(x,38,16,14,ink);
    const wire = b.plane(x,0,1,-1);
    wire.path('M-18 40C-45 20 -44 -23 -12 -29C18 -35 43 -5 33 33L21 21C22 -4 10 -21 -9 -16C-31 -11 -28 18 -6 36Z',white,2.6);
  });
  repeat(5,row => repeat(7,col => {
    const date = row*7+col;
    if (date<2 || date>32) return;
    const cell = page.plane(59+col*83,119+row*53);
    if (date===17) {
      cell.oval(0,0,36,29,yellow);
      cell.line('M-18 0L-5 11L17 -12',8);
    } else {
      cell.rect(-24,-15,48,30,4,col>=5 ? blush : lilac,2.3);
      if (detail && [5,7,12,16,26,28].includes(date)) cell.line('M-12 0L12 0',4);
    }
  }));
}

export { plane, suitcase, briefcase, compass, calendar };
