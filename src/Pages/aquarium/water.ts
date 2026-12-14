// Positions are in CSS pixels. Use the same light field for the reef and swimmers.
export const vertex = `#version 300 es
in vec2 position;
in vec2 uv;
in float shade;
uniform vec2 viewport;
uniform float scale;
out vec2 screen;
out vec2 tex;
out float light;
void main() {
  screen = position / viewport;
  gl_Position = vec4(screen * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  gl_PointSize = uv.x * scale;
  tex = uv;
  light = shade;
}`;

export const fragment = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform float time;
uniform float haze;
uniform vec3 shadow;
uniform vec2 viewport;
in vec2 screen;
in vec2 tex;
in float light;
out vec4 color;

// Two intersecting wave trains focus moving bands of light onto the seabed.
float caustic(vec2 p) {
  vec2 q = p + .62 * sin(p.yx * 1.45 + vec2(time * .61, -time * .74));
  float crest = sin(q.x + time * .41) + sin(q.y - time * .37);
  return 1. / (1. + 32. * crest * crest);
}

void main() {
  if (haze < -1.) {
    float r = length(gl_PointCoord - .5);
    color = vec4(.78, .98, 1., 1.) * light * (1. - smoothstep(.04, .5, r));
    return;
  }

  vec2 p = screen * viewport / viewport.y;
  float t = time;
  if (haze < 0.) {
    // Refraction is strongest at the surface and decays rapidly with depth.
    float surface = 1. - smoothstep(.0, .23, tex.y);
    vec2 wave = sin(tex.yx * vec2(195., 63.) + t * 1.24 +
                    sin(tex * vec2(88., 152.) - t * .92));
    vec2 ripple = sin(tex.yx * vec2(340., 121.) - t * 1.72 + wave);
    vec2 offset = (wave + ripple * .53) * vec2(.004, .0027) * surface;
    vec3 reef = texture(picture, tex + offset).rgb;

    float angle = (tex.x - .275) / (.26 + tex.y);
    float shafts = sin(22. * angle + .45 * t + sin(angle * 8. + .27 * t))
                 + .6 * sin(63. * angle - .6 * t) + .35 * sin(140. * angle + .8 * t);
    float glow = max(0., shafts) * .055 / (1. + angle * angle * 4.);
    reef += vec3(.58, .93, 1.) * glow * (1. - tex.y);
    float floorLight = smoothstep(.56, .88, tex.y) * caustic(p * vec2(29., 67.));
    reef *= .97 + .15 * floorLight;
    // A soft shadow anchors the low-swimming stingray to the sand.
    vec2 delta = (screen * viewport - shadow.xy) / shadow.z * vec2(2.1, 5.);
    reef *= 1. - .31 * (1. - smoothstep(.0, 1., dot(delta, delta)));
    color = vec4(reef, 1.);
  } else {
    vec4 skin = texture(picture, tex);
    float shimmer = caustic(p * vec2(28., 45.));
    vec3 lit = skin.rgb * vec3(.94, 1., 1.04) * light * (1. + .13 * shimmer);
    // Red light is absorbed first. Distant animals blend into the blue water.
    vec3 water = mix(vec3(.0, .58, .77), vec3(.005, .21, .52), smoothstep(.1, .67, screen.y));
    vec3 depth = min(vec3(1.), vec3(1.23, .98, .86) * haze);
    color = vec4(mix(lit, water * skin.a, depth), skin.a);
  }
}`;
