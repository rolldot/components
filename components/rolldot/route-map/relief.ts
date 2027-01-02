/**
 * Draws the block. The light that falls on the map does not change during a scene, so it is worked out
 * once and kept in a picture: how much of the lamp a place sees, what light the walls throw back, and how
 * high the shadow of the terrain reaches. Every frame then only adds the cord, the pins and the plates.
 * Their soft shadows are computed as the share of the lamp they cover, without chance and so without grain.
 */
import type { Pose, Strings, View } from "./film";
import { CORD, type Layout, PIN, PITCH, PLATE, REEL } from "./layout";
import type { P2, Steps } from "./map";
import { cross, eyeOf, type P3 } from "./view";

/* --------------------------------------------------------------------- look */

export type Look = {
  /** Reflected share of the light, from 0 to 1. */
  land: number;
  sea: number;
  plate: number;
  ink: number;
  steel: number;
  /** Light of the room, and what stands behind the block. */
  room: number;
  back: number;
  lamp: number;
  /** Cosines of the cone of the lamp: from here on dark, up to here full. */
  cone: readonly [number, number];
  accent: P3;
};

const LAMP = {
  at: [-3.9, 2.9, 2.75],
  u: [0.2, 0.27, 0],
  v: [0.17, -0.13, 0.28],
  on: [0.34, -0.2, 0],
} as const satisfies Record<string, P3>;

/** The lamp walks around the block with the camera. */
const lampOf = (sun: number) => {
  const [c, s] = [Math.cos(sun), Math.sin(sun)];
  const by = ([x, y, z]: P3): P3 => [c * x - s * y, s * x + c * y, z];
  return { at: by(LAMP.at), u: by(LAMP.u), v: by(LAMP.v), on: by(LAMP.on) };
};

const MAX = { pins: 8, rods: 12, plates: 8 };

/* ------------------------------------------------------------------ shaders */

const VERTEX = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float PI = 3.14159265;
const float INF = 1e9;
uniform sampler2D tGround;
uniform vec2 uHalf;
uniform vec4 uBlock;
uniform vec3 lPos, lU, lV, lOn;
uniform vec2 lCone;
uniform float lGain;
uniform vec2 uTone; // how bright land and sea are

float hash(vec2 p) { uvec2 q = uvec2(ivec2(floor(p)) + 32768); uint h = q.x * 1597334677u ^ q.y * 3812015801u; h = (h ^ (h >> 15u)) * 2246822519u; h ^= h >> 13u; return float(h & 0xffffffu) / 16777216.; }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void basis(vec3 n, out vec3 a, out vec3 b) { float s = n.z >= 0. ? 1. : -1.; float k = -1. / (s + n.z); float m = n.x * n.y * k; a = vec3(1. + s * n.x * n.x * k, s * m, -s * n.x); b = vec3(m, s + n.y * n.y * k, -n.y); }

// The terraces: how far from the coast each step lies, and how deep it is.
const int STEPS = 10;
const float ED[STEPS] = float[STEPS](0., .042, .105, .195, .32, .48, .69, .95, 1.27, 1.65);
const float EH[STEPS + 1] = float[STEPS + 1](0., -.045, -.075, -.105, -.133, -.158, -.18, -.2, -.218, -.234, -.248);
const float FLOOR = -.62;
vec2 ground(vec2 p) { return texture(tGround, p / uHalf * .5 + .5).rg; }
float coast(vec2 p) { return texture(tGround, p / uHalf * .5 + .5).r; }
// Distance to the rim of the block, positive on it.
float rim(vec2 p) { vec2 a = min(p - uBlock.xy, uBlock.zw - p); return min(a.x, a.y); }
float level(float d) { if (d > 0.) return 0.; for (int i = 1; i < STEPS; i++) if (-d < ED[i]) return EH[i]; return EH[STEPS]; }
float edge(float d) { float m = INF; for (int i = 0; i < STEPS; i++) m = min(m, abs(d + ED[i])); return m; }
float top(vec2 p) { return rim(p) < 0. ? FLOOR : level(coast(p)); }
// Direction to the coast. \`sure\` is low where two coasts are equally far and the direction flips.
float sure = 1.;
vec2 slope(vec2 p) { float e = uHalf.x / 1000.; vec2 g = vec2(coast(p + vec2(e, 0)) - coast(p - vec2(e, 0)), coast(p + vec2(0, e)) - coast(p - vec2(0, e))); float l = length(g); sure = smoothstep(.75, .97, l / (2. * e)); return g / max(l, 1e-6); }

