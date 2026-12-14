export type Vec = [number, number, number];
// These IDs also select the deformation and lighting in the 3D shaders.
export enum Part {
  Solid, Surface, ForeFlipper, HindFlipper, Manta, Stingray, Fish, Water, Plankton
}

const { cos, sin, PI } = Math;

export function mix(a: Vec, b: Vec, t: number): Vec {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// Positions, sRGB colors and the animated part index are interleaved for WebGL.
export class Mesh {
  vertices: number[] = [];
  part = Part.Solid;

  point(p: Vec, color: number) {
    this.vertices.push(...p, (color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, this.part);
  }

  tri(a: Vec, b: Vec, c: Vec, color: number) {
    this.point(a, color);
    this.point(b, color);
    this.point(c, color);
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, color: number) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  // Join two closed cross sections.
  join(a: Vec[], b: Vec[], color: number) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      this.quad(a[i], a[j], b[j], b[i], color);
    }
  }

  oval([x, y, z]: Vec, [rx, ry, rz]: Vec, color: number, sides = 8, rings = 4) {
    let previous: Vec[] = [];
    for (let i = 0; i <= rings; i++) {
      const angle = (i / rings - .5) * PI;
      const row: Vec[] = [];
      for (let j = 0; j < sides; j++) {
        const theta = 2 * PI * (j + (i % 2) * .4) / sides;
        row.push([x + rx * cos(angle) * cos(theta), y + ry * sin(angle), z + rz * cos(angle) * sin(theta)]);
      }
      if (i) this.join(previous, row, color);
      previous = row;
    }
  }

  branch(a: Vec, b: Vec, base: number, tip: number, color: number, sides = 5) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const yaw = Math.atan2(dz, dx);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    const ring = (center: Vec, radius: number) => {
      const points: Vec[] = [];
      for (let i = 0; i < sides; i++) {
        const u = radius * cos(i * 2 * PI / sides);
        const v = radius * sin(i * 2 * PI / sides);
        points.push([center[0] - u * sin(yaw) - v * cos(yaw) * sin(pitch),
          center[1] + v * cos(pitch), center[2] + u * cos(yaw) - v * sin(yaw) * sin(pitch)]);
      }
      return points;
    };
    const end = ring(b, tip);
    this.join(ring(a, base), end, color);
    if (tip) end.forEach((p, i) => this.tri(p, end[(i + 1) % sides], b, color));
  }
}
