import { Mesh, mix, Part, Vec } from './geometry';

const { sin, cos, PI } = Math;

// Seed each build identically so resizing or switching modes doesn't shuffle the reef.
export function reef(aspect: number) {
  let seed = 1789;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const m = new Mesh();
  const scale = Math.min(1, aspect * 1.04);
  const rocks = [0x255572, 0x306777, 0x274464, 0x1d415a, 0x208687];
  const rock = () => rocks[Math.floor(random() * rocks.length)];

  // The distant water, rippling ceiling, and undulating sand are separate surfaces.
  m.part = Part.Water;
  m.quad([-250, -50, -65], [250, -50, -65], [250, 50, -65], [-250, 50, -65], 0x006492);
  for (const top of [false, true]) {
    m.part = top ? Part.Surface : Part.Solid;
    let previous: Vec[] = [];
    for (let j = 0; j <= 24; j++) {
      const depth = 6 + j * (top ? .48 : 1.5);
      const row: Vec[] = [];
      for (let i = 0; i <= 56; i++) {
        const x = (i - 28 + random() * .7) * depth * .068;
        const y = top ? 4.5 + random() * .21 : -4.13 + .17 * sin(x + depth * .8) + .17 * random();
        row.push([x, y, -depth - random() * .38]);
        if (j && i) {
          m.quad(previous[i-1], previous[i], row[i], row[i-1], top ? 0x38dada : 0xffe3b0);
        }
      }
      previous = row;
    }
  }

  m.part = Part.Solid;
  // Cliffs fade to blue at the far end of the sand channel.
  for (let i = 0; i < 92; i++) {
    const depth = 14 + random() * 22;
    const x = (random() - .5) * 1.5 * aspect * depth;
    const height = .6 + random() * 2.7 + Math.min(1, Math.abs(x) / 8) * 2.1;
    m.oval([x, -4.8, -depth], [1.1 + random() * 3, height, 1.5 + random() * 2], rock(), 7, 4);
  }

  function fan(base: Vec, size: number, color: number) {
    function grow(p: Vec, angle: number, length: number, level: number) {
      const end: Vec = [p[0] + length * sin(angle), p[1] + length * cos(angle), p[2] + (random() - .5) * length];
      const radius = length * .16;
      m.branch(p, end, radius, radius * .64, level === 0 ? 0xff938d : color);
      if (level > 0) {
        grow(end, angle * .74 + .23 + random() * .52, length * .77, level - 1);
        grow(end, angle * .74 - .21 - random() * .55, length * .81, level - 1);
        if (level === 2) grow(end, angle * .5, length * .93, 1);
      }
    }
    grow(base, -.28, size * .35, 4);
    grow(base, .43, size * .31, 4);
  }

  function tubes([x,y,z]: Vec, size: number) {
    for (let i = -2; i <= 2; i++) {
      const h = size * (.56 + random() * .55);
      const end: Vec = [x + i * size * .26, y + h, z + random() * .36];
      const radius = size * (.1 + random() * .07);
      m.branch([x + i * size * .14, y, z], end, radius * .75, radius, 0xb14fc8, 8);
      const lip: Vec = [end[0], end[1] + .04, end[2]];
      m.branch(end, lip, radius, radius * 1.09, 0xfd94e1, 8);
      m.branch(lip, [lip[0], lip[1] + .009, lip[2]], radius * .74, radius * .74, 0x632690, 8);
    }
  }

  function leaves([x, y, z]: Vec, size: number) {
    for (let i = 0; i < 13; i++) {
      const a = random() * 2 * PI;
      const length = size * (.38 + random() * .68);
      const base: Vec = [x, y, z];
      const tip: Vec = [x + cos(a) * size * .56, y + length, z + sin(a) * size * .46];
      const mid = mix(base, tip, .52);
      const w = size * .125;
      const left: Vec = [mid[0] + w * sin(a), mid[1], mid[2] - w * cos(a)];
      const right: Vec = [mid[0] - w * sin(a), mid[1], mid[2] + w * cos(a)];
      mid[1] += w;
      m.quad(base, left, tip, mid, i % 2 ? 0x22bf91 : 0x1d8b88);
      m.quad(base, mid, tip, right, i % 2 ? 0x84dd71 : 0x28b8a6);
    }
  }

  function table([x,y,z]: Vec, size: number) {
    for (let i = 0; i < 4; i++) {
      const end: Vec = [x + .24 * cos(4 * i) * size, y + (.25 + i * .18) * size, z + .23 * sin(4 * i) * size];
      const r = size * (.61 - i * .07);
      m.branch([x,y,z], end, size * .17, size * .09, 0xe17043);
      m.oval(end, [r, size * .106, r * .8], i % 2 ? 0xffbd40 : 0xff872b, 10, 3);
    }
  }

  // Cluster different coral forms at the edges, with smaller outcrops behind them.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 23; i++) {
      const d = 8 + random() * 8;
      const radius = (.52 + random() * 1.1) * scale;
      const x = side * (.26 + .31 * random()) * aspect * d;
      const y = -4 + radius * (.42 + random() * .59);
      m.oval([x, -4.16, -d], [radius * 1.12, y + 4.27, radius], rock(), 7, 4);
      const base: Vec = [x, y - .1, -d];
      if (i % 4 === 0) table(base, radius * .76);
      else if (i % 4 === 1) leaves(base, radius * .89);
      else if (i % 4 === 2) tubes(base, radius * .6);
    }
    for (let i = 0; i < 3; i++) {
      const depth = [9.4, 12.4, 15.8][i];
      const x = side * [.441, .354, .473][i] * aspect * depth;
      const height = [1.24, .8, 2.15][i] + (side < 0 ? .28 : 0);
      m.oval([x, -4.1, -depth], [1.7 * scale, height, 1.5], rock(), 8, 5);
      fan([x, -4.3 + height, -depth], scale * [1.66, 1.2, 2][i], (i === 0) === (side < 0) ? 0xff495d : 0xff7441);
      leaves([x, -4.6 + height, -depth + .85], scale * 1.12);
    }
    const x = side * 8.65 * aspect * .36;
    m.oval([x, -4.2, -8.65], [scale * .99, .7, .78], 0x265370);
    if (side === 1) tubes([x, -3.72, -8.56], scale * 1.08);
    else table([x, -3.7, -8.5], scale * 1.12);
  }
  for (let i = 0; i < 63; i++) {
    const x = (random() - .5) * 10 * aspect;
    const d = 8 + random() * 7;
    const r = (.035 + random() ** 3 * .25) * scale;
    m.oval([x, -4 + .17 * sin(x + d * .8), -d], [1.4 * r, r * .62, r], rock(), 6, 3);
  }
  for (const side of [-1, 1]) {
    const x = side * 7.4 * .425 * aspect;
    m.oval([x, -4.26, -7.4], [1.49 * scale, .87, 1.25], 0x183759);
    leaves([x, -3.53, -7.28], 1.2 * scale);
    leaves([x * .73, -3.89, -7.66], .98 * scale);
    if (side < 0) {
      tubes([x * .83, -3.65, -7.34], .67 * scale);
      fan([x * 1.16, -3.56, -7.7], 1.62 * scale, 0xff4166);
    } else {
      table([x * .78, -3.89, -7.89], .92 * scale);
      fan([x * 1.13, -3.31, -7.2], 1.23 * scale, 0xff6045);
    }
  }
  return m;
}
