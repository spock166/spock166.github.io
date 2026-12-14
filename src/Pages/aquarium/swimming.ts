const { sin, cos, min } = Math;
const wrap = (x: number, span: number) => x - span * Math.floor(x / span);

// Both views use the same tracks in CSS pixels, emitted from back to front.
export interface Swimmers {
  frame(rayX: number, raySize: number, rayBaseline: number, swimmerCount: number): void;
  turtle(x: number, y: number, size: number): void;
  ray(x: number, y: number, size: number, spotted: boolean): void;
  fish(species: Species, x: number, y: number, size: number, angle: number,
       direction: number, beat: number, yaw: number, haze: number): void;
}

export type Species = 'butterfly' | 'tang' | 'anthias' | 'fusilier';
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
  tangs: { species: 'tang', x: .236, y: .745, speed: .056, size: .115, count: 3, haze: .08 },
  butterflies: { species: 'butterfly', x: .764, y: .605, speed: -.031, size: .136, count: 3, haze: .045 },
} as const;

function members(school: School, portrait: boolean) {
  return portrait ? Math.ceil(school.count * .6) : school.count;
}

// Ease into a passing maneuver before the silhouettes meet, then ease back out.
function proximity(dx: number, distance: number) {
  const u = Math.min(1, Math.abs(dx) / distance);
  return 1 - u * u * (3 - 2 * u);
}

type Steer = (x: number, y: number) => number;

function drawSchool(draw: Swimmers, school: School, t: number, width: number, height: number, unit: number,
                    steer?: Steer) {
  const { species, x, y, speed, size, count, haze } = school;
  const direction = Math.sign(speed);
  const length = size * unit;
  const margin = length * .65;
  const rhythm = t * .65 + x * 21;
  const center = x * width + unit * speed * (t + .31 * sin(rhythm));
  const population = members(school, width < height);

  for (let i = 0; i < population; i++) {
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
    draw.fish(species, px, steer ? steer(px, py) : py, length * (.91 + .11 * sin(seed)), .14 * cos(wave) + .09 * cos(seed + t),
      direction, beat, .32 * sin(wave + seed), haze + .045 * cos(seed));
  }
}

export function swim(width: number, height: number, t: number, draw: Swimmers) {
  const unit = min(height, width * 1.16);
  const portrait = width < height;

  function track(start: number, speed: number, margin: number) {
    return wrap(start * width + t * speed * unit + margin * unit, width + 2 * margin * unit) - margin * unit;
  }
  const rayX = track(.57, -.042, .26);
  const raySize = unit * .295;
  const mantaX = track(.735, -.035, .33);
  const turtleX = track(portrait ? .36 : .34, .049, .28) + unit * .009 * sin(1.42 * t);
  // Fade steering at the edges so a swimmer wrapping around cannot move its neighbors abruptly.
  const visible = (x: number) => proximity(Math.max(0, -x, x - width), .26 * unit);
  const pass = proximity(turtleX - mantaX, .64 * unit) * visible(mantaX);
  const turtleY = height * .408 + unit * (.029 * sin(t * .32) + .078 * pass);
  const rayBaseline = height * .773 + .049 * unit;
  const school = (group: School, steer?: Steer) => drawSchool(draw, group, t, width, height, unit, steer);
  const swimmerCount = Object.values(schools).reduce((sum, group) => sum + members(group, portrait), 3);
  draw.frame(rayX, raySize, rayBaseline, swimmerCount);
  school(schools.sunlit);
  draw.ray(mantaX,
    height * .255 - unit * .025 * sin(.36 * t), unit * .47, false);
  school(schools.distant);
  draw.ray(rayX,
    rayBaseline + unit * .026 * sin(.61 * t), raySize, true);
  school(schools.leftReef);
  school(schools.rightReef);
  draw.turtle(turtleX, turtleY, unit * .47);
  school(schools.tangs, (x, y) => {
    const rise = Math.max(0, y - (rayBaseline - .135 * unit));
    return y - rise * proximity(x - rayX, .47 * unit) * visible(rayX);
  });
  school(schools.butterflies, (x, y) => {
    const dive = Math.max(0, turtleY + .163 * unit - y);
    return y + dive * proximity(x - turtleX - .145 * unit, .49 * unit) * visible(turtleX);
  });
}
