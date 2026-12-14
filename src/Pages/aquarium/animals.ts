import { Mesh, mix, Part, Vec } from './geometry';
import type { Species } from './swimming';

const { cos, sin, PI } = Math;

// Models face +X. +Y points up, +Z points towards the camera.
export function turtle() {
  const m = new Mesh();
  const skin = 0x68bc86;
  m.oval([-.19, -.09, 0], [1.33, .35, .96], 0xffdf9e, 14);
  m.oval([.98, .02, 0], [.61, .28, .35], skin);
  m.oval([1.42, .16, 0], [.48, .38, .395], 0x86cd77, 10, 6);
  m.oval([1.55, .04, 0], [.39, .215, .354], 0xffedb3, 10);
  m.oval([1.78, .13, 0], [.19, .145, .245], 0xd3dc80);
  for (const side of [-1, 1]) {
    m.oval([1.61, .205, side * .316], [.13, .134, .086], 0xffdf82);
    m.oval([1.63, .21, side * .349], [.105, .11, .076], 0x092636);
    m.oval([1.67, .253, side * .412], [.03, .03, .022], 0xfaffff, 6);
    m.oval([1.34, .27, side * .368], [.081, .06, .026], 0x338674, 6);
    m.oval([1.22, .17, side * .357], [.048, .05, .025], 0x338674, 6);
    m.oval([1.89, .225, side * .09], [.024, .018, .019], 0x315552, 5);
  }

  // Inset individual shell plates leave a narrow gold seam on the domed shell.
  const rim = (r: number, h: number, n: number) => Array.from({ length: n }, (_, i): Vec => {
    const a = 2 * PI * i / n;
    return [-.22 + 1.41 * r * cos(a), h, r * sin(a) * (1 + .11 * cos(a))];
  });
  const edge = rim(1.03, .035, 16);
  const lower = rim(1, -.105, 16);
  m.join(rim(.82, -.23, 16), lower, 0xffda8a);
  m.join(lower, edge, 0xeeb854);
  m.join(edge, rim(1, .105, 16), 0xffec98);
  const shell = [rim(1, .105, 16), rim(.79, .425, 16), rim(.44, .614, 16), rim(0, .697, 16)];
  const greens = [0x197c68, 0x418f48, 0x71ad47, 0x448a38, 0x24795b];
  for (let row = 0; row < 3; row++) {
    const step = row === 0 ? 1 : 2;
    for (let j = 0; j < 16; j += step) {
      const plate: Vec[] = [];
      for (let i = 0; i <= step; i++) plate.push(shell[row][(j + i) % 16]);
      for (let i = step; i >= 0; i--) plate.push(shell[row + 1][(j + i) % 16]);
      const center = mix(plate[0], plate[step + 1], .5);
      const inset = plate.map(p => mix(p, center, .062));
      m.join(plate, inset, 0xbfd766);
      center[1] += row === 2 ? .018 : .048;
      const color = greens[(j + row * 3) % greens.length];
      inset.forEach((p, i) => m.tri(center, p, inset[(i + 1) % inset.length], color));
    }
  }

  for (const side of [-1, 1]) {
    // Each flipper tapers from a thick shoulder to a curved blade.
    for (const front of [false, true]) {
      m.part = front ? Part.ForeFlipper : Part.HindFlipper;
      const sections = front
        ? [[.76, .55, .23], [.85, .94, .33], [.77, 1.4, .28], [.53, 1.83, .175], [.19, 2.15, .01]]
        : [[-1, .4, .26], [-1.27, .78, .255], [-1.59, 1.04, .13], [-1.95, 1.13, .01]];
      let prev: Vec[] = [];
      sections.forEach(([x, z, w], i) => {
        const y = -.135 - i * .045;
        const ring: Vec[] = [[x - w, y, z * side], [x, y + w * .45, z * side],
          [x + w, y, z * side], [x, y - w * .4, z * side]];
        if (i) {
          for (let k = 0; k < 4; k++) {
            const j = (k + 1) % 4;
            m.tri(prev[k], prev[j], ring[j], k < 2 ? 0x328771 : 0xd8df9a);
            m.tri(prev[k], ring[j], ring[k], k < 2 ? 0x67b978 : 0xb6d886);
          }
        }
        prev = ring;
      });
    }
  }
  return m;
}

