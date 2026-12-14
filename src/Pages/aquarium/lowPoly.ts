import { Mesh, Part } from './geometry';
import { fish, ray, turtle } from './animals';
import { reef } from './reef';
import { createProgram } from './renderer';
import { swim } from './swimming';

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 pigment;
layout(location=2) in float part;
uniform vec4 placement;
uniform vec3 rotation;
uniform float time, beat, aspect, pixelScale;
out vec3 point, base, local;
flat out int kind;

mat2 turn(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}

void main() {
  vec3 p = position;
  kind = int(part);
  base = pigment;
  local = position;
  if (kind == ${Part.Surface}) {
    p.y += .093 * sin(p.x * 2.2 + time) + .085 * sin(p.z * 4.2 - time * 1.34);
  } else if (kind == ${Part.ForeFlipper} || kind == ${Part.HindFlipper}) {
    // Rotate the flippers around the shoulder and let the tips trail the stroke.
    float side = sign(p.z);
    vec3 joint = kind == ${Part.ForeFlipper} ? vec3(.76,-.135,.55*side) : vec3(-1.,-.135,.4*side);
    float phase = beat - abs(p.z - joint.z) * .36;
    p -= joint;
    p.yz = turn(side * (kind == ${Part.ForeFlipper} ? .59 : .15) * sin(phase)) * p.yz;
    p.xz = turn(side * (kind == ${Part.ForeFlipper} ? .22 - .56*cos(phase) : .08*sin(phase))) * p.xz;
    p += joint;
  } else if (kind == ${Part.Manta} || kind == ${Part.Stingray}) {
    float span = abs(p.z);
    float angle = kind == ${Part.Manta} ? .29 * span * sin(beat - span * .72 + p.x * .4)
                            : .31 * span * sin(beat + 5. * p.x);
    p.yz = turn(sign(p.z)*angle) * p.yz;
    p.z += .11 * max(0., -p.x - .72) * sin(beat + p.x*2.);
  } else if (kind == ${Part.Fish}) {
    float bend = smoothstep(.0,.56,-p.x);
    p.xz = turn(bend * .42 * sin(beat + p.x*3.)) * p.xz;
  } else if (kind == ${Part.Plankton}) {
    p.y = (fract(p.y + time * .012 * pigment.r) - .5) * -p.z;
    p.x = (p.x * aspect - .017 * sin(time + p.y)) * -p.z;
    gl_PointSize = pixelScale * (1.5 + 3. * pigment.r);
  }
  // Apply a slow lateral camera drift to the reef, strongest near the glass.
  if (kind == ${Part.Solid} && p.z < -5.) p.x += .12 * sin(time * .24);
  p.yz = turn(rotation.x) * p.yz;
  p.xz = turn(rotation.y) * p.xz;
  p.xy = turn(rotation.z) * p.xy;
  point = p * placement.w + placement.xyz;
  float depth = -point.z;
  gl_Position = vec4(2. * point.x / aspect, 2. * point.y, depth - 2., depth);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 point, base, local;
flat in int kind;
uniform float time, aspect;
uniform vec3 shadow;
out vec4 color;

void main() {
  if (kind == ${Part.Plankton}) {
    float r = distance(gl_PointCoord, vec2(.5));
    color = vec4(.79,1.,1.,.46 * (1. - smoothstep(.09,.5,r)));
    return;
  }
  float d = -point.z;
  vec2 uv = point.xy / d;
  vec2 sun = vec2(-.21 * min(aspect,1.8), .55);
  float radius = length(uv - sun);
  float glow = exp(-radius * 3.8);
  float slope = (uv.x - sun.x) / (.78 - uv.y);
  float beams = sin(19.*slope + .39*time) + .6*sin(37.*slope - .52*time)
              + .42*sin(77.*slope + .32*time + sin(slope*4.));
  vec3 water = mix(vec3(.014,.105,.31), vec3(.01,.725,.83), smoothstep(-.49,.53,uv.y));
  water += glow * vec3(.42,.57,.53);
  vec3 lit = water;
  if (kind != ${Part.Water}) {
    // Flat normals are derived after animation so bent fins catch the light.
    vec3 n = normalize(cross(dFdx(point), dFdy(point)));
    vec3 light = normalize(vec3(-.44,.84,.31));
    float diffuse = max(dot(n,light),0.);
    float edge = 1. - max(0.,dot(n, normalize(-point)));
    float facing = .4 + .6 * n.y;
    vec2 q = point.xz * 2.4 + point.y;
    q += sin(q.yx * .81 + time * vec2(.6,-.53));
    float crest = sin(q.x - time*.54) + sin(q.y + time*.72);
    float caustic = 1. / (1. + 24. * crest * crest);
    vec3 albedo = base;
    if (kind == ${Part.Stingray} && local.y > .004) {
      // Spots stay on the flexing disc, including near the thin trailing edge.
      vec2 cell = local.xz * vec2(5., 5.8);
      cell.x += .5 * mod(floor(cell.y), 2.);
      float spot = length(fract(cell) - .5);
      if (spot < .225 && length(local.xz) < .66) albedo = vec3(.04,.79,1.);
    }
    if (kind == ${Part.Manta} && local.y > 0.) {
      float stripe = abs(local.z) + .53 * local.x;
      if (stripe > .55 && stripe < .68 && local.x > -.1) albedo = vec3(.81,.94,.96);
    }
    lit = albedo * (vec3(.49,.58,.71) + diffuse * vec3(.64,.59,.51) + .17 * facing);
    lit += (edge * edge * (.065 + .11 * facing) + .14 * caustic * diffuse) * vec3(.52,.97,1.);
    if (kind == ${Part.Surface}) {
      float reflection = .5 + .5*sin(8.*n.x + 7.*n.z);
      lit = mix(vec3(.02,.58,.78), vec3(.43,.98,.99), reflection);
      lit += vec3(1.,.94,.77) * (glow * glow * 1.7 + .39 * pow(reflection,8.));
      lit = mix(water, lit, smoothstep(.29,.48,uv.y));
    } else {
      if (point.y < -3.6) {
        vec2 delta = (uv - shadow.xy) / shadow.z * vec2(2.1, 5.);
        lit *= 1. - .42 * (1. - smoothstep(.0,1.,dot(delta,delta)));
      }
      float fog = 1. - exp(-max(0.,d - 7.8) * (.08 + .1 * smoothstep(11.,19.,d)));
      lit = mix(lit, water, fog);
    }
  }
  lit += vec3(.59,.97,1.) * max(0.,beams + .18) * (.077 + glow*.087) *
         (1. - smoothstep(.0,1.2,abs(slope))) * smoothstep(5.,19.,d);
  lit *= 1. - .19 * smoothstep(.25,.68,length(vec2(uv.x/aspect,uv.y)));
  color = vec4(lit,1.);
}`;

export function createLowPoly(gl: WebGL2RenderingContext) {
  const program = createProgram(gl, vertex, fragment);
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  const uniforms = (name: string) => gl.getUniformLocation(program, name);
  const placement = uniforms('placement'), rotation = uniforms('rotation'), beat = uniforms('beat');
  const time = uniforms('time'), aspect = uniforms('aspect'), shadow = uniforms('shadow'), pixelScale = uniforms('pixelScale');

  const buffers: WebGLBuffer[] = [];
  const arrays: WebGLVertexArrayObject[] = [];
  function upload(mesh?: Mesh, primitive: number = gl.TRIANGLES) {
    const vao = gl.createVertexArray()!;
    const buffer = gl.createBuffer()!;
    arrays.push(vao);
    buffers.push(buffer);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12);
    }
    let count = 0;
    const set = (geometry: Mesh) => {
      count = geometry.vertices.length / 7;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geometry.vertices), gl.STATIC_DRAW);
    };
    if (mesh) set(mesh);
    return {
      set,
      draw(x = 0, y = 0, z = 0, scale = 1, bank = 0, yaw = 0, pitch = 0, stroke = 0) {
        gl.bindVertexArray(vao);
        gl.uniform4f(placement, x, y, z, scale);
        gl.uniform3f(rotation, bank, yaw, pitch);
        gl.uniform1f(beat, stroke);
        gl.drawArrays(primitive, 0, count);
      },
    };
  }

  const terrain = upload();
  const green = upload(turtle()), manta = upload(ray(false)), stingray = upload(ray(true));
  const schools = {
    butterfly: upload(fish('butterfly')), tang: upload(fish('tang')),
    anthias: upload(fish('anthias')), fusilier: upload(fish('fusilier')),
  };
  const particles = new Mesh();
  particles.part = Part.Plankton;
  for (let i = 0; i < 250; i++) {
    particles.point([.5 * Math.sin(13 * i), Math.cos(74 * i), -8 + 3 * Math.sin(i)], (i * 1234567) & 0xffffff);
  }
  const dust = upload(particles, gl.POINTS);
  let lastAspect = 0;
  return {
    draw(width: number, height: number, t: number) {
      const ratio = width / height;
      if (Math.abs(ratio - lastAspect) > .01) {
        terrain.set(reef(ratio));
        lastAspect = ratio;
      }
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(aspect, ratio);
      gl.uniform1f(time, t);
      gl.uniform1f(pixelScale, gl.drawingBufferWidth / width);
      const { sin, cos, PI } = Math;
      // Reserve a depth interval per swimmer. The depth test still resolves fins
      // against the body, but neighboring animals cannot cut into one another.
      const reefStart = .65;
      let interval = 0;
      let far = reefStart;
      const place = (x: number, y: number, size: number, d: number): [number, number, number, number] => {
        gl.depthRange(Math.max(0, far - interval), far);
        far -= interval;
        return [(x - width/2) * d / height, (.5 - y/height) * d, -d, size * d / height];
      };
      swim(width, height, t, {
        frame(rayX, raySize, rayBaseline, swimmerCount) {
          interval = reefStart / swimmerCount;
          gl.uniform3f(shadow, (rayX - width/2 + raySize*.1)/height, .5 - (rayBaseline + .28*raySize)/height, raySize/height);
        },
        turtle(x, y, size) {
          const phase = 1.42*t + .2*sin(1.42*t) + .6;
          green.draw(...place(x, y - size*.02*sin(phase), size/3.57, 8 + .53*sin(.4*t)),
            .43 + .08*cos(.56*t), .28 + .16*sin(.39*t), .06*cos(.32*t), phase);
        },
        ray(x, y, size, spotted) {
          if (spotted) {
            stingray.draw(...place(x, y, size/2.6, 10), -.35 + .08*sin(.6*t), PI - .26, -.05, 3*t);
          } else {
            manta.draw(...place(x, y + size * .042, size/3.73, 8.63 + .19*cos(.4*t)),
              -.97 + .1*sin(.41*t), PI - .55 - .18*sin(.42*t), .03, t*1.36);
          }
        },
        fish(species, x, y, size, angle, direction, phase, yaw, haze) {
          const depth = 6.7 + haze * 18 + sin(x/width*6);
          schools[species].draw(...place(x, y, size, depth), .095*sin(phase*.4),
            (direction < 0 ? PI : 0) + yaw, -angle * direction, phase);
        },
      });
      gl.depthRange(reefStart, 1);
      terrain.draw();
      gl.depthRange(0, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      dust.draw();
      gl.disable(gl.BLEND);
    },
    dispose() {
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      arrays.forEach(vao => gl.deleteVertexArray(vao));
      buffers.forEach(buffer => gl.deleteBuffer(buffer));
      gl.deleteProgram(program);
    },
  };
}
