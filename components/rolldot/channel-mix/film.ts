import {
  add,
  type Basis,
  basis,
  beam,
  dot,
  len,
  lens,
  type M4,
  mul,
  norm,
  spread,
  sub,
  type V3,
} from "./math";
import type { Mesh } from "./mesh";

/** What a surface is made of. */
export const KIND = {
  plain: 0,
  skin: 1,
  cut: 2,
  steel: 3,
  bench: 4,
  shaving: 5,
  card: 6,
  iron: 7,
} as const;

/** One body in the room. */
export type Part = {
  mesh: string;
  at: M4;
  colour: V3;
  /** 0 is a mirror, 1 is chalk. */
  rough: number;
  metal?: number;
  kind?: (typeof KIND)[keyof typeof KIND];
  /** The page printed on its front, half the field it fills, and where that field begins along the bar. */
  front?: number;
  field?: readonly [number, number];
  off?: number;
  ink?: V3;
  /** On the bar: the seam at its second end. A seam is a groove up to 1, and above that it runs. */
  seam?: number;
  /** Half the cross-section of the bar. On the bench: how high the print stands. */
  size?: V3;
  /** On the bar: from where to where this piece of it reaches, a tenth of it, and the seam at its first end. On a cut: half its size, and how far the light has run over it. */
  own?: readonly [number, number, number, number];
  /** Fine unevenness of the surface: how strong, and how many times it repeats over one unit. */
  grain?: readonly [number, number];
  /** Runs into the background from this distance on. Such a ground casts no shadow. */
  fade?: number;
  /** Too small for a shadow of its own. */
  tiny?: boolean;
  /** So thin that its shadow in the light of the room falls apart where only a few pictures are averaged. */
  thin?: boolean;
};

export type Lamp = {
  at: V3;
  /** It is a square, this far from its middle to each side. */
  half: number;
  aim: V3;
  colour: V3;
  /** Half the size of the space around `aim` in which bodies cast shadows. */
  cover: number;
  /** How quickly the light gives out behind `aim`: 0 is the sun. */
  fall: number;
  /** Middle and radius of what stands in the light. */
  core: readonly [number, number, number, number];
};

/** Something bright or dark in the room that metal shows: where it hangs, half its size, its colour above and below, how soft its edge is, and the bars of a window. */
export type Panel = {
  to: V3;
  w: number;
  h: number;
  above: V3;
  below: V3;
  soft?: number;
  roll?: number;
  panes?: readonly [columns: number, rows: number, bar: number];
};
export type Room = {
  /** The wall from the table to the ceiling. */
  floor: V3;
  low: V3;
  wall: V3;
  high: V3;
  top: V3;
  panels: Panel[];
  /** What the table runs into. */
  back: V3;
};

/** A piece of the bar as steel and the bench mirror it: its middle, half its size, how far it is turned round y, its colour. */
export type Block = { at: V3; half: V3; yaw: number; colour: V3 };

export type Lens = {
  eye: V3;
  to: V3;
  roll?: number;
  /** Angle from the bottom to the top of the picture, in degrees. */
  angle: number;
  /** The point that is sharp, and the radius of the opening. */
  focus: V3;
  open: number;
};

export type Shot = {
  /** The lens at a moment within the shutter, from -0.5 to 0.5. */
  lens: (within: number) => Lens;
  lamp: Lamp;
  room: Room;
  /** The table: its height, where it has run into the dark, how far the dark under the body reaches, where it ends in front, and its colour. */
  table: { y: number; far: number; near: number; front: number; colour: V3 };
  blocks: (within: number) => Block[];
  /** Where the blade has left its marks on the bench: along the bar, and how deep. */
  scars: readonly (readonly [number, number])[];
  /** How far the blade reaches from back to front. */
  edge: number;
  /** Whether the bar stands on its end. */
  stand: boolean;
  /** From where to where a white card stands behind the bar, which only steel and fresh cuts see. */
  card: readonly [number, number];
  /** The bodies at the same moment. */
  parts: (within: number) => Part[];
  /** Whether anything moves while the shutter is open. */
  moving: boolean;
  bloom: number;
  vignette: number;
};

export type Quality = {
  /** Pictures averaged into one, each with its own point of the lamp, the lens and the shutter. */
  samples: number;
  /** Side of a shadow map. */
  map: number;
  /** Directions the room is lit from, for each of these pictures. */
  domes: 1 | 2 | 3 | 4;
  /** Points every shadow of the lamp and of the room is spread over, where only a few pictures are averaged. */
  points?: number;
  taps?: number;
};

const PANELS = 10;
/** The room is painted this large. */
const ROOM = [1024, 512] as const;

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in float aPart;
layout(location=3) in mat4 iAt;
layout(location=7) in vec4 iColour;
layout(location=8) in vec4 iPrint;
layout(location=9) in vec4 iGrain;
layout(location=10) in vec4 iCore;
layout(location=11) in vec4 iOwn;
layout(location=12) in vec2 aUv;
layout(location=13) in vec4 iInk;
uniform mat4 uSee;
invariant gl_Position;
out vec3 vPos; out vec3 vNor; out vec3 vLocal;
flat out vec4 vBase; flat out vec4 vPrint; flat out vec4 vGrain; flat out vec3 vFlat; flat out vec4 vOwn; out vec2 vUv;
flat out mat3 vTurn; flat out vec4 vCore; flat out vec4 vInk;
void main(){
  vec3 q = aPos;
  if (iCore.w == 1.) {
    // One piece is the whole bar with everything beyond its two cuts pushed onto them. Its own raw ends vanish there.
    if (aPart > .5 && aPart < 1.5 && (q.z < iOwn.x || q.z > iOwn.y)) q = vec3(0, 0, clamp(q.z, iOwn.x, iOwn.y));
    q.z = clamp(q.z, iOwn.x, iOwn.y);
  }
  vec4 p = iAt * vec4(q, 1.);
  vPos = p.xyz; vTurn = mat3(iAt); vNor = vTurn * aNor; vLocal = q; vFlat = aNor; vUv = aUv; vOwn = iOwn;
  vBase = iColour; vCore = iCore; vInk = iInk;
  vPrint = iPrint;
  vGrain = iGrain;
  gl_Position = uSee * p;
}`;

const NOTHING = `#version 300 es
precision mediump float;
void main(){}`;

/**
 * The room as polished metal sees it, painted once all round: a wall that runs from the table up to a dark ceiling, and
 * panels in front of it. A window is a panel with bars, a door is a dark one.
 */
const PAINT = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform vec3 uFloor, uLow, uWall, uHigh, uTop; uniform int uPanels;
uniform vec3 uTo[${PANELS}], uX[${PANELS}], uY[${PANELS}]; uniform vec4 uBright[${PANELS}], uDull[${PANELS}]; uniform vec2 uGrid[${PANELS}];
void main(){
  float lon = (vUv.x - .5) * 6.2831853, lat = (vUv.y - .5) * 3.14159265, h = sin(lat);
  vec3 d = vec3(sin(lon) * cos(lat), h, cos(lon) * cos(lat));
  vec3 c = mix(uFloor, uLow, smoothstep(-.2, .03, h));
  c = mix(c, uWall, smoothstep(.0, .26, h)); c = mix(c, uHigh, smoothstep(.2, .62, h)); c = mix(c, uTop, smoothstep(.6, 1., h));
  // No wall is lit evenly.
  c *= 1. + .16 * sin(lon * 2. + .8) + .09 * sin(lon * 5. + 2.) + .05 * sin(h * 21. + lon);
  for (int i = 0; i < uPanels; i++) {
    float t = dot(d, uTo[i]); if (t < .02) continue;
    vec2 q = vec2(dot(d, uX[i]), dot(d, uY[i])) / t, soft = vec2(uBright[i].w) * vec2(1., length(uY[i]) / length(uX[i]));
    vec2 e = 1. - smoothstep(1. - soft, 1. + soft, abs(q));
    vec2 cell = (q * .5 + .5) * uGrid[i], near = abs(cell - round(cell)) / uGrid[i] * 2.;
    vec2 wide = vec2(uDull[i].w) * vec2(1., length(uY[i]) / length(uX[i])), bar = smoothstep(wide * .7, wide * 1.3, near);
    bar = mix(bar, vec2(1), step(1. - .5 / uGrid[i], abs(q)));
    vec3 light = mix(uDull[i].rgb, uBright[i].rgb, clamp(q.y * .5 + .5, 0., 1.)) * (1. - .16 * q.x * q.x);
    c = mix(c, light, e.x * e.y * mix(.1, 1., bar.x * bar.y));
  }
  o = vec4(max(c, vec3(0)), 1);
}`;