// Follows a ray to the block. Exact on the terraces, stepped by the distance to the next wall.
bool block(vec3 ro, vec3 rd, float tMax, out float t, out bool wall) {
  t = 0.; wall = false;
  if (ro.z > 0.) { if (rd.z >= 0.) return false; t = ro.z / -rd.z; }
  float lxy = max(length(rd.xy), 1e-5), last = t;
  for (int i = 0; i < 80; i++) {
    vec3 p = ro + rd * t;
    if (t > tMax || p.z > 1e-3) return false;
    float r = rim(p.xy), d = coast(p.xy), h = r < 0. ? FLOOR : level(d);
    if (p.z < h - 3e-5) {
      float a = last, b = t;
      for (int k = 0; k < 7; k++) { float m = .5 * (a + b); vec3 q = ro + rd * m; if (q.z < top(q.xy) - 3e-5) b = m; else a = m; }
      t = a; wall = true; return true;
    }
    float down = rd.z < 0. ? (p.z - h) / -rd.z : INF;
    float e = r < 0. ? -r : min(edge(d), r);
    float s = max(e * .98, 6e-4) / lxy;
    if (down < s) { t += down; return t < tMax; }
    last = t; t += s;
  }
  return false;
}
// Light of the lamp on a surface that faces it, over pi.
float lampOn(vec3 p, out vec3 l, out float dist) {
  l = lPos - p; dist = length(l); l /= dist;
  vec3 c = cross(lU, lV);
  float a = 4. * length(c) * .80;
  float cone = smoothstep(lCone.x, lCone.y, dot(-l, normalize(lOn - lPos)));
  return lGain * a * abs(dot(normalize(c), l)) * cone / (dist * dist) / PI;
}
`;

/** One point of the lamp per draw: does it reach the top, and how high does the shadow stand here? */
const DIRECT = `${COMMON}
uniform vec2 uSize; uniform vec2 uAt; uniform float uShare; out vec4 o;
void main() {
  vec2 p = (gl_FragCoord.xy / uSize * 2. - 1.) * uHalf;
  vec3 q = lPos + lU * uAt.x + lV * uAt.y;
  float z = top(p);
  vec3 l = q - vec3(p, z);
  vec2 dir = l.xy / length(l.xy);
  float rise = l.z / length(l.xy);
  float high = -.7, s = 0.;
  float reach = -EH[STEPS] / rise;
  for (int i = 0; i < 90; i++) {
    vec2 a = p + dir * s;
    float r = rim(a);
    float d = coast(a), h = r < 0. ? FLOOR : level(d);
    if (s > .0022) high = max(high, h - s * rise);
    if (s > reach || -s * rise < high) break;
    s += max((r < 0. ? -r : min(edge(d), r)) * .99, .0011) + 4e-4;
  }
  float seen = smoothstep(z + 7e-4, z - 7e-4, high);
  o = vec4(seen, high, high * high, 1.) * uShare;
}`;

/** Light from the walls and the ground around. Run twice, the second time with the first result in it. */
const STRAY = `${COMMON}
uniform sampler2D tDirect, tStray; uniform vec2 uSize; uniform int uRound; out vec4 o;
const int N = 32;
void main() {
  vec2 p = (gl_FragCoord.xy / uSize * 2. - 1.) * uHalf;
  float z = top(p), sum = 0.;
  vec2 spin = vec2(hash(gl_FragCoord.xy), hash(gl_FragCoord.yx + 71.));
  for (int i = 0; i < N; i++) {
    float k = float(uRound * N + i) + .5;
    vec2 u = fract(spin + k * vec2(.7548776662, .5698402910));
    float r = sqrt(u.x), a = 2. * PI * u.y;
    vec3 rd = vec3(r * cos(a), r * sin(a), sqrt(max(1e-4, 1. - u.x)));
    float t; bool wall;
    vec3 ro = vec3(p, z + 2e-4);
    if (!block(ro, rd, 3., t, wall)) continue;
    vec3 q = ro + rd * t, l; float dist;
    float e = lampOn(q, l, dist);
    vec2 g = slope(q.xy), uv = (q.xy - g * .004) / uHalf * .5 + .5;
    vec4 b = texture(tDirect, uv);
    float d = coast(q.xy);
    float tone = d > -.003 && q.z > EH[1] + 1e-3 ? uTone.x : uTone.y;
    float lit = wall ? max(0., dot(vec3(-g, 0.), l)) * smoothstep(b.g, b.b, q.z) : l.z * b.r;
    sum += tone * (e * lit + texture(tStray, uv).r);
  }
  o = vec4(sum / float(N), 0., 0., 1.);
}`;

const RESOLVE = `${COMMON}
uniform sampler2D tSum, tStray; uniform vec2 uSize; uniform int uKind; out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  if (uKind == 0) {
    vec4 s = texture(tSum, uv);
    float m = s.g, v = sqrt(max(0., s.b - m * m));
    o = vec4(s.r, m - 1.6 * v - 4e-4, m + 1.6 * v + 4e-4, 1.);
  } else if (uKind == 1) {
    // Stray light is soft: a small blur takes out what is left of the pattern.
    vec2 px = 1. / vec2(textureSize(tStray, 0)); float sum = 0., w = 0.;
    for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { float g = exp(-float(i * i + j * j) * .22); sum += g * texture(tStray, uv + vec2(i, j) * px).r; w += g; }
    vec4 s = texture(tSum, uv);
    o = vec4(s.r, sum / w, s.g, s.b);
  } else {
    // What the ground sends up again, as the pins and the cord see it.
    vec2 p = (uv * 2. - 1.) * uHalf; vec3 l; float dist;
    float z = top(p), e = lampOn(vec3(p, z), l, dist); vec4 s = texture(tSum, uv);
    o = vec4((z > -1e-3 ? uTone.x : uTone.y) * (e * l.z * s.r + s.g), 0., 0., 1.);
  }
}`;

const SCENE = `${COMMON}
out vec4 outColor;
uniform sampler2D tLight, tGlow, tInk;
uniform vec2 uRes;
uniform int uPass, uPer, uAll;
uniform vec3 cPos, cX, cY, cZ;
uniform vec4 cLens; // half the picture at distance 1, radius of the lens, distance of the sharp plane, aspect
uniform int nPins, nRods, nEnds, nTags, nWires;
uniform vec4 uPins[${MAX.pins}];   // place, top, -
uniform vec4 uReels[${MAX.rods}];  // place, height of the first turn, angle it is wound
uniform float uTurn[${MAX.rods}];  // where the first turn begins
uniform int nReels;
uniform vec4 uFrom[${MAX.rods}];   // place, cord before it
uniform vec3 uTo[${MAX.rods}], uBow[${MAX.rods}];
// For each thin thing the plane through it and the lamp: what is far from that plane is not in its shadow.
uniform vec3 uPinN[${MAX.pins}], uRodN[${MAX.rods}], uEndN[2], uWireN[${MAX.plates}];
uniform vec3 uEndA[2], uEndB[2];
uniform vec3 uWireA[${MAX.plates}], uWireB[${MAX.plates}];
uniform vec3 uTagAt[${MAX.plates}], uTagX[${MAX.plates}], uTagY[${MAX.plates}];
uniform vec2 uTagHalf[${MAX.plates}];
uniform float uTagShade[${MAX.plates}];
uniform vec4 uTagInk[${MAX.plates}]; // corner and size in the ink picture
uniform float uInk; // ink picture: plate units of the whole range of distances
uniform vec3 uAccent;
uniform vec4 uStuff; // plate, ink, steel, stray light of the room
uniform float uBack;
const float PR = ${PIN.toFixed(5)}, CR = ${CORD.toFixed(5)}, RR = ${REEL.toFixed(6)}, PITCH = ${PITCH.toFixed(6)};
const float TT = ${PLATE.thick.toFixed(4)}, TR = .018, WR = .0032;
const float TAU = 6.2831853, LAY = 142.;

float ease(float v) { v = clamp(v * .5 + .5, 0., 1.); return v * v * (3. - 2. * v); }

/* ------------------------------------------------ shadows of the small things */

