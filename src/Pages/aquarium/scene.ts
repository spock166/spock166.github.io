import type { Renderer } from './renderer';
import reef from './reef.webp';
import turtle from './turtle.webp';
import manta from './manta.webp';
import stingray from './stingray.webp';
import fish from './fish.webp';

const sources = { reef, turtle, manta, stingray, fish };
type Images = Record<keyof typeof sources, HTMLImageElement>;

export async function loadImages() {
  const images = {} as Images;
  await Promise.all((Object.keys(sources) as Array<keyof Images>).map(async key => {
    const image = new Image();
    image.src = sources[key];
    await image.decode();
    images[key] = image;
  }));
  return images;
}

const { sin, cos, min, max } = Math;
const wrap = (x: number, span: number) => x - span * Math.floor(x / span);

// Rotate local coordinates into the animal's swimming direction.
function pose(x: number, y: number, size: number, angle: number, direction: number) {
  const c = cos(angle) * size;
  const s = sin(angle) * size;
  return (a: number, b: number, light = 1): [number, number, number] =>
    [x + direction * (a * c - b * s), y + a * s + b * c, light];
}

function drawTurtle(renderer: Renderer, image: HTMLImageElement, t: number, x: number, y: number, size: number) {
  const beat = t * 1.42 + .2 * sin(t * 1.42) + .6;
  const body = pose(x, y - size * .021 * sin(beat), size, .04 * sin(beat - 1) - .04 * cos(t * .32), 1);

  // Sweep each flipper back on the power stroke. The flexible tips lag the shoulders.
  function flipper(side: number) {
    renderer.mesh(image, [0, .57, 1, .36], side > 0 ? .08 : .24, 16, 1, (u, v) => {
      const span = .93 - u;
      const phase = beat - span * .55;
      const sweep = .38 - .69 * cos(phase);
      const lift = .48 * sin(phase);
      const reach = span * .48;
      const lateral = reach * cos(lift) * cos(sweep);
      const back = reach * sin(sweep);
      const chord = (v - .47) * .148;
      const dx = -back + (side > 0 ? -.26 : .48) * lateral;
      const dy = reach * sin(lift) * .58 + side * .65 * lateral;
      const twist = side > 0 ? .38 + sweep * .8 : .55 - sweep * .96;
      return body(
        (side > 0 ? .18 : .215) + dx + chord * cos(twist),
        (side > 0 ? .079 : -.006) + dy + chord * sin(twist),
        (side > 0 ? .96 : .69) + .1 * cos(phase)
      );
    });
  }

  flipper(-1);
  renderer.mesh(image, [0, 0, 1, .55], .075, 18, 3, (u, v) => {
    const neck = max(0, u - .74);
    const kick = max(0, .18 - u) * .24 * sin(beat * 1.3);
    return body(u - .5, (v - .5) * .367 + kick - neck * .09 * sin(t * .8), 1.05 - v * .14);
  });
  flipper(1);
}

function drawRay(renderer: Renderer, image: HTMLImageElement, t: number, x: number, y: number, size: number, spotted: boolean) {
  const phase = t * (spotted ? 3 : 1.36);
  const bank = (spotted ? .57 : .64) + .13 * sin(t * .44);
  const yaw = spotted ? -.3 : .61 + .13 * sin(t * .31);
  const body = pose(x, y, size, (spotted ? .09 : -.14) + .055 * sin(t * .54), -1);

  // Project a banked disc. Mantas flap across the span, stingrays pass a wave
  // along the edge of the disc from nose to tail.
  renderer.mesh(image, [0, 0, 1, 1], spotted ? .22 : .38, 28, 28, (u, v) => {
    const wing = u - .5;
    const span = Math.abs(wing) * (spotted ? 3.1 : 2);
    const stroke = phase - (spotted ? v * 11 : span * 1.55 + v * .9);
    const bend = (spotted ? .15 : .44) * sin(stroke) * span;
    const tail = max(0, v - .53);
    const lateral = wing * cos(bend) + tail * .13 * sin(phase - v * 7);
    const lift = Math.abs(wing) * sin(bend);
    const forward = (.32 - v) * (spotted ? 1.16 : .89);
    return body(
      forward * cos(yaw) - lateral * sin(yaw),
      bank * (lateral * cos(yaw) + forward * sin(yaw)) + lift,
      .96 - bend * .44 - .16 * wing
    );
  });
}

// Crops are normalized to the texture sheet. Sizes and offsets use the shorter
// dimension of the scene so fish keep their proportions during rotation.
const crops = {
  butterfly: [.012, .092, .486, .346],
  tang: [.505, .135, .495, .276],
  anthias: [0, .61, .49, .264],
  fusilier: [.5, .618, .5, .225],
} as const;
type Species = keyof typeof crops;
interface School {
  species: Species;
  x: number;
  y: number;
  speed: number;
  size: number;
  count: number;
  haze: number;
}