/**
 * Light is one lamp and the room around it. Shadows of the lamp get softer with the distance to what casts them.
 * Where only a few pictures are averaged, every one of them spreads the points of its shadows itself.
 */
const FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;
precision highp sampler2DArrayShadow;
in vec3 vPos; in vec3 vNor; in vec3 vLocal;
flat in vec4 vBase; flat in vec4 vPrint; flat in vec4 vGrain; flat in vec3 vFlat; flat in vec4 vOwn; in vec2 vUv;
flat in mat3 vTurn; flat in vec4 vCore; flat in vec4 vInk;
uniform vec3 uEye, uLamp, uLampColour, uAim, uBack;
uniform vec2 uLampForm;   // how it gives out, size of a shadow texel
uniform vec3 uSoft;       // size of the lamp, cover, points of the shadow
uniform vec4 uCore;       // middle and size of what throws the shadows
uniform mat4 uLampSee; uniform sampler2DShadow uLampMap;
uniform int uDomes; uniform vec3 uDomeTo[4]; uniform mat4 uDomeSee[4]; uniform sampler2DArrayShadow uDomeMap;
uniform vec2 uDomeForm;   // size of a texel, how far a point is moved
uniform int uTaps; uniform float uTurn; uniform vec2 uGloss;
uniform sampler2D uAround, uGrain, uWear;
uniform sampler2DArray uPlate, uWords;
uniform vec4 uTable; uniform vec3 uTableColour; // its height, where it ends, how far its contact shadow reaches, its front edge
uniform int uBlocks; uniform vec4 uBlockAt[3]; uniform vec3 uBlockHalf[3], uBlockColour[3];
uniform vec4 uScars; uniform vec2 uCard; uniform float uStand, uEdge;       // two marks on the bench with their depth, half the width of the blade
out vec4 outColour;

const float TAU = 6.2831853;
vec2 disc(int i, int n, float turn){
  float r = sqrt((float(i) + .5) / float(n)), a = float(i) * 2.3999632 + turn * TAU;
  return r * vec2(cos(a), sin(a));
}
void axes(vec3 n, out vec3 a, out vec3 b){
  a = normalize(abs(n.y) < .9 ? cross(n, vec3(0,1,0)) : cross(n, vec3(1,0,0))); b = cross(n, a);
}
// A point beside p, on the same surface, as the light sees it.
vec3 beside(vec3 p, vec3 n, vec3 to, vec3 a, vec3 b, vec2 d){
  vec3 q = a * d.x + b * d.y;
  return p + q - to * dot(q, n) / max(dot(to, n), .18);
}
// The room in the direction d, blurred over so many of its points.
vec3 around(vec3 d, float blur){
  return textureLod(uAround, vec2(atan(d.x, d.z) / TAU + .5, asin(clamp(d.y, -1., 1.)) * 2. / TAU + .5), log2(1. + blur)).rgb;
}
float lampOn(vec3 p, vec3 n, vec3 to, float far, float turn){
  float t = uLampForm.y * far / length(uLamp - uAim);
  p += n * t * (.8 + 1.6 * (1. - max(dot(n, to), 0.)));
  vec4 s = uLampSee * vec4(p, 1.);
  vec3 q = s.xyz / s.w * .5 + .5;
  if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) return 1.;
  // A shadow on the table is broad, one on the bodies is not.
  int points = vGrain.z > 0. || uSoft.z < 2. ? int(uSoft.z) : vGrain.w > .5 ? 1 : int(uSoft.z * .55);
  if (points < 2) return texture(uLampMap, vec3(q.xy, q.z - .00003));
  vec3 a, b; axes(to, a, b);
  // How far away the edge is that throws this shadow. Guessed from the place alone, so that it never jumps from one point to the next.
  float gap = vGrain.z > 0. ? max(length(p - uCore.xyz) - uCore.w, .1) : .4;
  float edge = clamp(uSoft.x * gap / max(far - gap, 1.), t * .9, .6);
  float open = 0.;
  for (int i = 0; i < points; i++) {
    vec4 e = uLampSee * vec4(beside(p, n, to, a, b, disc(i, points, turn) * edge), 1.);
    vec3 u = e.xyz / e.w * .5 + .5;
    // Behind the last thing the lamp sees there is no shadow either.
    open += texture(uLampMap, vec3(u.xy, min(u.z, 1.) - .00003));
  }
  return open / float(points);
}