vec3 L; float LD; // to the middle of the lamp, for the point being lit
float rodShade(vec3 p, vec3 a, vec3 b, float r, float self) {
  vec3 u = b - a; float len = length(u); u /= max(len, 1e-6);
  vec3 q = p - a; float ul = dot(u, L), den = max(1. - ul * ul, 1e-4), qu = dot(q, u), ql = dot(q, L);
  float s = (ul * qu - ql) / den, y = (qu - ul * ql) / den;
  if (s <= self * r) return 0.;
  vec3 m = cross(u, L) / sqrt(den); float x = dot(q, m), f = s / LD;
  float w = max(f * (abs(dot(lU, m)) + abs(dot(lV, m))), 1e-5);
  if (abs(x) > r + w) return 0.;
  float wy = max((f * (abs(dot(lU, u)) + abs(dot(lV, u))) + r * abs(ul)) / den, 1e-5);
  float c = ease((x + r) / w) - ease((x - r) / w);
  c *= ease(y / wy) - ease((y - len) / wy);
  return c * (self > 0. ? smoothstep(r * self, r * (self + 1.5), s) : 1.);
}
float plateEdge(vec2 p, vec2 h) { vec2 q = abs(p) - h + TR; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - TR; }
float tagShade(vec3 p, int i) {
  vec3 far = cross(uTagAt[i] - p, L); if (dot(far, far) > dot(uTagHalf[i], uTagHalf[i]) * 1.1 + .02) return 0.;
  vec3 X = uTagX[i], Y = uTagY[i], n = cross(X, Y); float k = dot(L, n);
  if (abs(k) < 1e-3) return 0.;
  float s = dot(uTagAt[i] - p, n) / k;
  if (s <= 1e-4) return 0.;
  vec3 q = p + L * s - uTagAt[i]; vec2 h = uTagHalf[i], v = vec2(dot(q, X), dot(q, Y));
  float f = s / LD; vec3 a = lU - L * dot(lU, n) / k, b = lV - L * dot(lV, n) / k;
  float w = max(.5 * f * (abs(dot(a, X)) + abs(dot(b, X)) + abs(dot(a, Y)) + abs(dot(b, Y))), 1e-5);
  float d = plateEdge(v, h);
  return d > w ? 0. : 1. - ease(d / w);
}
// How much of the lamp is left. \`self\` keeps a round thing from shading itself, \`tint\` is the color the cord throws beside it.
float open(vec3 p, float self, out float tint) {
  float v = 1.; tint = 0.;
  for (int i = 0; i < nPins; i++) if (abs(dot(p.xy - uPins[i].xy, uPinN[i].xy)) < .06) v *= 1. - rodShade(p, vec3(uPins[i].xy, -.3), vec3(uPins[i].xy, uPins[i].z), PR, self);
  for (int i = 0; i < nReels; i++) {
    float turns = uReels[i].w / TAU; vec2 near = p.xy - uReels[i].xy; if (turns <= 0. || dot(near, near) > .12) continue;
    float lo = uReels[i].z - CR, hi = uReels[i].z + turns * PITCH + CR * .6;
    v *= 1. - rodShade(p, vec3(uReels[i].xy, lo), vec3(uReels[i].xy, hi), RR + CR * .9, self * .8);
    vec3 e = vec3(p.xy - uReels[i].xy, p.z - .5 * (lo + hi)); float dd = dot(e, e);
    tint += .5 * (hi - lo) * RR / (dd + .0012) * .5 * (1. - smoothstep(.05, .12, dd));
  }
  for (int i = 0; i < nRods; i++) {
    vec3 a = uFrom[i].xyz, b = uTo[i], u = b - a; float g = abs(dot(p - a, uRodN[i])); if (g > .13) continue; float k = clamp(dot(p - a, u) / max(dot(u, u), 1e-9), 0., 1.);
    vec3 off = uBow[i] * 4. * k * (1. - k);
    v *= 1. - rodShade(p, a + off, b + off, CR * .97, self);
    vec3 e = p - a - u * k - off; float dd = dot(e, e);
    tint += CR * abs(e.z) / max(dd, 1e-5) * .5 * (1. - smoothstep(.07, .13, g));
  }
  for (int i = 0; i < nEnds; i++) if (abs(dot(p - uEndA[i], uEndN[i])) < .04) v *= 1. - rodShade(p, uEndA[i], uEndB[i], CR * 1.04, self);
  for (int i = 0; i < nWires; i++) if (abs(dot(p - uWireA[i], uWireN[i])) < .03) v *= 1. - rodShade(p, uWireA[i], uWireB[i], WR, self);
  for (int i = 0; i < nTags; i++) v *= 1. - uTagShade[i] * tagShade(p, i);
  return v;
}

/* --------------------------------------------------------------- small things */