const schools = {
  sunlit: { species: 'fusilier', x: .198, y: .228, speed: .054, size: .048, count: 29, haze: .56 },
  distant: { species: 'fusilier', x: .59, y: .506, speed: -.066, size: .035, count: 21, haze: .56 },
  leftReef: { species: 'anthias', x: .255, y: .557, speed: .037, size: .064, count: 12, haze: .10 },
  rightReef: { species: 'anthias', x: .863, y: .433, speed: -.032, size: .054, count: 10, haze: .13 },
  tangs: { species: 'tang', x: .236, y: .723, speed: .056, size: .115, count: 3, haze: .08 },
  butterflies: { species: 'butterfly', x: .764, y: .628, speed: -.031, size: .136, count: 3, haze: .045 },
} as const;

function drawSchool(renderer: Renderer, image: HTMLImageElement, school: School, t: number,
                    width: number, height: number, unit: number) {
  const { species, x, y, speed, size, count, haze } = school;
  const crop = crops[species];
  const direction = Math.sign(speed);
  const length = size * unit;
  const margin = length * .65;
  const rhythm = t * .65 + x * 21;
  const center = x * width + unit * speed * (t + .31 * sin(rhythm));
  const members = width < height ? Math.ceil(count * .6) : count;

  for (let i = 0; i < members; i++) {
    const seed = i * 17.32 + y * 42;
    // A golden-angle spiral distributes neighbors in a loose oval without rows.
    const radius = Math.sqrt(i) * (count <= 3 ? 1.28 : 1);
    const angle = i * 2.4 + x * 7 + (species === 'butterfly' ? 1.7 : 0);
    const spread = radius * .46 * sin(angle);
    const lag = radius * .94 * cos(angle) + .22 * cos(seed + t * .94);
    const px = wrap(center - lag * direction * length + margin, width + 2 * margin) - margin;
    const wave = rhythm - lag * .53;
    const py = y * height + length * (spread + .13 * cos(seed) + .16 * sin(seed + t * .79))
             + unit * .022 * sin(wave);
    const beat = t * (7 + 2 * cos(seed)) + seed;
    const body = pose(px, py, length * (.91 + .11 * sin(seed)), .14 * cos(wave) + .09 * cos(seed + t), direction);
    renderer.mesh(image, crop, haze + .045 * cos(seed), 9, 1, (u, v) => {
      // A traveling bend down the spine swings the tail away from the viewer.
      const bend = (1 - u) ** 3 * sin(beat + 4 * u);
      const yaw = .32 * sin(wave + seed);
      return body((u - .5) * cos(yaw) + .091 * bend * (bend + yaw),
                  (v - .5) * crop[3] / crop[2] + .055 * bend,
                  1.08 - .18 * v + .19 * bend);
    });
  }
}

export function createScene(renderer: Renderer, images: Images) {
  const plankton = new Float32Array(260 * 5);
  return (width: number, height: number, t: number) => {
    const unit = min(height, width * 1.16);
    const portrait = width < height;
    const view = min(1, width / height * .62);

    function track(start: number, speed: number, margin: number) {
      return wrap(start * width + t * speed * unit + margin * unit, width + 2 * margin * unit) - margin * unit;
    }
    const rayX = track(.57, -.042, .26);
    const raySize = unit * .295;
    renderer.frame(width, height, t, rayX + .08 * raySize, height * .773 + .29 * raySize, raySize);
    renderer.mesh(images.reef, [.30 * (1 - view), 0, view, 1], -1, 1, 1, (u, v) => [width * u, height * v, 1]);
    const school = (group: School) => drawSchool(renderer, images.fish, group, t, width, height, unit);
    school(schools.sunlit);
    drawRay(renderer, images.manta, t, track(.735, -.035, .33),
      height * .255 - unit * .025 * sin(.36 * t), unit * .47, false);
    school(schools.distant);
    drawRay(renderer, images.stingray, t, rayX,
      height * .773 + unit * .026 * sin(.61 * t), raySize, true);
    school(schools.leftReef);
    school(schools.rightReef);
    drawTurtle(renderer, images.turtle, t, track(portrait ? .36 : .34, .049, .28) + unit * .009 * sin(1.42 * t),
      height * .408 + unit * .029 * sin(t * .32), unit * .47);
    school(schools.tangs);
    school(schools.butterflies);

    for (let i = 0; i < plankton.length; i += 5) {
      const depth = .5 + .5 * sin(i * 37.2);
      plankton[i] = wrap(width * sin(i * 43) + unit * (.018 * sin(i + t * .4) + .006 * t * depth), width);
      plankton[i + 1] = wrap(height * cos(i * 7) - unit * t * (.004 + depth * .012), height);
      plankton[i + 2] = (1.5 + depth ** 5 * 5) * min(1, unit / 700);
      plankton[i + 4] = .18 + .12 * sin(i + t * .7);
    }
    renderer.particles(plankton);
  };
}