export function ray(spotted: boolean) {
  const m = new Mesh();
  const skin = spotted ? 0xa06b44 : 0x182347;
  const belly = spotted ? 0xffdb9d : 0x98d7eb;
  m.part = spotted ? Part.Stingray : Part.Manta;
  // Sections run from the spine to the tips. Each has a raised central ridge.
  const sections = spotted
    ? [[0, .78, -.69, .18], [.35, .7, -.58, .14], [.6, .47, -.42, .085], [.76, .12, -.18, .04], [.8, 0, 0, 0]]
    : [[0, .73, -.87, .19], [.33, .7, -.72, .145], [.57, .4, -.53, .1], [1, .16, -.42, .058],
       [1.53, -.21, -.46, .038], [1.95, -.66, -.66, 0]];
  for (const side of [-1, 1]) {
    let prev: Vec[] = [];
    sections.forEach(([z, nose, tail, height], i) => {
      const middle = nose * .62 + tail * .38;
      const row: Vec[] = [[nose, 0, side * z], [middle, height, side * z],
        [tail, 0, side * z], [middle, -height * .65, side * z]];
      if (i) {
        for (let k = 0; k < 4; k++) {
          const j = (k + 1) % 4;
          m.quad(prev[k], row[k], row[j], prev[j], k < 2 ? skin : belly);
        }
      }
      prev = row;
    });
    if (!spotted) {
      m.branch([.53, .02, side * .29], [.97, .015, side * .37], .116, .065, skin);
      m.branch([.97, .015, side * .37], [1.085, .07, side * .31], .07, .01, belly);
    }
    m.oval([.59, .088, side * (spotted ? .16 : .31)], [.055, .045, .047], 0x081b2d, 6);
  }
  m.branch([-.51, 0, 0], [-1.15, 0, 0], .061, .029, skin);
  m.branch([-1.15, 0, 0], [-2.36, 0, 0], .03, .004, skin);
  return m;
}

export function fish(species: Species) {
  const m = new Mesh();
  m.part = Part.Fish;
  const gold = 0xffca1c, ink = 0x102348, white = 0xfff9df;
  const [back, belly, fin, h] = {
    tang: [0x1964ff, 0x44bafa, gold, .205],
    butterfly: [gold, white, gold, .28],
    anthias: [0xff601d, 0xffad43, 0xff8034, .136],
    fusilier: [0x449eba, 0xacfbff, 0x93deeb, .091],
  }[species];
  const rings = [[-.32, .16], [-.18, .72], [0, 1], [.15, .94], [.24, .79], [.302, .59], [.415, .06]];
  let prev: Vec[] = [];
  rings.forEach(([x, r], i) => {
    const row: Vec[] = [];
    for (let j = 0; j < 8; j++) {
      const a = j * PI / 4;
      row.push([x, r * h * cos(a), r * h * .42 * sin(a)]);
    }
    if (i) {
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        const stripe = Math.min(j, 7 - j);
        let color = stripe < 2 ? back : belly;
        if (species === 'butterfly') color = i === 5 || i === 2 ? ink : i === 3 || stripe === 0 ? gold : white;
        if (species === 'tang' && ((stripe === 1 && i <= 4) || (i <= 2 && stripe === 2))) color = ink;
        if (species === 'fusilier' && stripe === 1) color = gold;
        m.quad(prev[j], row[j], row[k], prev[k], color);
      }
    }
    prev = row;
  });
  for (const s of [-1, 1]) {
    m.tri([-.34, 0, 0], [-.56, s * h * .95, 0], [-.27, s * h * .16, 0], fin);
    m.tri([-.34, 0, 0], [-.56, s * h * .95, 0], [-.46, 0, 0], fin);
    m.tri([-.21, s * h * .55, 0], [-.19, s * h * 1.15, 0], [.15, s * h * .88, 0], back);
    m.tri([.14, 0, s * h * .38], [.06, -h * .37, s * h * .39], [-.1, -h * .52, s * h * .77], fin);
    m.oval([.273, .12 * h, s * .281 * h], [.04, .04, .02], white, 6, 2);
    m.oval([.275, .12 * h, s * .322 * h], [.028, .029, .019], 0x041427, 6, 2);
  }
  return m;
}