// Three strands laid around each other. \`q\` is the place across the cord, \`s\` the way along it.
float rope(vec2 q, float s, out vec2 strand) {
  float a = s * LAY; float c = cos(a), n = sin(a); q = mat2(c, n, -n, c) * q;
  float d = INF; strand = vec2(0);
  for (int i = 0; i < 3; i++) { float b = float(i) * 2.0943951; vec2 o = vec2(cos(b), sin(b)) * CR * .536; float e = length(q - o); if (e < d) { d = e; strand = (q - o) * mat2(c, n, -n, c); } }
  return d - CR * .478;
}
bool rod(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, out float t, out float along) {
  vec3 ba = b - a, oa = ro - a; float bb = dot(ba, ba), bd = dot(ba, rd), bo = dot(ba, oa);
  float A = bb - bd * bd, B = bb * dot(oa, rd) - bo * bd, C = bb * dot(oa, oa) - bo * bo - r * r * bb, q = B * B - A * C;
  t = INF; if (q < 0.) return false;
  t = (-B - sqrt(q)) / A; along = (bo + t * bd) / bb;
  return t > 0. && along > 0. && along < 1.;
}
// The steel end of the cord: a closed sleeve with a rounded rim and a groove where it is pressed on.
bool cap(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, out float t, out vec3 n) {
  float along; vec3 ax = normalize(b - a);
  if (rod(ro, rd, a, b, r, t, along)) {
    n = normalize(ro + rd * t - mix(a, b, along));
    n = normalize(n + ax * smoothstep(.9, 1., along) * .9 - ax * smoothstep(.12, .05, abs(along - .2)) * .5);
    return true;
  }
  float f = dot(rd, ax); if (f > -1e-4) return false;
  t = dot(b - ro, ax) / f; vec3 q = ro + rd * t - b; float d = length(q) / r;
  if (t < 0. || d > 1.) return false;
  n = normalize(ax + q / r * smoothstep(.62, 1., d) * 1.1);
  return true;
}
struct Skin { vec3 n; float twist; float deep; };
// The skin of a strand that faces \`n\` and runs along \`ax\`, \`r\` from the middle of the cord. Its threads run against the lay.
void threads(out Skin k, vec3 n, vec3 ax, float r, vec2 strand, float s, float px) {
  k.n = normalize(n - ax * dot(n, ax)); k.deep = smoothstep(CR * .42, CR * .86, r);
  float a = atan(strand.y, strand.x); float f = 1. - smoothstep(CR * .05, CR * .22, px);
  float w = sin(a * 9. - s * 420.);
  k.n = normalize(k.n + ax * w * .20 * f); k.twist = w * f;
}
bool line(vec3 ro, vec3 rd, int i, float far, out float t, out Skin k, float px0) {
  vec3 a = uFrom[i].xyz, b = uTo[i], bow = uBow[i]; float along = .5;
  vec3 ba = b - a; float len = length(ba); vec3 ax = ba / max(len, 1e-6);
  bool hit = false;
  for (int j = 0; j < 3; j++) { vec3 off = bow * 4. * along * (1. - along); hit = rod(ro, rd, a + off, b + off, CR, t, along); along = clamp(along, 0., 1.); }
  if (!hit || t > far) return false;
  vec3 e1 = normalize(cross(vec3(0, 0, 1), ax)), e2 = cross(ax, e1); vec2 strand; float s = 0., d = 0.; vec2 q;
  bool found = false;
  for (int j = 0; j < 14; j++) {
    vec3 p = ro + rd * t; along = dot(p - a, ba) / (len * len); vec3 c = a + ba * along + bow * 4. * along * (1. - along), m = p - c;
    q = vec2(dot(m, e1), dot(m, e2)); s = along * len + uFrom[i].w;
    d = rope(q, s, strand);
    if (d < CR * .012) { found = true; break; }
    if (length(q) > CR * 1.05 && j > 1) break;
    t += d * .92;
  }
  if (!found && length(q) > CR * .99) return false;
  // Around a strand, leaned over by its lay.
  vec3 across = e1 * q.x + e2 * q.y; vec2 o = normalize(strand);
  vec3 lay = cross(ax, across) * LAY; vec3 dir = normalize(ax + lay);
  threads(k, e1 * o.x + e2 * o.y, dir, length(q), strand, s, px0 * t);
  return true;
}
// The cord around a pin: a spiral that climbs by its own thickness.
bool reel(vec3 ro, vec3 rd, int i, float far, out float t, out Skin k, float px0) {
  float all = uReels[i].w; t = INF; if (all <= 0.) return false;
  vec3 o = ro - vec3(uReels[i].xy, 0.); float R = RR + CR, z0 = uReels[i].z - CR, z1 = uReels[i].z + all / TAU * PITCH + CR;
  float A = dot(rd.xy, rd.xy), B = dot(o.xy, rd.xy), C = dot(o.xy, o.xy) - R * R, q = B * B - A * C;
  if (q < 0.) return false;
  float s0 = (-B - sqrt(q)) / A, s1 = (-B + sqrt(q)) / A, za = (z0 - o.z) / rd.z, zb = (z1 - o.z) / rd.z;
  float s = max(max(s0, min(za, zb)), 0.), e = min(s1, max(za, zb)); if (s > e || s > far) return false;
  for (int j = 0; j < 44 && s < e; j++) {
    vec3 p = o + rd * s; float turn = mod(uTurn[i] - atan(p.y, p.x), TAU);
    float n = floor((p.z - uReels[i].z) / PITCH - turn / TAU + .5), best = INF; vec2 strand, bs, bq; float bw = 0.;
    float most = floor((all - turn) / TAU);
    for (int m = -1; m < 2; m++) {
      float w = clamp(n + float(m), 0., max(most, 0.)); float way = turn + w * TAU; if (way > all) continue;
      vec2 v = vec2(length(p.xy) - RR, p.z - uReels[i].z - way / TAU * PITCH); float d = rope(v, way * RR, strand); if (d < best) { best = d; bs = strand; bq = v; bw = way; }
    }
    if (best > 1.) { // Before the end of the cord: walk on to where it lies.
      s += CR * .5; continue; }
    if (best < CR * .014) {
      t = s; vec3 rad = vec3(p.xy / length(p.xy), 0.), ax = vec3(rad.y, -rad.x, 0.); vec2 v = normalize(bs);
      vec3 across = rad * bq.x + vec3(0, 0, 1) * bq.y, dir = normalize(ax + cross(ax, across) * LAY);
      threads(k, rad * v.x + vec3(0, 0, 1) * v.y, dir, length(bq), bs, bw * RR, px0 * t);
      k.deep *= smoothstep(-CR * 1.1, CR * .3, bq.x);
      return true;
    }
    s += best * .85;
  }
  return false;
}
// Turned steel with a rounded rim.
bool pin(vec3 ro, vec3 rd, vec3 c, out float t, out vec3 n) {
  vec2 o = ro.xy - c.xy; float a = dot(rd.xy, rd.xy), b = dot(o, rd.xy), k = dot(o, o) - PR * PR, q = b * b - a * k;
  t = INF; if (q < 0.) return false;
  const float B = PR * .28; q = sqrt(q); float s = (-b - q) / a, e = (-b + q) / a, z = ro.z + rd.z * s;
  if (z > c.z) { if (rd.z >= 0.) return false; s = (c.z - ro.z) / rd.z; }
  if (s < 0. || s > e || z < -.3) return false;
  for (int j = 0; j < 12; j++) {
    vec3 p = vec3(o, ro.z - c.z) + rd * s; float r = length(p.xy); vec2 v = vec2(r - PR + B, p.z + B), m = max(v, 0.);
    float d = length(m) + min(max(v.x, v.y), 0.) - B;
    if (d < 4e-6) { t = s; vec2 g = v.y < 0. ? vec2(1, 0) : v.x < 0. ? vec2(0, 1) : normalize(m); n = normalize(vec3(p.xy / max(r, 1e-6) * g.x, g.y)); return true; }
    s += d; if (s > e) return false;
  }
  return false;
}
bool tag(vec3 ro, vec3 rd, int i, out float t, out vec3 n, out vec2 uv) {
  vec3 o0 = ro - uTagAt[i], miss = cross(o0, rd); t = INF; if (dot(miss, miss) > dot(uTagHalf[i], uTagHalf[i]) * 1.02) return false;
  vec3 X = uTagX[i], Y = uTagY[i], Z = cross(X, Y);
  vec3 o = vec3(dot(o0, X), dot(o0, Y), dot(o0, Z)), d0 = vec3(dot(rd, X), dot(rd, Y), dot(rd, Z)); vec2 half2 = uTagHalf[i];
  vec3 inv = 1. / d0, h = vec3(half2, TT * .5), a = -inv * o, b = abs(inv) * h; float s = max(max(a.x - b.x, a.y - b.y), a.z - b.z), e = min(min(a.x + b.x, a.y + b.y), a.z + b.z);
  if (s > e || e < 0.) return false;
  s = max(s, 0.);
  for (int j = 0; j < 20 && s <= e + 1e-5; j++) { vec3 p = o + d0 * s; float d = plateEdge(p.xy, half2);
    if (d < 1e-4) { t = s; uv = p.xy; float up = abs(p.z) - (h.z - 2e-5);
      vec2 g = normalize(vec2(plateEdge(p.xy + vec2(1e-3, 0), half2) - plateEdge(p.xy - vec2(1e-3, 0), half2), plateEdge(p.xy + vec2(0, 1e-3), half2) - plateEdge(p.xy - vec2(0, 1e-3), half2)));
      vec3 m = up > 0. ? normalize(vec3(g * smoothstep(-.0045, 0., d) * 1.1, sign(p.z))) : vec3(g, 0.); n = X * m.x + Y * m.y + Z * m.z; return true; }
    s += max(d, 1e-4) / max(length(d0.xy), 1e-4); }
  return false;
}

/* ---------------------------------------------------------------------- light */

float glowAt(vec2 p, float lod) { return textureLod(tGlow, clamp(p / uHalf * .5 + .5, .002, .998), lod).r; }
// Diffuse, and a soft sheen where the surface is polished or painted.
vec3 lit(vec3 n, vec3 v, vec3 col, float rough, float gloss, float e, float vis) {
  float c = dot(n, L); if (c <= 0. || vis <= 0.) return vec3(0);
  vec3 h = normalize(L + v); float a2 = rough * rough; a2 *= a2; float nh = max(dot(n, h), 0.), nv = max(dot(n, v), .04);
  float D = a2 / pow(nh * nh * (a2 - 1.) + 1., 2.), F = gloss + (1. - gloss) * pow(1. - max(dot(h, v), 0.), 5.) * smoothstep(0., .1, gloss + .06), k = rough * rough * .5;
  float G = 1. / ((nv * (1. - k) + k) * (c * (1. - k) + k)) * .25;
  return e * c * vis * (col + D * F * G);
}
vec3 behind(vec3 rd) { return vec3(uBack) * (.55 + .45 * smoothstep(-.1, .5, rd.z)); }