// The table as metal mirrors it, with the shadow that lies on it.
vec3 table(vec3 q){
  vec3 l = uLamp - q; float far = length(l), ref = length(uLamp - uAim);
  vec4 s = uLampSee * vec4(q, 1.); vec3 m = s.xyz / s.w * .5 + .5;
  float on = any(lessThan(m, vec3(0))) || any(greaterThan(m, vec3(1))) ? 1. : texture(uLampMap, vec3(m.xy, m.z - .0004));
  float under = smoothstep(0., uTable.z, length((q.xz - uCore.xz) * vec2(.72, 1.)));
  float stain = 1. + .12 * (texture(uGrain, q.xz * .11).b - .5) + .1 * (texture(uGrain, q.xz * .031).b - .5);
  // The light gives out towards the edge in front.
  stain *= 1. - .62 * smoothstep(uTable.w * .25, uTable.w, q.z);
  return uTableColour * stain * (uLampColour * max(l.y / far, 0.) * on * mix(1., ref * ref / (far * far), uLampForm.x) + around(vec3(0, 1, 0), 300.) * mix(.22, 1., under));
}
// The nearest piece of the bar from p in the direction d: its colour in the light there, and how far away it is.
vec4 blocks(vec3 p, vec3 d){
  vec4 best = vec4(0, 0, 0, 1e6);
  for (int i = 0; i < uBlocks; i++) {
    float a = uBlockAt[i].w, c = cos(a), s = sin(a); mat3 m = mat3(c, 0, s, 0, 1, 0, -s, 0, c);
    vec3 o = m * (p - uBlockAt[i].xyz), e = m * d, k = 1. / e, n = k * o, h = abs(k) * uBlockHalf[i], t1 = -n - h, t2 = -n + h;
    float t = max(max(t1.x, t1.y), t1.z), u = min(min(t2.x, t2.y), t2.z);
    if (t > u || t < .004 || t > best.w) continue;
    vec3 q = -sign(e) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz) * m;
    vec3 l = normalize(uLamp - p - d * t);
    best = vec4(uBlockColour[i] * (uLampColour * max(dot(q, l), 0.) + around(q, 200.)), t);
  }
  return best;
}
// What polished metal shows from p in the direction d: the room, the bench, the bar.
vec3 mirrored(vec3 p, vec3 d, float blur){
  vec3 c = around(d, blur); float floor_ = 1e6;
  if (d.y < -.0005) {
    float t = (uTable.x - p.y) / min(d.y, -1e-4); vec3 q = p + d * t; float far = length(q.xz - uAim.xz) / uTable.y;
    float edge = q.z - uTable.w, soft = .04 + blur * .05 + .02 * length(q - p);
    if (far < 1. && edge < soft) { c = mix(table(q), c, max(smoothstep(.3, 1., far), smoothstep(-soft, soft, edge))); floor_ = t; }
  }
  if (d.z < -.01) {
    // A white card stands behind the bar, out of the picture: that is what steel and a fresh cut shine with.
    float t = (-1.5 - p.z) / d.z; vec3 q = p + d * t; float soft = .05 + blur * .012;
    if (t > 0.) {
      q.y = (q.y - uCard.x) / (uCard.y - uCard.x) * 2.8 + .1;
      float on = smoothstep(.1 - soft, .1 + soft, q.y) * (1. - smoothstep(2.2, 2.9, q.y));
      float lit = mix(.3, 1.75, smoothstep(.15, 1.7, q.y)) * (1. - .8 * (1. - smoothstep(.12, .26 + soft, abs(q.y - 1.16 - .05 * q.x)))) * (1. + .2 * sin(q.x * 1.7)); c = mix(c, vec3(lit), on); if (on > .5) floor_ = min(floor_, t);
    }
  }
  vec4 b = blocks(p, d);
  return b.w < floor_ ? b.rgb : c;
}
void main(){
  vec3 V = normalize(uEye - vPos), flat3 = normalize(vNor), N = flat3;
  vec3 base = vBase.rgb; float rough = vBase.a, metal = vGrain.w, gloss = .04, worn = 0.;
  float turn = uTurn, kind = vCore.w, thin = 0., wrap = 0., streak = 0., shade = 1.;

  if (vGrain.x > 0.) {
    // The side of the body decides which way the grain lies on it.
    vec3 f = abs(vFlat);
    vec2 uv = (f.z > .6 ? vLocal.xy : f.x > .6 ? vLocal.yz : vLocal.xz) * vGrain.y;
    vec3 g = texture(uGrain, uv).rgb * 2. - 1.;
    vec3 d = f.z > .6 ? vec3(g.xy, 0) : f.x > .6 ? vec3(0, g.xy) : vec3(g.x, 0, g.y);
    N = normalize(N - vTurn * d * vGrain.x);
    rough = clamp(rough + g.z * vGrain.x * .6, .06, 1.);
  }
  if (kind == 1.) {
    // Hard soap: the skin is dull and a little cloudy, and near an edge the light comes through.
    float cloud = texture(uGrain, vec2(vLocal.z * .19, vLocal.x * .13 + vLocal.y * .17)).b * .6 + texture(uGrain, vec2(vLocal.z * .07 + .3, vLocal.y * .09 + vLocal.x * .05)).b * .4;
    base *= .94 + .12 * cloud; rough += .12 * (cloud - .5);
    vec2 half_ = vCore.xy; vec2 e = half_ - abs(vLocal.xy); float ends = min(vOwn.w > 0. ? 9. : vLocal.z - vOwn.x, vInk.w > 0. ? 9. : vOwn.y - vLocal.z);
    float near = abs(vNor.y) > .7 ? min(e.x, ends) : min(e.y, ends);
    thin = exp(-max(near, 0.) * 11.); wrap = .28;
    // The notches, one for every tenth. Little light gets down there.
    float s = vLocal.z / vOwn.z, k = abs(s - round(s)) * vOwn.z;
    if (abs(round(s)) < 4.5) shade = mix(1., mix(.42, 1., smoothstep(.0, .024, k)), smoothstep(half_.y - .15, half_.y - .07, vLocal.y));
    // A seam that is not cut yet: a groove all round, which pushes the soap up a little on both sides. Running, it leaves a fresh trail.
    for (int i = 0; i < 2; i++) {
      float deep = i == 0 ? vOwn.w : vInk.w; if (deep <= 0.) continue;
      float e = i == 0 ? vLocal.z - vOwn.x : vOwn.y - vLocal.z, run = max(deep - 1., 0.), g = min(deep, 1.), dir = i == 0 ? -1. : 1.;
      shade *= mix(1., mix(.3, 1., smoothstep(.0, .017 + .012 * run, e)), g);
      float side = (e - .034 - .012 * run) / .03, hump = side * .03 / (.014 + .012 * run), lip = exp(-hump * hump) * g;
      N = normalize(N + vTurn * vec3(0, 0, dir * ((1. - smoothstep(.0, .022, e)) * .9 - lip * side * (.5 + .9 * run)) * g));
      rough = mix(rough, .16, exp(-e / .2) * run * .9); base = mix(base, base * .7 + vec3(.3), run * exp(-e / .07) * .3);
    }
    if (vPrint.x >= 0. && vFlat.x < -.9) {
      // Set into the front like the name on a bar of soap, and filled with ink.
      vec2 at = uStand > .5 ? vec2(vLocal.y + half_.y, vLocal.z - vOwn.x) / (2. * vPrint.yz) : vec2(vLocal.z - vOwn.x - vPrint.w, -vLocal.y) / (2. * vPrint.yz) + vec2(0, .5);
      {
        vec3 uv = vec3(at, vPrint.x); vec2 e2 = 1.2 / vec2(textureSize(uWords, 0).xy);
        float m = texture(uWords, uv, -.7).r;
        vec2 slope = vec2(texture(uWords, uv + vec3(e2.x, 0, 0)).r - texture(uWords, uv - vec3(e2.x, 0, 0)).r, texture(uWords, uv - vec3(0, e2.y, 0)).r - texture(uWords, uv + vec3(0, e2.y, 0)).r);
        N = normalize(N + vTurn * (uStand > .5 ? vec3(0, slope.x, -slope.y) : vec3(0, slope.y, slope.x)) * .5);
        base = mix(base, vInk.rgb, m); rough = mix(rough, .42, m); thin *= 1. - m; wrap *= 1. - m;
      }
    }
  } else if (kind == 2.) {
    // Where the blade went through: smooth and glossy, with the fine lines it has drawn from the top to the bottom.
    vec2 q = vLocal.xy; float l = texture(uGrain, vec2(q.x * 2.1, q.y * .035 + q.x * .02)).b * .55 + texture(uGrain, vec2(q.x * 3.7 + .4, q.y * .05)).b * .45;
    vec2 g = vec2(texture(uGrain, vec2(q.x * 2.1, q.y * .035)).r - .5, texture(uGrain, vec2(q.x * .2, q.y * .9)).g - .5);
    N = normalize(N + vTurn * vec3(g.x * .02, g.y * .03, 0));
    base *= .96 + .06 * l; gloss = .11; wrap = .3;
    vec2 e = vOwn.xy - abs(q); thin = exp(-max(min(e.x, e.y), 0.) * 9.);
    // A light that runs over it, and a calm shine that stays.
    float x = (q.x / vOwn.x) * .42 + (q.y / vOwn.y) * .34;
    float way = (x - vOwn.z) / .16; streak = exp(-way * way) * vOwn.w * (.93 + .14 * l);
  } else if (kind == 3.) {
    // Ground steel: lines along the plate, finer ones across the edge.
    vec2 q = vec2(vLocal.z, vLocal.y); float bevel = step(.02, abs(vFlat.y));
    float l = mix(texture(uGrain, vec2(q.x * .11, q.y * 6.7)).b, texture(uGrain, vec2(q.x * 7.9, q.y * .09)).b, bevel) - .5; if (abs(vFlat.z) > .9) l = 0.;
    N = normalize(N + vTurn * mix(vec3(0, l, 0) * .018, vec3(0, 0, l) * .008, bevel));
    vec4 w = texture(uWear, q * .37); N = normalize(N + vTurn * vec3(0, w.y * 2. - 1., w.x * 2. - 1.) * .01);
    worn = w.z * .5; base *= mix(.92 + .22 * l, 1.05, bevel); rough = mix(rough, rough * .5, bevel);
  } else if (kind == 7.) {
    // Cast iron that has been knocked about: bare metal shows where its edges are broken, and in a few scratches beside them.
    vec3 f = abs(vFlat); float flat_ = max(f.x, max(f.y, f.z)); vec3 h = vCore.xyz - abs(vLocal);
    float near = f.z > .6 ? min(h.x, h.y) : f.x > .6 ? min(h.y, h.z) : min(h.x, h.z);
    vec2 uv = f.z > .6 ? vLocal.xy : f.x > .6 ? vLocal.zy : vLocal.xz;
    float patch_ = texture(uGrain, uv * 1.3 + .2).b * .45 + texture(uGrain, uv * 3.7).b * .55;
    float bare = flat_ < .97 ? smoothstep(.46, .74, patch_) * .5 : smoothstep(.55, .72, patch_) * (1. - smoothstep(.0, .03, near)) * .3 + texture(uWear, uv * .6).z * (1. - smoothstep(.0, .3, near)) * .22;
    base = mix(base, vec3(.2, .198, .195), bare); metal = bare * .75; rough = mix(rough, .36, bare);
  } else if (kind == 6.) {
    // A card cut from the same piece, with the words of a channel too short for them.
    if (vPrint.x >= 0. && vFlat.z > .9) {
      vec3 uv = vec3((vLocal.x + vCore.x) / (2. * vPrint.y), (vCore.y - vLocal.y) / (2. * vPrint.z), vPrint.x);
      float m = texture(uWords, uv, -.7).r; base = mix(base, vInk.rgb, m);
    }
  } else if (kind == 5.) {
    // Thin enough for the light to come through, and seen from both sides.
    if (dot(N, V) < 0.) { N = -N; flat3 = -flat3; } wrap = .6; thin = .9;
  } else if (kind == 4.) {
    float s1 = vLocal.x * .21, big = texture(uGrain, vec2(s1, vLocal.z * .17)).b * .6 + texture(uGrain, vec2(vLocal.z * .05, vLocal.x * .043)).b * .4;
    base *= .93 + .14 * big; rough += .06 * (big - .5);
    if (vFlat.y > .9) for (int i = 0; i < 2; i++) {
      // Here the blade has gone into the bench.
      float deep = i == 0 ? uScars.y : uScars.w, x = vPos.x - (i == 0 ? uScars.x : uScars.z); if (deep <= 0.) continue;
      float in_ = 1. - smoothstep(uEdge - .05, uEdge, abs(vPos.z));
      float cut_ = (1. - smoothstep(.004, .014, abs(x))) * in_ * deep, lip = (1. - smoothstep(0., .012, abs(x - .017))) * in_ * deep;
      base = mix(base, base * .12, cut_) + lip * .05; N = normalize(N + vec3(sign(x) * .5 * lip, 0, 0));
    }
    if (vPrint.x >= 0. && vFlat.z > .9) {
      vec3 uv = vec3((vLocal.xy - vec2(vPrint.w, vCore.y)) / (2. * vPrint.yz) * vec2(1, -1) + .5, 0.);
      {
        vec2 e = 1.2 / vec2(textureSize(uPlate, 0).xy); float m = texture(uPlate, uv, -.7).r * vInk.w;
        vec2 slope = vec2(texture(uPlate, uv + vec3(e.x, 0, 0)).r - texture(uPlate, uv - vec3(e.x, 0, 0)).r, texture(uPlate, uv - vec3(0, e.y, 0)).r - texture(uPlate, uv + vec3(0, e.y, 0)).r);
        N = normalize(N + vTurn * vec3(slope, 0) * .32 * vInk.w); base = mix(base, vInk.rgb, m); rough = mix(rough, .6, m);
      }
    }
  }
  vec3 F0 = mix(vec3(gloss), base, metal), body = base * (kind == 3. ? .16 : 1. - metal), c = vec3(0);
  float nv = max(dot(N, V), .02), a2 = pow(max(rough * rough, .004), 2.);

  // The lamp.
  vec3 to = uLamp - vPos; float far = length(to); vec3 L = to / far;
  float nl = dot(N, L);
  if (wrap > 0.) c += body * uLampColour * ((max((nl + wrap) / (1. + wrap), 0.) - max(nl, 0.)) * .5 + thin * .1) * (vec3(.5) + base * .8);
  if (nl > 0. && dot(flat3, L) > 0.) {
    vec3 H = normalize(L + V);
    float nh = max(dot(N, H), 0.), dd = nh*nh*(a2 - 1.) + 1., k = (rough + 1.)*(rough + 1.) / 8., d = a2 / (dd*dd);
    float shine = d / ((nl*(1.-k) + k) * (nv*(1.-k) + k)) * .25;
    // Metal shows the lamp in a few places only. Whether a shadow lies on the others makes no difference.
    if (metal < .5 || shine * nl > .002) {
      float s = lampOn(vPos, flat3, L, far, turn), ref = length(uLamp - uAim);
      s *= mix(1., ref*ref / (far*far), uLampForm.x);
      vec3 F = F0 + (1. - F0) * pow(1. - max(dot(V, H), 0.), 5.);
      c += (body * (1. - F) + min(shine, 9.) * F) * uLampColour * nl * s;
    }
  }
  // The room: light from a few directions, and what the surface mirrors of it.
  float open = 0., facing = 0.; vec3 fill = vec3(0);
  int taps = vGrain.z > 0. ? uTaps : metal > .5 ? 1 : max(1, uTaps / 2);
  float wide = uDomeForm.y * (vGrain.z > 0. ? 2.6 : 1.);
  for (int i = 0; i < uDomes; i++) {
    vec3 d = uDomeTo[i]; float nd = dot(N, d), side = dot(flat3, d);
    if (nd <= 0. || side <= 0.) continue;
    vec3 p = vPos + flat3 * uDomeForm.x * (.9 + 1.8 * (1. - side));
    vec3 a, b; axes(d, a, b);
    float s = 0.;
    for (int k = 0; k < taps; k++) {
      vec3 o = taps > 1 ? beside(p, flat3, d, a, b, disc(k, taps, turn + float(i) * .31) * wide) : p;
      vec3 q = (uDomeSee[i] * vec4(o, 1.)).xyz * .5 + .5;
      s += any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1))) ? 1. : texture(uDomeMap, vec4(q.xy, float(i), q.z - .0004));
    }
    s /= float(taps);
    fill += around(d, 120.) * nd * s; open += s; facing += 1.;
  }
  c += body * (fill * 4. / float(uDomes)) * (1. + thin * .5);
  vec3 Fr = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.);
  vec3 R = reflect(-V, N); if (dot(R, flat3) < 0.) R = normalize(R - 1.02 * dot(R, flat3) * flat3);
  // What a pixel covers of the room, and what the roughness spreads. The finished picture spreads it itself.
  float blur = length(fwidth(R)) * 110.; vec3 ga, gb; axes(R, ga, gb);
  if (uGloss.x > -5.) R = normalize(R + (ga * uGloss.x + gb * uGloss.y) * rough * rough * 1.5); else blur += rough * rough * 300.;
  float shut = facing > 0. ? .15 + .85 * open / facing : .15;
  vec3 seen;
  if (kind == 3.) {
    seen = mirrored(vPos + flat3 * .01, R, blur) * mix(1., shut, .35);
    // A hairline scatters what is around it.
    seen = mix(seen, around(R, 34.), worn * .45);
  } else if (kind == 2.) seen = mirrored(vPos + flat3 * .01, R, blur + rough * rough * 60.) * mix(1., shut, .5);
  else seen = around(R, blur + rough * rough * 60.) * shut;
  if (kind == 4. && vFlat.y > .9) {
    // The bench is oiled: it shows the bar faintly, and only close to it.
    vec4 m = blocks(vPos + flat3 * .004, R); seen = mix(seen, m.rgb, exp(-m.w * 2.6) * .9); Fr *= 1.5;
  }
  c *= shade;
  c += Fr * seen + streak * uLampColour * mix(vec3(1), base, .25);

  if (vGrain.z > 0.) c = mix(c, uBack, smoothstep(vGrain.z * .3, vGrain.z, length(vPos - uAim)));
  outColour = vec4(min(c, vec3(5)), 1);
}`;

const FULL = `#version 300 es
out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0, 1); }`;
const COPY = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform float uGain; out vec4 o;
void main(){ o = texture(uTex, vUv) * uGain; }`;
/** From light to the picture: a little glow of the lens, darker corners, and a curve that only bends what is brighter than paper. */
const DEVELOP = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex, uGlow; uniform vec4 uForm; uniform float uGain, uLast; out vec4 o;
float speckle(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
vec4 cubic(float v){ vec4 n = vec4(1,2,3,4) - v, s = n*n*n; float y = s.y - 4.*s.x, z = s.z - 4.*s.y + 6.*s.x; return vec4(s.x, y, z, 6. - s.x - y - z)/6.; }
vec3 wide(float l){
  l = min(l, uLast); // a small picture has fewer steps
  vec2 size = vec2(textureSize(uGlow, int(l))), p = vUv*size - .5, f = fract(p); p -= f;
  vec4 x = cubic(f.x), y = cubic(f.y), c = p.xxyy + vec2(-.5, 1.5).xyxy, s = vec4(x.xz + x.yw, y.xz + y.yw), q = (c + vec4(x.yw, y.yw)/s) / size.xxyy;
  float sx = s.x/(s.x+s.y), sy = s.z/(s.z+s.w);
  return mix(mix(textureLod(uGlow, q.yw, l).rgb, textureLod(uGlow, q.xw, l).rgb, sx), mix(textureLod(uGlow, q.yz, l).rgb, textureLod(uGlow, q.xz, l).rgb, sx), sy);
}
vec3 paper(vec3 c){
  float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25*x*x : .04; c -= off;
  float peak = max(c.r, max(c.g, c.b)); if (peak < .76) return c;
  float n = 1. - .0576/(peak + .24 - .76); c *= n/peak;
  return mix(c, vec3(n), 1. - 1./(.06*(peak - n) + 1.));
}
void main(){
  vec3 c = texture(uTex, vUv).rgb * uGain;
  if (uForm.x > 0.) c = mix(c, wide(2.)*.4 + wide(4.)*.35 + wide(6.)*.25, uForm.x);
  c *= 1. - uForm.y * smoothstep(.25, 1.15, length((vUv - .5) * uForm.zw));
  c = paper(c);
  c = mix(c*12.92, 1.055*pow(max(c, vec3(0)), vec3(1./2.4)) - .055, step(.0031308, c));
  o = vec4(c + (speckle(gl_FragCoord.xy) + speckle(gl_FragCoord.xy + 71.7) - 1.) * .006, 1);
}`;

/** Unevenness of a surface as a picture that repeats without a seam: its slope in two directions, and its height. */
const grainPicture = (size: number) => {
  const hash = (x: number, y: number, n: number) => {
    let h =
      Math.imul((((x % n) + n) % n) + 1, 374761393) ^
      Math.imul((((y % n) + n) % n) + 7, 668265263) ^
      n;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const wave = (u: number, v: number, n: number) => {
    const [x, y] = [Math.floor(u * n), Math.floor(v * n)];
    const [f, g] = [u * n - x, v * n - y].map((k) => k * k * (3 - 2 * k)) as [
      number,
      number,
    ];
    const row = (yy: number) =>
      hash(x, yy, n) * (1 - f) + hash(x + 1, yy, n) * f;
    return row(y) * (1 - g) + row(y + 1) * g;
  };
  const high = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size];
      high[y * size + x] =
        wave(u, v, 16) * 0.5 + wave(u, v, 31) * 0.3 + wave(u, v, 61) * 0.2;
    }
  const at = (x: number, y: number) =>
    high[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const put = (k: number, v: number) => {
        out[(y * size + x) * 4 + k] = Math.round(
          Math.min(1, Math.max(0, v * 0.5 + 0.5)) * 255,
        );
      };
      put(0, (at(x + 1, y) - at(x - 1, y)) * 5);
      put(1, (at(x, y + 1) - at(x, y - 1)) * 5);
      put(2, at(x, y) * 2 - 1);
      out[(y * size + x) * 4 + 3] = 255;
    }
  return out;
};

/** Hairlines that repeat without a seam: which way each one leans, and how strong it is. */
const wearPicture = (size: number) => {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [size, size];
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("This browser has no canvas to print on.");
  c.fillStyle = "rgb(128,128,0)";
  c.fillRect(0, 0, size, size);
  const at = (k: number, n: number) =>
    (Math.sin(k * 127.1 + n * 311.7) * 43758.5453) % 1;
  for (let k = 0; k < 85; k++) {
    const [x, y, turn, long, bend, deep] = [1, 2, 3, 4, 5, 6].map((n) =>
      Math.abs(at(k + 1, n)),
    ) as [number, number, number, number, number, number];
    // Most of them run the way it slides into a pocket.
    const a = k % 3 ? 1.2 + turn * 0.7 : turn * Math.PI;
    const l = size * (0.012 + 0.09 * long ** 2);
    const [dx, dy] = [Math.cos(a) * l, Math.sin(a) * l];
    c.strokeStyle = `rgba(${Math.round(128 - 127 * Math.sin(a))},${Math.round(128 + 127 * Math.cos(a))},255,${0.08 + 0.34 * deep ** 3})`;
    c.lineWidth = (size / 512) * (0.6 + 0.7 * deep);
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        const [px, py] = [x * size + ox, y * size + oy];
        c.beginPath();
        c.moveTo(px - dx, py - dy);
        c.quadraticCurveTo(
          px + dy * (bend - 0.5) * 0.3,
          py - dx * (bend - 0.5) * 0.3,
          px + dx,
          py + dy,
        );
        c.stroke();
      }
  }
  return new Uint8Array(c.getImageData(0, 0, size, size).data.buffer);
};

type Program = {
  p: WebGLProgram;
  made: WebGLShader[];
  u: (name: string) => WebGLUniformLocation | null;
};
type Target = {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
  free: () => void;
};
type Maps = {
  lamp: WebGLTexture;
  dome: WebGLTexture;
  fbos: WebGLFramebuffer[];
  size: number;
  small: number;
};

const FLOATS = 16 + 6 * 4;
/** Sides of the pictures a surface gets its unevenness and its hairlines from. */
const GRAIN = 128;
const WEAR = 512;
/**
 * When picture `k`, from 0 to 1, is taken, from -0.5 to 0.5. The shutter opens and closes gradually, so that most of the
 * light comes from the middle of its time. One that snaps would show the edges of a moving letter twice.
 */
const shutter = (k: number) =>
  k < 0.5 ? Math.sqrt(k / 2) - 0.5 : 0.5 - Math.sqrt((1 - k) / 2);
/**
 * How far to step through a row of `n` points so that every one of them is met once, in an order of its own for each
 * `wish`. The step is the wish itself unless it shares a factor with `n`, or would give the plain order or that of another.
 */
export const stepsFor = (n: number, wishes: readonly number[]): number[] => {
  const shared = (a: number, b: number): number => (b ? shared(b, a % b) : a);
  const taken = new Set([1 % n]);
  return wishes.map((wish) => {
    let plain = 0;
    for (let k = wish; k < wish + n; k++) {
      if (shared(k, n) > 1) continue;
      plain ||= k;
      if (taken.has(k % n) || taken.has(n - (k % n))) continue;
      taken.add(k % n);
      return k;
    }
    // So few points have no order of their own for everybody.
    return plain || 1;
  });
};
/** With fewer pictures than this each one has to spread its shadow points itself. */
const FEW = 48;

type Body = {
  vao: WebGLVertexArrayObject;
  count: number;
  n: number;
  still: boolean;
  thin: boolean;
};
/** A shot on its way: what it needs, and how many pictures of it are there. */
type Take = {
  shot: Shot;
  w: number;
  h: number;
  q: Quality;
  few: boolean;
  done: number;
  pass: Target;
  sum: Target;
  maps: Maps;
  bodies: Body[];
  lampAxes: Basis;
  /** See `stepsFor`: for the lamp, the opening, the gloss and the directions of the room. */
  steps: readonly number[];
};

/** The browser shows nothing of what a new canvas draws in the same frame, so an export stops here. */
export const EMPTY =
  "the graphics card let go of the picture while it was drawn. Render again with a lower --concurrency.";

/** Calls back once the browser has refreshed the page twice. Returns how to call that off. */
const refreshed = (go: () => void) => {
  let next = requestAnimationFrame(() => {
    next = requestAnimationFrame(go);
  });
  return () => cancelAnimationFrame(next);
};

/** Films bodies on a canvas. A picture depends on nothing but the shot it is given. */
export class Film {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Record<
    "main" | "deep" | "paint" | "copy" | "develop",
    Program
  >;
  private readonly meshes = new Map<
    string,
    { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] }
  >();
  private readonly targets = new Map<string, Target>();
  private readonly sheets: [WebGLTexture, WebGLTexture];
  private readonly grain: WebGLTexture;
  private readonly wear: WebGLTexture;
  private readonly sum: number;
  /** One set for a film that plays and one for a picture that stands. */
  private readonly maps = new Map<number, Maps>();
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    if (gl?.isContextLost())
      throw new Error("The graphics card has let go of this canvas.");
    if (!gl?.getExtension("EXT_color_buffer_float"))
      throw new Error("This browser offers no WebGL 2 with float textures.");
    this.gl = gl;
    // Without this a phone adds up in half precision, which is enough for the few pictures of a preview.
    this.sum = gl.getExtension("EXT_float_blend") ? gl.RGBA32F : gl.RGBA16F;
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.programs = {
      main: this.program(VERT, FRAG),
      deep: this.program(VERT, NOTHING),
      paint: this.program(FULL, PAINT),
      copy: this.program(FULL, COPY),
      develop: this.program(FULL, DEVELOP),
    };
    this.sheets = [gl.createTexture(), gl.createTexture()];
    for (const slot of [0, 1] as const) this.sheet(slot, 2, 2, 1);
    this.grain = this.pattern(GRAIN, grainPicture(GRAIN));
    this.wear = this.pattern(WEAR, wearPicture(WEAR));
  }

  /** A picture that repeats without a seam. */
  private pattern(size: number, picture: Uint8Array) {
    const { gl } = this;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      size,
      size,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      picture,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    this.sharper(gl.TEXTURE_2D);
    return tex;
  }

  /** Hands both shaders to the graphics card and does not wait for it. */
  private program(vert: string, frag: string): Program {
    const { gl } = this;
    const p = gl.createProgram();
    const made = [
      [gl.VERTEX_SHADER, vert] as const,
      [gl.FRAGMENT_SHADER, frag] as const,
    ].map(([kind, source]) => {
      const s = gl.createShader(kind);
      if (!s) throw new Error("The graphics card is gone.");
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      made,
      u: (name) => {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(p, name));
        return known.get(name) ?? null;
      },
    };
  }

  /** Whether the shaders are compiled. Asking does not hold the page up where the browser can tell. */
  get compiled() {
    const { gl } = this;
    const parallel = this.parallel;
    if (!parallel || gl.isContextLost()) return true;
    return Object.values(this.programs).every(({ p }) =>
      gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR),
    );
  }

  /** Throws what the graphics card has to say against the shaders. */
  check() {
    const { gl } = this;
    for (const { p, made } of Object.values(this.programs)) {
      if (gl.getProgramParameter(p, gl.LINK_STATUS) || gl.isContextLost())
        continue;
      const why = made.map((s) => gl.getShaderInfoLog(s)).join(" ");
      throw new Error(`Shader: ${why} ${gl.getProgramInfoLog(p)}`);
    }
  }

  /** A body to draw, under its name. The one that had the name before is gone. */
  mesh(name: string, mesh: Mesh) {
    const { gl } = this;
    const old = this.meshes.get(name);
    if (old) {
      gl.deleteVertexArray(old.vao);
      for (const b of old.buffers) gl.deleteBuffer(b);
    }
    this.meshes.set(name, this.upload(mesh));
  }

  private wield(program: Program) {
    this.gl.useProgram(program.p);
  }

  private upload({ data, index }: Mesh) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const [inst, corners, order] = [
      gl.createBuffer(),
      gl.createBuffer(),
      gl.createBuffer(),
    ];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [at, n, off] of [
      [0, 3, 0],
      [1, 3, 3],
      [2, 1, 6],
      [12, 2, 7],
    ] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, 36, off * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (let k = 0; k < FLOATS / 4; k++) {
      // Place 12 belongs to the corners.
      const at = k < 9 ? 3 + k : 4 + k;
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, FLOATS * 4, k * 16);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
    return { vao, count: index.length, buffers: [inst, corners, order] };
  }

  private sharper(kind: number) {
    const { gl } = this;
    const more = gl.getExtension("EXT_texture_filter_anisotropic");
    if (more) gl.texParameterf(kind, more.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  /** Makes room for the pages of a sheet. */
  sheet(slot: 0 | 1, w: number, h: number, pages: number) {
    const { gl } = this;
    gl.deleteTexture(this.sheets[slot]);
    this.sheets[slot] = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sheets[slot]);
    gl.texStorage3D(
      gl.TEXTURE_2D_ARRAY,
      Math.floor(Math.log2(Math.max(w, h))) + 1,
      gl.R8,
      w,
      h,
      Math.max(1, pages),
    );
    gl.texParameteri(
      gl.TEXTURE_2D_ARRAY,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.sharper(gl.TEXTURE_2D_ARRAY);
  }

  /** Prints one page: white is ink, black is none. */
  print(slot: 0 | 1, page: number, picture: HTMLCanvasElement) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sheets[slot]);
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      0,
      page,
      picture.width,
      picture.height,
      1,
      gl.RED,
      gl.UNSIGNED_BYTE,
      picture,
    );
  }
  dry(slot: 0 | 1) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sheets[slot]);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }

  private target(
    name: string,
    w: number,
    h: number,
    format: number,
    depth = false,
    levels = 1,
  ): Target {
    const { gl } = this;
    const old = this.targets.get(name);
    if (old?.w === w && old.h === h) return old;
    old?.free();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    const filter = format === gl.RGBA32F ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      levels > 1 ? gl.LINEAR_MIPMAP_NEAREST : filter,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    const rb = depth ? gl.createRenderbuffer() : null;
    if (rb) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        rb,
      );
    }
    const made: Target = {
      tex,
      fbo,
      w,
      h,
      free: () => {
        gl.deleteTexture(tex);
        gl.deleteFramebuffer(fbo);
        gl.deleteRenderbuffer(rb);
      },
    };
    this.targets.set(name, made);
    return made;
  }

  private shadowMaps(size: number): Maps {
    const { gl } = this;
    const known = this.maps.get(size);
    if (known) return known;
    const small = size / 2;
    const [lamp, dome] = [gl.createTexture(), gl.createTexture()];
    for (const [kind, tex] of [
      [gl.TEXTURE_2D, lamp],
      [gl.TEXTURE_2D_ARRAY, dome],
    ] as const) {
      gl.bindTexture(kind, tex);
      if (kind === gl.TEXTURE_2D)
        gl.texStorage2D(kind, 1, gl.DEPTH_COMPONENT32F, size, size);
      else gl.texStorage3D(kind, 1, gl.DEPTH_COMPONENT24, small, small, 4);
      gl.texParameteri(
        kind,
        gl.TEXTURE_COMPARE_MODE,
        gl.COMPARE_REF_TO_TEXTURE,
      );
      gl.texParameteri(kind, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    const fbos = [0, 1, 2, 3, 4].map((k) => {
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      if (k === 0)
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.DEPTH_ATTACHMENT,
          gl.TEXTURE_2D,
          lamp,
          0,
        );
      else
        gl.framebufferTextureLayer(
          gl.FRAMEBUFFER,
          gl.DEPTH_ATTACHMENT,
          dome,
          0,
          k - 1,
        );
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      return fbo;
    });
    const made = { lamp, dome, fbos, size, small };
    this.maps.set(size, made);
    return made;
  }

  private load(parts: Part[]) {
    const { gl } = this;
    const groups = new Map<string, Part[]>();
    for (const p of parts) {
      const g = groups.get(p.mesh);
      if (g) g.push(p);
      else groups.set(p.mesh, [p]);
    }
    return [...groups].flatMap(([name, group]) => {
      const m = this.meshes.get(name);
      if (!m) return [];
      const d = new Float32Array(group.length * FLOATS);
      group.forEach((p, k) => {
        d.set(p.at, k * FLOATS);
        d.set(
          [
            ...[...p.colour, p.rough],
            ...[p.front ?? -1, ...(p.field ?? [1, 1]), p.off ?? 0],
            ...[...(p.grain ?? [0, 1]), p.fade ?? 0, p.metal ?? 0],
            ...[...(p.size ?? [0, 0, 0]), p.kind ?? 0],
            ...(p.own ?? [0, 0, 0, 0]),
            ...[...(p.ink ?? [0, 0, 0]), p.seam ?? 0],
          ],
          k * FLOATS + 16,
        );
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[0] ?? null);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      return [
        {
          ...m,
          n: group.length,
          still: group.every((p) => p.fade || p.tiny),
          thin: group.every((p) => p.thin),
        },
      ];
    });
  }

  private take: Take | null = null;

  /** Sets a shot up. `add` exposes it, as often as there is time for, and `show` develops what is there so far. */
  begin(shot: Shot, w: number, h: number, q: Quality) {
    const { gl } = this;
    const { main } = this.programs;
    const { lamp, room, parts, table } = shot;
    const samples = Math.max(1, Math.round(q.samples));
    const few = samples < FEW;
    const pass = this.target("pass", w, h, gl.RGBA16F, true);
    // A few pictures add up without a loss in half precision, and that is twice as fast.
    const sum = this.target(
      few ? "few" : "sum",
      w,
      h,
      few ? gl.RGBA16F : this.sum,
    );
    const maps = this.shadowMaps(q.map);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.take = {
      shot,
      w,
      h,
      q: { ...q, samples },
      few,
      done: 0,
      pass,
      sum,
      maps,
      bodies: this.load(parts(0)),
      lampAxes: basis(lamp.at, lamp.aim),
      steps: [
        ...stepsFor(samples, [73, 29, 41]),
        ...stepsFor(samples * q.domes, [61]),
      ],
    };
    this.paint(room);
    this.wield(main);
    this.v3("uLampColour", lamp.colour);
    this.v3("uAim", lamp.aim);
    this.v3("uBack", room.back);
    gl.uniform4f(main.u("uTable"), table.y, table.far, table.near, table.front);
    this.v3("uTableColour", table.colour);
    const [one, two] = shot.scars;
    gl.uniform4f(main.u("uScars"), ...(one ?? [0, 0]), ...(two ?? [0, 0]));
    gl.uniform1f(main.u("uEdge"), shot.edge);
    gl.uniform1f(main.u("uStand"), shot.stand ? 1 : 0);
    gl.uniform2f(main.u("uCard"), ...shot.card);
    gl.uniform3f(
      main.u("uSoft"),
      lamp.half * 1.15,
      lamp.cover,
      few ? (q.points ?? 5) : 1,
    );
    gl.uniform4f(main.u("uCore"), ...lamp.core);
    gl.uniform2f(
      main.u("uDomeForm"),
      (2 * lamp.cover) / maps.small,
      few ? 0.42 : 0,
    );
    gl.uniform1i(main.u("uDomes"), q.domes);
    gl.uniform1i(main.u("uTaps"), few ? (q.taps ?? 3) : 1);
  }

  private v3(name: string, v: V3, program = this.programs.main) {
    this.gl.uniform3f(program.u(name), v[0], v[1], v[2]);
  }

  private painted = "";
  /** Paints the room all round, unless it hangs there already. */
  private paint(room: Room) {
    const { gl } = this;
    const { paint } = this.programs;
    // What the table runs into is not part of the painting: it may change with every picture.
    const key = JSON.stringify({ ...room, back: 0 });
    if (this.painted === key) return;
    const [w, h] = ROOM;
    const wall = this.target("room", w, h, gl.RGBA16F, false, 10);
    this.wield(paint);
    for (const [name, colour] of [
      ["uFloor", room.floor],
      ["uLow", room.low],
      ["uWall", room.wall],
      ["uHigh", room.high],
      ["uTop", room.top],
    ] as const)
      this.v3(name, colour, paint);
    const panels = room.panels.slice(0, PANELS);
    gl.uniform1i(paint.u("uPanels"), panels.length);
    panels.forEach((p, k) => {
      const ax = basis([0, 0, 0], mul(p.to, -1), p.roll ?? 0);
      this.v3(`uTo[${k}]`, norm(p.to), paint);
      this.v3(`uX[${k}]`, mul(ax.right, 1 / p.w), paint);
      this.v3(`uY[${k}]`, mul(ax.up, 1 / p.h), paint);
      const [columns, rows, bar] = p.panes ?? [1, 1, 0];
      gl.uniform4f(paint.u(`uBright[${k}]`), ...p.above, p.soft ?? 0.06);
      gl.uniform4f(paint.u(`uDull[${k}]`), ...p.below, bar);
      gl.uniform2f(paint.u(`uGrid[${k}]`), columns, rows);
    });
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, wall.fbo);
    gl.viewport(0, 0, w, h);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, wall.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    this.painted = key;
  }

  private draw(what: "all" | "lamp" | "room") {
    const { gl } = this;
    const take = this.take;
    for (const b of take?.bodies ?? []) {
      if (b.still && what !== "all") continue;
      if (b.thin && what === "room" && take?.few) continue;
      gl.bindVertexArray(b.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, 0, b.n);
    }
  }

  private shade(
    fbo: WebGLFramebuffer | undefined,
    size: number,
    see: M4,
    what: "lamp" | "room",
  ) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo ?? null);
    gl.viewport(0, 0, size, size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(this.programs.deep.u("uSee"), false, see);
    this.draw(what);
  }

  /** Exposes up to `count` more pictures. True once all of them are there. */
  add(count: number): boolean {
    const { gl } = this;
    const take = this.take;
    if (!take) return true;
    const { main, deep } = this.programs;
    const { shot, w, h, q, few, pass, sum, maps, lampAxes } = take;
    const [lampStep = 1, openStep = 1, glossStep = 1, roomStep = 1] =
      take.steps;
    const { lamp, room, parts, moving } = shot;
    const { samples } = q;
    const wall = this.targets.get("room");
    this.wield(main);
    for (const [unit, name, kind, tex] of [
      [0, "uLampMap", gl.TEXTURE_2D, maps.lamp],
      [2, "uDomeMap", gl.TEXTURE_2D_ARRAY, maps.dome],
      [3, "uPlate", gl.TEXTURE_2D_ARRAY, this.sheets[0]],
      [4, "uWords", gl.TEXTURE_2D_ARRAY, this.sheets[1]],
      [5, "uGrain", gl.TEXTURE_2D, this.grain],
      [7, "uWear", gl.TEXTURE_2D, this.wear],
      [8, "uAround", gl.TEXTURE_2D, wall?.tex ?? null],
    ] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(kind, tex);
      gl.uniform1i(main.u(name), unit);
    }
    // Uploads and copies use a unit of their own from here on, so these stay as they are.
    gl.activeTexture(gl.TEXTURE6);
    gl.disable(gl.CULL_FACE);

    const end = Math.min(samples, take.done + Math.max(1, count));
    for (let i = take.done; i < end; i++) {
      const within = moving && samples > 1 ? shutter((i + 0.5) / samples) : 0;
      // Also in the very middle: the bodies are where the picture before has left them.
      if (moving && samples > 1) take.bodies = this.load(parts(within));
      const glass = shot.lens(within);
      const cam = basis(glass.eye, glass.to, glass.roll ?? 0);
      const sharp = dot(sub(glass.eye, glass.focus), cam.back);
      const tan = Math.tan((glass.angle * Math.PI) / 360);
      // Each of these runs through its own row of numbers, in its own order, so that none follows another.
      const [jx, jy] = spread(i, 1);
      const [la, lb] = spread((i * lampStep) % samples, 2);
      const [oa, ob] = spread((i * openStep) % samples, 3);

      const from = add(
        lamp.at,
        add(
          // With a few pictures the shadows are soft by themselves, and the lamp hardly has to move.
          mul(lampAxes.right, (la * 2 - 1) * lamp.half * (few ? 0.3 : 1)),
          mul(lampAxes.up, (lb * 2 - 1) * lamp.half * (few ? 0.3 : 1)),
        ),
      );
      const away = len(sub(from, lamp.aim));
      const [near, far] = [
        Math.max(0.05, away - lamp.cover * 1.75),
        away + lamp.cover * 1.75,
      ];
      const reach = (lamp.cover * near) / away;
      const lampSee = lens(
        from,
        basis(from, lamp.aim, few ? 0 : i * 2.399),
        [-reach, reach, -reach, reach],
        near,
        far,
      );

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      this.wield(deep);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.1, 2);
      this.shade(maps.fbos[0], maps.size, lampSee, "lamp");
      const domes = Array.from({ length: q.domes }, (_, k) => {
        // All around, evenly: a spiral from the top to the bottom.
        const n = i * q.domes + k;
        const all = samples * q.domes;
        const place = (n * roomStep) % all;
        const y = 1 - (2 * (place + 0.5)) / all;
        const r = Math.sqrt(1 - y * y);
        const a = place * 2.3999632;
        const to: V3 = [r * Math.cos(a), y, r * Math.sin(a)];
        const eye = add(lamp.aim, mul(to, lamp.cover * 2));
        const see = beam(
          eye,
          basis(eye, lamp.aim, few ? 0 : i * 1.7),
          lamp.cover,
          0.1,
          lamp.cover * 4,
        );
        this.shade(maps.fbos[1 + k], maps.small, see, "room");
        return { to, see };
      });
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // A few pictures would show the edges of what is not sharp several times. They get a smaller opening.
      const wide = Math.sqrt(oa) * glass.open * (few ? 0.35 : 1);
      const [ox, oy] = [
        wide * Math.cos(ob * Math.PI * 2),
        wide * Math.sin(ob * Math.PI * 2),
      ];
      const eye = add(glass.eye, add(mul(cam.right, ox), mul(cam.up, oy)));
      // A narrow picture is taken from far away.
      const distance = len(sub(glass.eye, glass.to));
      const n = 0.03 * distance;
      const [hh, ww] = [tan * n, (tan * n * w) / h];
      const dx = (ww * (jx - 0.5) * 2) / w - (ox * n) / sharp;
      const dy = (hh * (jy - 0.5) * 2) / h - (oy * n) / sharp;
      const see = lens(
        eye,
        cam,
        [dx - ww, dx + ww, dy - hh, dy + hh],
        n,
        distance + 90,
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, pass.fbo);
      gl.viewport(0, 0, w, h);
      gl.clearColor(...room.back, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Depth first, so that only what is seen is lit.
      gl.colorMask(false, false, false, false);
      gl.uniformMatrix4fv(deep.u("uSee"), false, see);
      this.draw("all");
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);

      this.wield(main);
      gl.uniformMatrix4fv(main.u("uSee"), false, see);
      gl.uniformMatrix4fv(main.u("uLampSee"), false, lampSee);
      this.v3("uEye", eye);
      this.v3("uLamp", from);
      const blocks = shot.blocks(within).slice(0, 3);
      gl.uniform1i(main.u("uBlocks"), blocks.length);
      blocks.forEach((b, k) => {
        gl.uniform4f(main.u(`uBlockAt[${k}]`), ...b.at, b.yaw);
        this.v3(`uBlockHalf[${k}]`, b.half);
        this.v3(`uBlockColour[${k}]`, b.colour);
      });
      // Every picture mirrors a little beside the last one. A few would show the room several times: they blur it instead.
      const [ga, gb] = spread((i * glossStep) % samples, 4);
      const gloss = Math.sqrt(ga);
      gl.uniform2f(
        main.u("uGloss"),
        few ? -9 : gloss * Math.cos(gb * Math.PI * 2),
        few ? 0 : gloss * Math.sin(gb * Math.PI * 2),
      );
      gl.uniform2f(
        main.u("uLampForm"),
        lamp.fall,
        (2 * lamp.cover) / maps.size,
      );
      domes.forEach((d, k) => {
        this.v3(`uDomeTo[${k}]`, d.to);
        gl.uniformMatrix4fv(main.u(`uDomeSee[${k}]`), false, d.see);
      });
      // Turned from picture to picture and never from pixel to pixel: that would show as grain while it plays.
      gl.uniform1f(main.u("uTurn"), (i * 0.381966) % 1);
      this.draw("all");

      gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.copy(pass.tex, 1);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      if (i % 16 === 15) gl.flush();
    }
    take.done = end;
    gl.activeTexture(gl.TEXTURE0);
    return end >= samples;
  }

  /** Develops what has been exposed so far. */
  show() {
    const { gl } = this;
    const take = this.take;
    if (!take || take.done < 1) return;
    const { develop } = this.programs;
    const { w, h, sum } = take;
    const { bloom, vignette } = take.shot;
    const [gw, gh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const last = Math.floor(Math.log2(Math.max(gw, gh)));
    const glow = this.target("glow", gw, gh, gl.RGBA16F, false, last + 1);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, glow.fbo);
    gl.viewport(0, 0, gw, gh);
    this.copy(sum.tex, 1 / take.done);
    gl.bindTexture(gl.TEXTURE_2D, glow.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    this.wield(develop);
    gl.uniform1i(develop.u("uGlow"), 6);
    gl.uniform1f(develop.u("uGain"), 1 / take.done);
    gl.uniform1f(develop.u("uLast"), last);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sum.tex);
    gl.uniform1i(develop.u("uTex"), 0);
    gl.uniform4f(
      develop.u("uForm"),
      bloom,
      vignette,
      Math.max(1, w / h),
      Math.max(1, h / w),
    );
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  /**
   * Draws shots once, too small to see, with the settings of a film that plays and of one that stands still. A graphics card
   * only makes a program ready for a kind of picture when it first draws one: without this the film would stutter there.
   */
  rehearse(shots: readonly Shot[], qualities: readonly Quality[]) {
    const { gl } = this;
    for (const q of qualities)
      for (const shot of shots) {
        this.begin({ ...shot, moving: false }, 32, 32, q);
        this.add(1);
        this.show();
      }
    this.take = null;
    if (this.fence) gl.deleteSync(this.fence);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }

  private fence: WebGLSync | null = null;
  /** Whether the graphics card is through with the rehearsal. Asking does not hold the page up. */
  get rehearsed() {
    const { gl, fence } = this;
    if (!fence || gl.isContextLost()) return true;
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED)
      return false;
    gl.deleteSync(fence);
    this.fence = null;
    return true;
  }

  private empty = false;
  /** Waits until the picture is really there, and looks whether it is. */
  finish() {
    const { gl } = this;
    const dot = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    // This canvas is opaque. A card that has let go of it reads nothing, long before the browser says so.
    if (!dot[3]) this.empty = true;
    const error = gl.getError();
    if (error && error !== gl.CONTEXT_LOST_WEBGL && !this.lost)
      throw new Error(`WebGL error ${error}`);
  }

  private seen = false;
  /**
   * Hands over the first picture of an export. When the graphics card has started anew before this canvas was there,
   * the browser leaves that picture out without a word and takes the next one. So it is put up twice, two refreshes
   * apart. Returns how to call that off.
   */
  settle(done: () => void, fail: (error: unknown) => void) {
    if (this.seen) return done();
    return refreshed(() => {
      try {
        this.show();
        this.finish();
        if (this.lost) throw new Error(EMPTY);
        this.seen = true;
        done();
      } catch (error) {
        fail(error);
      }
    });
  }

  get lost() {
    return this.empty || this.gl.isContextLost();
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private copy(tex: WebGLTexture, gain: number) {
    const { gl } = this;
    const { copy } = this.programs;
    this.wield(copy);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(copy.u("uTex"), 6);
    gl.uniform1f(copy.u("uGain"), gain);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
