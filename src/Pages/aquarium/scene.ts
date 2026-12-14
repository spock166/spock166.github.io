import { swim } from './swimming';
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
export function createScene(renderer: Renderer, images: Images) {
  const plankton = new Float32Array(260 * 5);
  return (width: number, height: number, t: number) => {
    const unit = min(height, width * 1.16);
    const view = min(1, width / height * .62);

    swim(width, height, t, {
      frame(rayX, raySize, rayBaseline) {
        renderer.frame(width, height, t, rayX + .08 * raySize, rayBaseline + .29 * raySize, raySize);
        renderer.mesh(images.reef, [.30 * (1 - view), 0, view, 1], -1, 1, 1, (u, v) => [width * u, height * v, 1]);
      },
      turtle: (x, y, size) => drawTurtle(renderer, images.turtle, t, x, y, size),
      ray: (x, y, size, spotted) => drawRay(renderer, spotted ? images.stingray : images.manta, t, x, y, size, spotted),
      fish(species, x, y, size, angle, direction, beat, yaw, haze) {
        const crop = crops[species];
        const body = pose(x, y, size, angle, direction);
        renderer.mesh(images.fish, crop, haze, 9, 1, (u, v) => {
          // A traveling bend down the spine swings the tail away from the viewer.
          const bend = (1 - u) ** 3 * sin(beat + 4 * u);
          return body((u - .5) * cos(yaw) + .091 * bend * (bend + yaw),
                      (v - .5) * crop[3] / crop[2] + .055 * bend,
                      1.08 - .18 * v + .19 * bend);
        });
      },
    });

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