// What a ray brings back, and in \`depth\` how far it went.
vec3 look(vec3 ro, vec3 rd, out float depth) {
  float t = INF, far = INF; int what = 0, which = 0; bool wall; vec3 n = vec3(0, 0, 1); vec2 uv = vec2(0); Skin skin = Skin(vec3(0, 0, 1), 0., 1.);
  if (block(ro, rd, INF, t, wall)) { far = t; what = 1; }
  // The small things stand on the block: a ray that never comes near them is spared the rest.
  float px0 = cLens.x * 2. / uRes.x;
  float u; vec3 m; vec2 w; Skin k; float al;
  for (int i = 0; i < nPins; i++) if (pin(ro, rd, uPins[i].xyz, u, m) && u < far) { far = u; what = 2; n = m; which = i; }
  for (int i = 0; i < nReels; i++) if (reel(ro, rd, i, far, u, k, px0) && u < far) { far = u; what = 3; skin = k; }
  for (int i = 0; i < nRods; i++) if (line(ro, rd, i, far, u, k, px0) && u < far) { far = u; what = 3; skin = k; }
  for (int i = 0; i < nEnds; i++) if (cap(ro, rd, uEndA[i], uEndB[i], CR * 1.04, u, m) && u < far) { far = u; what = 4; n = m; }
  for (int i = 0; i < nWires; i++) if (rod(ro, rd, uWireA[i], uWireB[i], WR, u, al) && u < far) { far = u; what = 4; n = normalize(ro + rd * u - mix(uWireA[i], uWireB[i], al)); }
  for (int i = 0; i < nTags; i++) if (tag(ro, rd, i, u, m, w) && u < far) { far = u; what = 5; n = m; uv = w; which = i; }
  depth = min(far, 60.) * dot(rd, cZ);
  if (what == 0) return behind(rd);
  vec3 p = ro + rd * far, v = -rd; float e = lampOn(p, L, LD), tint, px = px0 * far;
  if (what == 1) {
    float r = rim(p.xy);
    vec2 g0 = ground(p.xy); float d = g0.x; vec2 g = vec2(0);
    bool out2 = r < 1.5e-3 && (wall || r < 0.);
    bool land = !out2 && d > (wall ? -2e-3 : 0.) && (!wall || p.z > EH[1] + 1e-3);
    float fine = px < .0024 ? mix(noise(p.xy * 900.) * .5 + noise(p.xy * 260.) * .5, .5, smoothstep(.0012, .0024, px)) : .5;
    vec3 col = vec3(land ? uTone.x : uTone.y); vec4 b = texture(tLight, p.xy / uHalf * .5 + .5);
    float gloss, rough, vis, stray; float tilt = px / max(-rd.z, .15);
    if (out2) {
      // The side of the block, and the table it stands on.
      vec2 a = min(p.xy - uBlock.xy, uBlock.zw - p.xy); vec2 s = p.xy - .5 * (uBlock.xy + uBlock.zw);
      n = wall ? (a.x < a.y ? vec3(sign(s.x), 0, 0) : vec3(0, sign(s.y), 0)) : vec3(0, 0, 1);
      vec3 c = vec3(wall ? mix(uTone.y, uTone.x, .12) : uTone.y * .8);
      return lit(n, v, c, .6, .02, e, wall ? 1. : .35) + c * uStuff.w;
    }
    if (wall) {
      g = slope(p.xy);
      n = normalize(vec3(-g, smoothstep(-.006, 0., p.z - level(d + 1e-3)) * .9));
      vec4 q = texture(tLight, (p.xy - g * .0045) / uHalf * .5 + .5);
      vis = smoothstep(q.b, q.a, p.z); stray = q.g; gloss = .03; rough = .6;
      // The tool leaves fine rings on the wall.
      n = normalize(n + vec3(0, 0, .10 * sin(p.z * 1400.) * (1. - smoothstep(.0006, .002, px))));
    } else {
      float q0 = INF; for (int i = 0; i < STEPS; i++) { float q = d + ED[i]; if (q >= 0.) q0 = min(q0, q); }
      if (!land || q0 < .0048) g = slope(p.xy);
      // The rim of a terrace is broken by the cutter and catches the lamp.
      vec3 bump = vec3(-g * (1. - smoothstep(0., .0048, q0)) * 1.1, 0.);
      stray = b.g; vis = b.r;
      if (land) {
        // A face mill runs over the block in lanes and leaves arcs.
        const vec2 along = vec2(.866, -.5), side = vec2(.5, .866); const float W = .19, R = .135;
        float l = dot(p.xy, side) / W, id = floor(l), f = (l - id - .5) * W, dir = mod(id, 2.) * 2. - 1., root = sqrt(R * R - f * f);
        float arc = dot(p.xy, along) * dir + root; vec2 grad = normalize(along * dir - side * f / root);
        float wave = sin(arc / .0104 * TAU) + .5 * sin(arc / .0337 * TAU + id * 2.1);
        bump.xy += grad * wave * .031 * (1. - smoothstep(.003, .009, tilt));
        float seam = abs(f) - .5 * W; bump.xy += side * sign(f) * .10 * (1. - smoothstep(.0012, .0032, -seam));
        col *= .972 + .028 * hash(vec2(id, 7.)) * 2.;
        // Rivers are a shallow groove.
        const float RW = .0040;
        if (g0.y < RW * 1.5 && d > .004) {
          float ee = uHalf.x / 1000.; vec2 gr = vec2(ground(p.xy + vec2(ee, 0)).y - ground(p.xy - vec2(ee, 0)).y, ground(p.xy + vec2(0, ee)).y - ground(p.xy - vec2(0, ee)).y); gr /= max(length(gr), 1e-6);
          float x = g0.y / RW, in2 = 1. - smoothstep(.8, 1.15, x);
          bump.xy = mix(bump.xy, -gr * min(x, 1.) * .85, in2); col *= mix(1., .60, in2);
        }
      } else {
        // In the sea the tool follows the coast.
        bump.xy += g * sin(d / .0112 * TAU) * .05 * sure * (1. - smoothstep(.003, .009, tilt));
      }
      n = normalize(vec3(bump.xy, 1.));
      gloss = land ? .028 : .05; rough = land ? .52 : .42;
    }
    col *= land ? .94 + .1 * fine : .82 + .36 * fine;
    float s = open(p + n * 2e-4, 0., tint);
    vec3 c = lit(n, v, col, rough, gloss, e, vis * s);
    c += col * (stray * mix(.6, 1., s) + uStuff.w);
    // The cord is lit and throws its color on what is next to it.
    c += col * uAccent * tint * e * .11 * clamp(n.z + .3, 0., 1.);
    return c;
  }
  // Everything else stands in the shadow of the terrain only where that reaches up to it.
  vec4 b = texture(tLight, p.xy / uHalf * .5 + .5); float vis = smoothstep(b.b, b.a, p.z);
  if (what == 3) {
    float s = open(p, 1.5, tint) * vis; vec3 col = uAccent * vec3(1., .94, .9) * (.90 + .16 * skin.twist) * mix(.50, 1., skin.deep);
    vec3 c = lit(skin.n, v, col, .72, .010, e * mix(.55, 1., skin.deep), s);
    // Threads let a little light around the edge.
    c += col * e * s * .10 * smoothstep(-.5, .3, dot(skin.n, L));
    c += col * mix(.4, 1., skin.deep) * (glowAt(p.xy, 3.5) * (.62 - .38 * skin.n.z) * 1.7 + uStuff.w * (.5 + .5 * skin.n.z) * 1.5);
    return c;
  }
  if (what == 5) {
    float s = open(p + n * 1e-4, 0., tint) * vis; vec3 col = vec3(uStuff.x);
    if (dot(n, cross(uTagX[which], uTagY[which])) > .5) {
      vec2 h = uTagHalf[which]; vec4 k4 = uTagInk[which]; vec2 q = vec2(uv.x / h.x, -uv.y / h.y) * .5 + .5;
      float ink = (textureLod(tInk, k4.xy + q * k4.zw, 0.).r - .5) * uInk, wid = max(px * .62, 1e-5) / max(dot(n, v), .25);
      col = mix(col, vec3(uStuff.y), smoothstep(-wid, wid, ink));
    }
    return lit(n, v, col, .42, .03, e, s) + col * (glowAt(p.xy, 3.) * (.5 - .5 * n.z) + uStuff.w * 1.4) + col * uAccent * tint * e * .10 * max(n.z, 0.);
  }
  // Steel shows what is around it: the lit map below, the dark room above, the lamp.
  float s = open(p, 1.5, tint) * vis; vec3 r = reflect(rd, n); vec3 seen;
  if (r.z < -.02) { float far2 = min(max(p.z, .004) / -r.z, .9); seen = vec3(glowAt(p.xy + r.xy * far2, 1.5 + 7. * far2)); }
  else seen = mix(vec3(glowAt(p.xy + r.xy * .5, 5.) * .5), vec3(uStuff.w * 2.2), smoothstep(-.02, .35, r.z));
  float brushed = what == 2 && n.z > .9 ? .9 + .1 * sin(length(p.xy - uPins[which].xy) * 5200.) : .94 + .06 * noise(vec2(p.z * 2600., atan(n.y, n.x) * 3.));
  if (what == 2) for (int i = 0; i < nReels; i++) { vec2 g = p.xy - uReels[i].xy; if (dot(g, g) > .001) continue; float hi = uReels[i].z + uReels[i].w / TAU * PITCH; seen = mix(seen, uAccent * e * .35, .55 * exp(-max(0., p.z - hi) * 70.) * step(uReels[i].z, p.z) * step(0.1, uReels[i].w)); }
  vec3 c = uStuff.z * brushed * (seen + vec3(1) * .20 * e * s * max(dot(n, L), 0.));
  return c + lit(n, v, vec3(0), .30, uStuff.z * .9, e * .62, s);
}
void main() {
  vec3 sum = vec3(0); float blur = 0.;
  // Neighboring pixels start far apart in the series, so that the grain left is fine and even.
  vec4 spin; for (int i = 0; i < 4; i++) spin[i] = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * float(i * 7), vec2(.06711056, .00583715))));
  float focal = uRes.x * .5 / cLens.x;
  for (int s = 0; s < uPer; s++) {
    float k = float(uPass * uPer + s) + .5;
    vec4 u = fract(k * vec4(.8566748838545, .7338918566271, .6287067210378, .5385972572236) + (uAll > 8 ? spin : vec4(.5)));
    vec2 j = u.xy * 2. - 1.;
    // A soft pixel.
    j = sign(j) * (1. - sqrt(1. - abs(j))) * (uAll > 8 ? 1. : .8);
    vec2 q = ((gl_FragCoord.xy + j) / uRes * 2. - 1.) * vec2(1., 1. / cLens.w) * cLens.x;
    vec3 rd = cX * q.x + cY * q.y + cZ, ro = cPos; float depth;
    if (uAll > 8) { vec3 f = cPos + rd * cLens.z; float r = sqrt(u.z) * cLens.y, a = TAU * u.w; ro += cX * cos(a) * r + cY * sin(a) * r; rd = f - ro; }
    sum += min(look(ro, normalize(rd), depth), vec3(5.));
    blur += cLens.y * focal * (1. / cLens.z - 1. / depth);
  }
  outColor = vec4(sum, blur);
}`;

/**
 * Turns light into a picture. While it plays, the blur of the lens is added here. A render has sampled the
 * lens, and only the grain between the samples is smoothed.
 */
const SHOW = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uSum; uniform vec2 uRes; uniform float uDiv, uBlur, uPart; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 s = texelFetch(uSum, ivec2(gl_FragCoord.xy), 0);
  vec3 c = s.rgb / uDiv;
  if (uBlur > .6 && uPart > 0.) {
    float own = s.a / uDiv * uPart, mine = abs(own), w = 1.; vec2 uv = gl_FragCoord.xy / uRes;
    float a = 0.; int n = int(clamp(uBlur * uBlur * .3, 10., 72.));
    // Wide blurs read from smaller copies of the picture, so that nothing is skipped.
    float lod = max(0., log2(uBlur * 1.9 / sqrt(float(n))) - .4);
    // Every neighbor whose blur reaches this pixel gives its share, but never over a sharp thing in front.
    for (int i = 0; i < n; i++) {
      float r = uBlur * sqrt((float(i) + .6) / float(n));
      a += 2.39996323; vec2 d = vec2(cos(a), sin(a)) * r;
      vec4 t = textureLod(uSum, uv + d / uRes, min(lod, mine * .25)) / uDiv; float far = t.a * uPart, b = abs(far);
      if (far > own) b = min(b, mine * 1.5);
      float m = smoothstep(r - 1., r + 1., b);
      c += mix(c / w, t.rgb, m); w += 1.;
    }
    c /= w;
  }
  // A shoulder on the brightest channel: the accent keeps its hue, white rolls off softly.
  float m = max(c.r, max(c.g, c.b));
  float t = m < .6 ? m : .6 + .4 * (1. - exp(-(m - .6) / .4));
  c *= t / max(m, 1e-5);
  c = mix(c, vec3(t), smoothstep(1.2, 6., m) * .6);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1);
}`;

/* -------------------------------------------------------------------- stage */

export type Ink = {
  w: number;
  h: number;
  /** Distances to the edge of the letters: 0 to 255 for -range to range. */
  data: Uint8Array;
  /** The whole range in plate units. */
  range: number;
  /** Left, top, width and height of every plate, as shares of the picture. */
  at: (readonly [number, number, number, number])[];
};
export type Shot = {
  view: View;
  strings: Strings;
  poses: (Pose | null)[];
};

const need = <T>(v: T | null | undefined): T => {
  if (v == null)
    throw new Error("Route Map: the graphics card gave up. Reload the page.");
  return v;
};
const NO_WEBGL =
  'Route Map needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts.';
/** Said by a render that has lost its picture. */
export const LOST =
  "Route Map: the browser lost the graphics card while it was rendering, so this frame would be empty. Render again with a lower --concurrency.";

type Program = {
  p: WebGLProgram;
  /** Sets uniforms by name: numbers, and lists for vectors and arrays. */
  set: (values: Record<string, number | readonly number[]>) => void;
  /** Makes it the current one. Errors show here and not earlier: asking makes the page wait for the graphics card. */
  use: () => void;
};

export const createRelief = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  if (gl?.isContextLost()) throw new Error(LOST);
  if (!gl || !gl.getExtension("EXT_color_buffer_float"))
    throw new Error(NO_WEBGL);
  const smoothFloat = gl.getExtension("OES_texture_float_linear") !== null;
  const precise = gl.getExtension("EXT_float_blend") !== null;

  const later = gl.getExtension("KHR_parallel_shader_compile");
  const compile = (fs: string): Program => {
    const p = need(gl.createProgram());
    const parts = (
      [
        [gl.VERTEX_SHADER, VERTEX],
        [gl.FRAGMENT_SHADER, fs],
      ] as const
    ).map(([type, source]) => {
      const s = need(gl.createShader(type));
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    const setters = new Map<string, (v: readonly number[]) => void>();
    const check = () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error(
          `Route Map: ${[...parts.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)].filter(Boolean).join(" ")}`,
        );
      for (const s of parts) gl.deleteShader(s);
      const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) ?? 0;
      for (let i = 0; i < count; i++) {
        const { name, type } = need(gl.getActiveUniform(p, i));
        const at = gl.getUniformLocation(p, name);
        setters.set(name.replace("[0]", ""), (v) => {
          if (type === gl.FLOAT) gl.uniform1fv(at, v);
          else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v);
          else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v);
          else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v);
          else gl.uniform1iv(at, v);
        });
      }
    };
    return {
      p,
      use: () => {
        if (!setters.size) check();
        gl.useProgram(p);
      },
      set: (values) => {
        for (const [name, v] of Object.entries(values)) {
          const list = typeof v === "number" ? [v] : v;
          if (list.length) setters.get(name)?.(list);
        }
      },
    };
  };
  const programs = {
    direct: compile(DIRECT),
    stray: compile(STRAY),
    resolve: compile(RESOLVE),
    scene: compile(SCENE),
    show: compile(SHOW),
  };
  const target = need(gl.createFramebuffer());

  type Tex = { t: WebGLTexture; w: number; h: number };
  const texture = (
    w: number,
    h: number,
    format: number,
    filter: number,
    levels = 1,
  ): Tex => {
    const t = need(gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, w, h };
  };
  const drop = (t: Tex | null) => t && gl.deleteTexture(t.t);
  const bind = (unit: number, t: Tex, p: Program, name: string) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    p.set({ [name]: unit });
  };
  const into = (t: Tex | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? target : null);
    if (t)
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        t.t,
        0,
      );
    gl.viewport(0, 0, t?.w ?? canvas.width, t?.h ?? canvas.height);
  };
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const add = (on: boolean) => {
    if (on) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else gl.disable(gl.BLEND);
  };

  let map: { ground: Tex; light: Tex; glow: Tex; layout: Layout } | null = null;
  let ink: { t: Tex; ink: Ink } | null = null;
  let film: Tex | null = null;

  const common = (p: Program, layout: Layout, look: Look, ground: Tex) => {
    bind(0, ground, p, "tGround");
    const lamp = lampOf(layout.sun);
    p.set({
      uHalf: layout.ground.half,
      uBlock: layout.block,
      lPos: lamp.at,
      lU: lamp.u,
      lV: lamp.v,
      lOn: lamp.on,
      lCone: look.cone,
      lGain: look.lamp,
      uTone: [look.land, look.sea],
    });
  };

  /** Works out the light on the map. Needed once per map and look. */
  const bake = (layout: Layout, look: Look, fine: boolean) => {
    if (map) for (const t of [map.ground, map.light, map.glow]) drop(t);
    const { w, h, data } = layout.ground;
    // The rows of the raster run from north to south, those of a texture the other way.
    const rows = new Float32Array(data.length);
    for (let y = 0; y < h; y++)
      rows.set(data.subarray((h - 1 - y) * w * 2, (h - y) * w * 2), y * w * 2);
    const ground = texture(w, h, smoothFloat ? gl.RG32F : gl.RG16F, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RG, gl.FLOAT, rows);

    const [lw, lh] = [
      Math.round(w * (fine ? 1 : 0.75)),
      Math.round(h * (fine ? 1 : 0.75)),
    ];
    const sum = texture(lw, lh, precise ? gl.RGBA32F : gl.RGBA16F, gl.NEAREST);
    const { direct, resolve, stray } = programs;
    direct.use();
    common(direct, layout, look, ground);
    direct.set({ uSize: [lw, lh] });
    into(sum);
    add(true);
    const side = fine ? 7 : 5;
    const weights = Array.from({ length: side * side }, (_, i) => {
      const [u, v] = [
        ((i % side) + 0.5) / side,
        (Math.floor(i / side) + 0.5) / side,
      ].map((k) => k * 2 - 1);
      return {
        u,
        v,
        share: Math.max(Math.abs(u), Math.abs(v)) > 0.84 ? 0.7 : 1,
      };
    });
    const whole = weights.reduce((s, x) => s + x.share, 0);
    for (const { u, v, share } of weights) {
      direct.set({ uAt: [u, v], uShare: share / whole });
      draw();
    }
    add(false);
    const first = texture(lw, lh, gl.RGBA16F, gl.LINEAR);
    const [sw, sh] = [Math.round(w / 5), Math.round(h / 5)];
    let known = texture(sw, sh, gl.RGBA16F, gl.LINEAR);
    into(known);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const settle = (kind: number, to: Tex, from: Tex) => {
      resolve.use();
      common(resolve, layout, look, ground);
      bind(1, from, resolve, "tSum");
      bind(2, known, resolve, "tStray");
      resolve.set({ uSize: [to.w, to.h], uKind: kind });
      into(to);
      draw();
    };
    settle(0, first, sum);
    for (let i = 0; i < 2; i++) {
      const next = texture(sw, sh, gl.RGBA16F, gl.LINEAR);
      stray.use();
      common(stray, layout, look, ground);
      bind(1, first, stray, "tDirect");
      bind(2, known, stray, "tStray");
      stray.set({ uSize: [sw, sh] });
      into(next);
      // The rounds are averaged by drawing them over each other with a falling share.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      const rounds = fine ? 6 : 3;
      for (let k = 0; k < rounds; k++) {
        gl.blendColor(0, 0, 0, 1 / (k + 1));
        stray.set({ uRound: k });
        draw();
      }
      gl.disable(gl.BLEND);
      drop(known);
      known = next;
    }
    const light = texture(lw, lh, gl.RGBA16F, gl.LINEAR);
    settle(1, light, first);
    const [gw, gh] = [512, Math.round((512 * h) / w)];
    const glow = texture(
      gw,
      gh,
      gl.R16F,
      gl.LINEAR,
      Math.floor(Math.log2(Math.max(gw, gh))) + 1,
    );
    settle(2, glow, light);
    gl.bindTexture(gl.TEXTURE_2D, glow.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const t of [sum, first, known]) drop(t);
    map = { ground, light, glow, layout };
  };

  const print = (next: Ink) => {
    if (ink?.ink === next) return;
    if (ink) drop(ink.t);
    const t = texture(next.w, next.h, gl.R8, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      next.w,
      next.h,
      gl.RED,
      gl.UNSIGNED_BYTE,
      next.data,
    );
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    ink = { t, ink: next };
  };

  const place = (p: Program, shot: Shot, aspect: number) => {
    const { view, strings, poses } = shot;
    const layout = need(map).layout;
    const eye = eyeOf(view);
    const { reels, plates, pins, yaw } = layout;
    const { rods, ends } = strings;
    const lamp = lampOf(layout.sun).at;
    const plane = (a: P3, b: P3): P3 => {
      const n = cross(
        [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        [lamp[0] - a[0], lamp[1] - a[1], lamp[2] - a[2]],
      );
      const l = Math.hypot(...n) || 1;
      return [n[0] / l, n[1] / l, n[2] / l];
    };
    const tags = poses.flatMap((pose, i) => {
      if (!pose) return [];
      // The wire is fixed to the plate and comes down with it.
      const plate = plates[i];
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      const n = cross(pose.x, pose.y);
      const [a, b] = plate.wire.map(([x, y]) => {
        const [dx, dy] = [x - plate.x, y - plate.y];
        const [u, v] = [c * dx + s * dy, -s * dx + c * dy];
        const at = (k: 0 | 1 | 2) =>
          pose.at[k] + pose.x[k] * u + pose.y[k] * v - n[k] * 0.003;
        return [at(0), at(1), at(2)] as const;
      });
      return [{ pose, plate, a, b, ink: need(ink).ink.at[i] }];
    });
    p.set({
      cPos: eye.pos,
      cX: eye.x,
      cY: eye.y,
      cZ: eye.z,
      cLens: [eye.tan, view.lens, view.focus, aspect],
      nReels: reels.length,
      uReels: reels.flatMap((r, i) => [...r.at, r.z, strings.wound[i]]),
      uTurn: reels.map((r) => r.start),
      nRods: rods.length,
      uFrom: rods.flatMap((r) => [...r.from, r.before]),
      uTo: rods.flatMap((r) => r.to),
      uBow: rods.flatMap((r) => r.bow),
      uRodN: rods.flatMap((r) => plane(r.from, r.to)),
      uPinN: pins.flatMap(({ at: [x, y] }) => plane([x, y, 0], [x, y, 1])),
      nEnds: ends.length,
      uEndA: ends.flatMap((e) => e.from),
      uEndB: ends.flatMap((e) => e.to),
      uEndN: ends.flatMap((e) => plane(e.from, e.to)),
      nTags: tags.length,
      uTagAt: tags.flatMap(({ pose }) => pose.at),
      uTagX: tags.flatMap(({ pose }) => pose.x),
      uTagY: tags.flatMap(({ pose }) => pose.y),
      uTagShade: tags.map(({ pose }) => pose.shade),
      uTagHalf: tags.flatMap(({ plate }) => [plate.w, plate.h]),
      uTagInk: tags.flatMap((t) => t.ink),
      nWires: tags.length,
      uWireA: tags.flatMap((t) => t.a),
      uWireB: tags.flatMap((t) => t.b),
      uWireN: tags.flatMap((t) => plane(t.a, t.b)),
    });
  };

  /** Averages the shots into one picture, one shot per step. The canvas keeps its old picture until the last one. */
  const paint = function* (
    shots: readonly Shot[],
    look: Look,
    next: Ink,
    per: number,
    [w, h]: P2,
  ): Steps<void> {
    const known = need(map);
    print(next);
    const { scene, show } = programs;
    if (film?.w !== w || film.h !== h) {
      drop(film);
      film = texture(w, h, gl.RGBA16F, gl.LINEAR, 4);
    }
    scene.use();
    common(scene, known.layout, look, known.ground);
    bind(1, known.light, scene, "tLight");
    bind(2, known.glow, scene, "tGlow");
    bind(3, need(ink).t, scene, "tInk");
    const all = shots.length * per;
    const { pins } = known.layout;
    scene.set({
      uRes: [w, h],
      uPer: per,
      uAll: all,
      uInk: next.range,
      uAccent: look.accent,
      uStuff: [look.plate, look.ink, look.steel, look.room],
      uBack: look.back,
      nPins: pins.length,
      uPins: pins.flatMap((q) => [...q.at, q.top, 0]),
    });
    into(film);
    add(true);
    for (const [i, shot] of shots.entries()) {
      scene.set({ uPass: i });
      place(scene, shot, w / h);
      draw();
      yield;
    }
    add(false);
    const { view } = shots[0];
    // The largest blur there can be: the lens looking at something far away or very close.
    const focal = w / 2 / eyeOf(view).tan;
    const part = all > 8 ? Math.min(1, 2.1 / Math.sqrt(all)) : 1;
    const blur =
      part *
      Math.min(all > 8 ? 60 : 30, view.lens * focal * (0.6 / view.focus));
    show.use();
    bind(0, film, show, "uSum");
    if (blur > 0.6) gl.generateMipmap(gl.TEXTURE_2D);
    show.set({ uRes: [w, h], uDiv: all, uBlur: blur, uPart: part });
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    into(null);
    draw();
  };

  return {
    bake,
    paint,
    /** Waits until the graphics card is done. A render stops here when the picture has been lost. */
    finish: () => {
      into(null);
      const pixel = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      // The picture has no transparent pixel. One that reads as empty was never drawn, and the browser
      // only says so after this frame has been handed over.
      if (gl.isContextLost() || pixel[3] === 0) throw new Error(LOST);
    },
    lost: () => gl.isContextLost(),
    /** Whether the shaders are ready, so that drawing starts without a wait. */
    ready: () =>
      !later ||
      gl.isContextLost() ||
      Object.values(programs).every(({ p }) =>
        gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR),
      ),
    dispose: () => {
      if (map) for (const t of [map.ground, map.light, map.glow]) drop(t);
      drop(film);
      if (ink) drop(ink.t);
      map = null;
      film = null;
      ink = null;
      for (const { p } of Object.values(programs)) gl.deleteProgram(p);
      gl.deleteFramebuffer(target);
      // A canvas that is still there will be used again: React mounts twice in strict mode.
      setTimeout(() => {
        if (!canvas.isConnected)
          gl.getExtension("WEBGL_lose_context")?.loseContext();
      });
    },
  };
};
