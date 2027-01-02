import { PILE } from "./mesh";
import { NOISE, PILE_NOISE } from "./noise";

/** What a body is made of. Each kind has a program of its own. */
export type Kind = "plain" | "wall" | "cover" | "foil";

/** Where everything lies on the wall. The stripe runs along `uAlong.xy` and is as wide as `uAlong.zw` says. */
const PLACE = `
uniform vec4 uAlong;      // unit vector along the stripe, unit vector across it
uniform vec4 uStripe;     // its length, half its width, radius of the roller, seconds since the start
uniform vec4 uTape;       // where the tape begins and ends along the stripe, how far it reaches up and down from the middle
uniform vec4 uBox;        // the part of the wall that is in the picture: left, bottom, right, top
uniform vec4 uStencilBox; // middle and half size of the letters
vec2 onStripe(vec2 p){ return vec2(dot(p, uAlong.xy) + uStripe.x * .5, dot(p, uAlong.zw)); }
vec2 stencilAt(vec2 p){ vec2 q = (p - uStencilBox.xy) / (2. * uStencilBox.zw); return vec2(q.x + .5, .5 - q.y); }
vec2 coatAt(vec2 p){ return (p - uBox.xy) / (uBox.zw - uBox.xy); }
`;
const TAPE = `
// How far a point lies inside the tape. It is crepe, torn off at both ends.
float inTape(vec2 q){
  float side = min(q.x - uTape.x, uTape.y - q.x); if (side < -.2) return side;
  float torn = (q.y > 0. ? uTape.z : uTape.w) + (g2(vec2(q.x * 7., 3.3 + step(0., q.y) * 5.)) - .5) * .16 + (g2(vec2(q.x * 26., q.y)) - .5) * .05 - abs(q.y);
  return min(torn, side);
}
float crepe(vec2 q){ return .7 * web(vec2(q.x * 1.7 + g2(q * 2.3) * 1.2, q.y * 15.)) + .3 * g2(vec2(q.x * 14., q.y * 52.)); }
`;

/** How wide the dents are that the pile leaves in the paint, against half the length of the roller: four millimetres for one of eighteen centimetres. */
const DENT = 0.044;

const HEAD = `#version 300 es
#define DENT ${DENT}
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;
precision highp sampler2DArrayShadow;
`;

const defines = (kind: Kind) => `#define ${kind.toUpperCase()}\n`;

export const bodyVert = (kind: Kind) => `${HEAD}${defines(kind)}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec2 aUv;
layout(location=3) in mat4 iAt;
layout(location=7) in vec4 iColour;
layout(location=8) in vec4 iSkin;
layout(location=9) in vec4 iOwn;
layout(location=10) in vec4 iField;
uniform mat4 uSee; uniform vec4 uAlong;
invariant gl_Position;
out vec3 vPos; out vec3 vNor; out vec3 vLocal; out vec2 vUv;
flat out vec4 vColour; flat out vec4 vSkin; flat out vec4 vOwn; flat out mat3 vTurn; flat out vec3 vFlat;
void main(){
  vec3 q = aPos, n = aNor;
#ifdef FOIL
  // Stuck to the wall ahead of a line, rolled up behind it. The line runs over the letter from one corner to the other.
  vec2 at = aPos.xy * iField.zw, d = vec2(cos(iOwn.y), sin(iOwn.y));
  vUv = at + iField.xy; q = vec3(at, 0.);
  float m = dot(at, d), w = iOwn.x - m, r = iOwn.z;
  if (w > 0.) {
    float most = mix(2.15, 2.86, iOwn.w), a = min(w / r, most), rest = max(w - r * most, 0.);
    q = vec3(at + d * (iOwn.x - r * sin(a) - rest * cos(a) - m), r * (1. - cos(a)) + rest * sin(a));
    n = vec3(d * sin(a), cos(a));
  }
#else
  vUv = aUv;
#endif
  vec4 p = iAt * vec4(q, 1.);
#ifdef COVER
  // The pile gives way where it is pressed against the wall, and bulges out in front and behind.
  float low = .004 - p.z;
  if (low > 0.) { p.z = .004; p.xy += uAlong.xy * sign(dot(p.xy - iAt[3].xy, uAlong.xy)) * low * .55; }
#endif
  vPos = p.xyz; vTurn = mat3(iAt); vNor = vTurn * n; vLocal = aPos; vFlat = abs(aNor);
  vColour = iColour; vSkin = iSkin; vOwn = iOwn;
  gl_Position = uSee * p;
}`;

export const deepFrag = (kind: Kind) =>
  kind === "foil"
    ? `${HEAD}${NOISE}${PLACE}${TAPE}in vec2 vUv; flat in vec4 vOwn; uniform sampler2D uStencil;
void main(){ if ((vOwn.w > .5 ? inTape(onStripe(vUv)) : texture(uStencil, stencilAt(vUv)).r) < 0.) discard; }`
    : `#version 300 es
precision mediump float;
void main(){}`;

/**
 * Light is one lamp and the room around it. Shadows of the lamp get softer with the distance to what casts them.
 * Where only a few pictures are averaged, every one of them spreads the points of its shadows itself.
 */
export const bodyFrag = (kind: Kind) => `${HEAD}${defines(kind)}
in vec3 vPos; in vec3 vNor; in vec3 vLocal; in vec2 vUv;
flat in vec4 vColour; flat in vec4 vSkin; flat in vec4 vOwn; flat in mat3 vTurn; flat in vec3 vFlat;
uniform vec3 uEye, uLamp, uLampHome, uLampColour, uAim;
uniform vec2 uLampForm;   // how it gives out, size of a shadow texel
uniform vec3 uSoft;       // size of the lamp, cover, points of the shadow
uniform vec4 uCore;       // middle and size of what throws the shadows
uniform mat4 uLampSee; uniform sampler2DShadow uLampMap;
uniform int uDomes; uniform vec3 uDomeTo[4]; uniform mat4 uDomeSee[4]; uniform sampler2DArrayShadow uDomeMap;
uniform vec2 uDomeForm;   // size of a texel, how far a point is moved
uniform vec3 uSky, uSide, uFloor, uBack; uniform int uBoards; uniform vec3 uBoardTo[6], uBoardX[6], uBoardY[6]; uniform vec4 uBoardColour[6];
uniform vec3 uPaneOn, uPaneX, uPaneY; uniform vec4 uPane; uniform float uPaneSoft, uDim; uniform int uTaps;
uniform sampler2DArray uPrint; uniform sampler2D uGrain, uCoat, uStencil; uniform float uTurn;
uniform vec4 uPage[2]; uniform vec4 uPageAxes[2]; uniform vec3 uInk, uPaint, uTapeColour; uniform float uFade;
uniform vec4 uPanes;      // the window behind the camera as the wet paint shows it: its lower left corner, width and height
uniform vec4 uRoll;       // the roller as the wet paint mirrors it: where along the stripe, how high, half its length, how wet
out vec4 outColour;
${NOISE}${PLACE}
#ifdef FOIL
${TAPE}
#endif
#ifdef COVER
${PILE_NOISE}
#endif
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
vec3 walls(vec3 d, float r){
  float w = mix(.1, .8, r), h = d.y;
  return mix(mix(uSide, uSky, smoothstep(-w*.4, w, h)), uFloor, smoothstep(w*.4, -w, h));
}
vec3 around(vec3 d, float r){
  vec3 c = walls(d, r);
  for (int i = 0; i < uBoards; i++) {
    float t = dot(d, uBoardTo[i]);
    if (t <= .02) continue;
    vec2 p = abs(vec2(dot(d, uBoardX[i]), dot(d, uBoardY[i])) / t), e = vec2(uBoardColour[i].w + r * 1.1);
    vec2 q = smoothstep(1. + e, max(1. - e, vec2(-.4)), p);
    c += uBoardColour[i].rgb * q.x * q.y;
  }
  return c;
}
// Two panes beside each other, soft at their edges. How much of them a surface shows, from 0 to 1.
float glare(vec3 d, float r){
  if (d.z < .05) return 0.;
  vec2 q = d.xy / d.z - uPanes.xy; q.x += q.y * .22;
  float soft = .02 + r * r * 1.4 + r * .08, bar = uPanes.z * .045, x = min(min(q.x, uPanes.z - q.x), abs(q.x - uPanes.z * .5) - bar), y = min(q.y, uPanes.w - q.y);
  return smoothstep(-soft, soft, x) * smoothstep(-soft, soft, y) / (1. + r * r * 9.);
}
// Light on wet paint: first the paint gets lighter and stays as full in colour, only the middle is nearly white.
vec3 gleam(vec3 c, float g){
  vec3 full = pow(uPaint / max(max(uPaint.r, uPaint.g), max(uPaint.b, .001)), vec3(.4)); float low = min(full.r, min(full.g, full.b));
  full -= low * .6 * (1. - (full - low) / max(1. - low, .001));
  c = mix(c, max(c, full), smoothstep(0., .55, g));
  return mix(c, mix(full, vec3(1), .9) * 1.06, smoothstep(.42, .95, g));
}
// How much of the lamp comes through the window: the bars throw their shadow over everything the light reaches.
float pane(vec3 p){
  if (uPane.w < .5) return 1.;
  vec3 n = normalize(uAim - uLampHome), q = uLamp + (p - uLamp) * dot(uPaneOn - uLamp, n) / dot(p - uLamp, n) - uPaneOn;
  vec2 c = vec2(dot(q, uPaneX), dot(q, uPaneY)), soft = vec2(uPaneSoft * length(uPaneX), uPaneSoft * length(uPaneY)) + .004;
  vec2 edge = smoothstep(1. + soft, 1. - soft, abs(c));
  vec2 cell = (c * .5 + .5) * uPane.xy, near = abs(cell - round(cell)) / uPane.xy * 2.;
  vec2 bar = vec2(uPane.z * length(uPaneX), uPane.z * length(uPaneY)), open = smoothstep(bar - soft, bar + soft, near);
  // The rim of the window is not a bar.
  open = mix(open, vec2(1), step(1. - 1. / uPane.xy * .9, abs(c)));
  return mix(uDim, 1., edge.x * edge.y * open.x * open.y);
}
float lampOn(vec3 p, vec3 n, vec3 to, float far, float turn){
  float t = uLampForm.y * far / length(uLamp - uAim);
  p += n * t * (.8 + 1.6 * (1. - max(dot(n, to), 0.)));
  vec4 s = uLampSee * vec4(p, 1.);
  vec3 q = s.xyz / s.w * .5 + .5;
  if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) return 1.;
#ifdef WALL
  int points = int(uSoft.z);
  // How far away the edge is that throws this shadow. Guessed from the place alone, so that it never jumps from one point to the next.
  float gap = max(length(p - uCore.xyz) - uCore.w, .1);
#else
  int points = uSoft.z < 2. ? int(uSoft.z) : int(uSoft.z * .55);
  float gap = .4;
#endif
  if (points < 2) return texture(uLampMap, vec3(q.xy, q.z - .00003));
  vec3 a, b; axes(to, a, b);
  float edge = clamp(uSoft.x * gap / max(far - gap, 1.), t * .9, .6);
  float open = 0.;
  for (int i = 0; i < points; i++) {
    vec4 e = uLampSee * vec4(beside(p, n, to, a, b, disc(i, points, turn) * edge), 1.);
    vec3 u = e.xyz / e.w * .5 + .5;
    open += texture(uLampMap, vec3(u.xy, u.z - .00003));
  }
  return open / float(points);
}
void main(){
  vec3 V = normalize(uEye - vPos), flat3 = normalize(vNor), N = flat3;
  vec3 base = vColour.rgb; float rough = vColour.a, metal = vSkin.x, lit = 1., wet = 0., deep = 1.;
  float turn = uTurn;

#ifdef FOIL
  // Nothing but the letter is left of the sheet.
  bool crape = vOwn.w > .5; vec2 cut = stencilAt(vUv), q = onStripe(vUv); float d = crape ? inTape(q) : texture(uStencil, cut).r;
  if (d < 0.) discard;
  bool face = dot(flat3, V) > 0.;
  vec2 e = 1.5 * (uBox.zw - uBox.xy) / vec2(textureSize(uCoat, 0)), at = coatAt(vUv), t = e / (uBox.zw - uBox.xy), slope = vec2(0);
  if (!face) { N = flat3 = -flat3; base = mix(base, vec3(dot(base, vec3(.333))), .5) * .93; rough = .5; }
  if (crape) {
    float o = .006, a = crepe(q); vec2 g = vec2(crepe(q + vec2(o, 0)) - a, crepe(q + vec2(0, o)) - a) / o * (face ? .0042 : .002);
    slope = uAlong.xy * g.x + uAlong.zw * g.y; base = uTapeColour * (face ? .9 + .14 * a : .86); rough = .6;
  }
  if (face) {
    float k = texture(uCoat, at).a, on = smoothstep(.12, .5, k);
    slope = slope * (1. - .7 * on) + vec2(texture(uCoat, at + vec2(t.x, 0)).a - texture(uCoat, at - vec2(t.x, 0)).a, texture(uCoat, at + vec2(0, t.y)).a - texture(uCoat, at - vec2(0, t.y)).a) * .012 / (2. * e);
    if (!crape) {
      vec2 s = .006 / (2. * uStencilBox.zw), rim = vec2(texture(uStencil, cut + vec2(s.x, 0)).r - texture(uStencil, cut - vec2(s.x, 0)).r, texture(uStencil, cut - vec2(0, s.y)).r - texture(uStencil, cut + vec2(0, s.y)).r) / .012;
      slope += rim * .8 * smoothstep(.022, .004, d);
    }
    base = mix(base, uPaint * .92, on); rough = mix(rough, .16, on);
  }
  N = normalize(N - vTurn * vec3(slope, 0.) * (face ? 1. : -1.));
#endif
#ifdef WALL
  vec2 span = uBox.zw - uBox.xy, e = span / vec2(textureSize(uCoat, 0)), at = coatAt(vPos.xy), t = e / span;
  vec4 k = texture(uCoat, at, -.5);
  vec2 slope = vec2(texture(uCoat, at + vec2(t.x, 0), -.5).r - texture(uCoat, at - vec2(t.x, 0), -.5).r, texture(uCoat, at + vec2(0, t.y), -.5).r - texture(uCoat, at - vec2(0, t.y), -.5).r) / (2. * e);
  N = normalize(vec3(-slope, 1.));
  vec2 q = onStripe(vPos.xy);
  base *= .97 + .06 * g2(vPos.xy * .6 + 4.);
  vec2 px = dFdx(vPos.xy) * .66, py = dFdy(vPos.xy) * .66;
  for (int i = 0; i < 2; i++) {
    mat2 turned = mat2(uPageAxes[i].xz, uPageAxes[i].yw); vec2 half2 = vec2(.5, -.5) / uPage[i].zw, u = turned * (vPos.xy - uPage[i].xy) * half2 + .5;
    if (max(abs(u.x - .5), abs(u.y - .5)) < .5) base = mix(base, uInk, textureGrad(uPrint, vec3(u, i), turned * px * half2, turned * py * half2).r * .96);
  }
  float film = smoothstep(.15, .6, k.g); wet = k.b * film;
  base = mix(base, uPaint * mix(1., .9, k.b), film); rough = mix(rough, mix(.42, .07, k.b), film);
  // Too far away to see the dents, they only blur what the paint mirrors.
  rough += .16 * film * smoothstep(3.5, 1.5, DENT * uStripe.y / max(length(dFdx(vPos.xy)), length(dFdy(vPos.xy))));
  // What stands up from the wall throws a small shadow of its own.
  vec3 toLamp = normalize(uLamp - vPos); vec2 way = toLamp.xy / max(toLamp.z, .2) / span;
  for (int i = 1; i < 6; i++) { float z = .0032 * float(i * i); lit = min(lit, 1. - smoothstep(0., .004 + z * .4, texture(uCoat, at + way * z, 0.).r - k.r - z)); }
#endif
#ifdef COVER
  float r = uStripe.z, one = .0025;
  vec2 du = vec2(one / (6.2831853 * r), 0), dv = vec2(0, one);
  float h = pile(vUv, r), f = threads(vUv, r);
  wet = vOwn.x;
  // Wet, the threads clot and shine. Once the paint runs short they stand up again, and their tips are pale.
  vec2 slope = vec2(pile(vUv + du, r) - h, pile(vUv + dv, r) - h) / one * ${PILE} * .62 + vec2(threads(vUv + du, r) - f, threads(vUv + dv, r) - f) / one * mix(.012, .006, wet);
  vec3 axis = normalize(vTurn * vec3(0,1,0)), round3 = cross(axis, flat3);
  float side = 1. - abs(dot(flat3, axis));
  N = normalize(N - (round3 * slope.x + axis * slope.y) * smoothstep(0., .4, side));
  float tips = smoothstep(.3, .75, h * .6 + f * .4);
  float up = smoothstep(.22, .62, h);
  // Light that gets in between the threads comes out of them more coloured than before.
  base = mix(base * mix(vec3(1), base, .75), base, up * .8 + .2 * f);
  base = mix(base, mix(base, vec3(.9, .84, .78), .09), (1. - wet) * tips);
  deep = mix(.62, 1., up) * mix(mix(.8, 1., f), 1., wet * .6); rough = mix(.66, .2, wet);
#endif
#ifdef PLAIN
  if (vSkin.y > 0.) {
    vec2 uv = (vFlat.z > .6 ? vLocal.xy : vFlat.x > .6 ? vLocal.yz : vLocal.xz) * vSkin.z;
    vec3 g = texture(uGrain, uv).rgb * 2. - 1.;
    vec3 d = vFlat.z > .6 ? vec3(g.xy, 0) : vFlat.x > .6 ? vec3(0, g.xy) : vec3(g.x, 0, g.y);
    N = normalize(N - vTurn * d * vSkin.y); rough = clamp(rough + g.z * vSkin.y * .6, .06, 1.);
  }
  if (vSkin.w > 0.) {
    // Whoever paints gets paint on everything.
    float m = n2(vUv * vec2(7., 5.) + vOwn.xy) * .6 + n2(vUv * vec2(19., 13.) + vOwn.xy) * .4, on = smoothstep(0., .03, m - 1. + vSkin.w * smoothstep(vOwn.w, vOwn.z, vUv.y));
    base = mix(base, uPaint, on); metal *= 1. - on; rough = mix(rough, .2, on);
  }
#endif
  vec3 F0 = mix(vec3(.04), base, metal), body = base * (1. - metal), c = vec3(0);
  float nv = max(dot(N, V), .02), a2 = pow(max(rough * rough, .004), 2.);

  // The lamp.
  vec3 to = uLamp - vPos; float far = length(to); vec3 L = to / far;
  float nl = dot(N, L);
  if (nl > 0. && dot(flat3, L) > 0.) {
    float s = pane(vPos) * lit;
    if (s > .001) s *= lampOn(vPos, flat3, L, far, turn);
    float ref = length(uLamp - uAim);
    s *= mix(1., ref*ref / (far*far), uLampForm.x);
    vec3 H = normalize(L + V);
    float nh = max(dot(N, H), 0.), dd = nh*nh*(a2 - 1.) + 1., k = (rough + 1.)*(rough + 1.) / 8., d = a2 / (dd*dd);
    float shine = d / ((nl*(1.-k) + k) * (nv*(1.-k) + k)) * .25;
    vec3 F = F0 + (1. - F0) * pow(1. - max(dot(V, H), 0.), 5.);
    c += (body * (1. - F) + shine * F) * uLampColour * nl * s;
  }
  // The room: light from a few directions, and what the surface mirrors of it.
  float open = 0., facing = 0.; vec3 fill = vec3(0);
#ifdef WALL
  int taps = uTaps; float wide = uDomeForm.y * 2.6;
#else
  int taps = max(1, uTaps / 2); float wide = uDomeForm.y;
#endif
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
    fill += around(d, 1.) * nd * s; open += s; facing += 1.;
  }
  c += body * fill * deep * 4. / float(uDomes);
  vec3 Fr = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.), R = reflect(-V, N), room = around(R, rough); float shown = 0.;
#ifdef WALL
  if (wet > .05) {
    room = mix(room, walls(R, rough), film); shown = glare(R, rough) * wet * wet;
    // Wet paint shows the roller that has just left it.
    vec2 o = vec2(q.x - uRoll.x, -uRoll.y), w = vec2(dot(R.xy, uAlong.xy), R.z); float l = length(w); w /= l;
    float b = dot(o, w), g = b*b - dot(o, o) + uStripe.z * uStripe.z;
    if (g > 0. && -b > 0.) { float across = q.y + dot(R.xy, uAlong.zw) / l * (-b - sqrt(g)), hides = smoothstep(0., .12, g) * smoothstep(uRoll.z + .05, uRoll.z - .05, abs(across)); room = mix(room, uPaint * .22 * uSide, hides); shown *= 1. - hides; }
  }
#endif
  #ifdef COVER
  shown = glare(R, rough) * wet * .75;
#endif
  c += Fr * room * deep * (facing > 0. ? .15 + .85 * open / facing : .15);
  if (shown > 0.) c = gleam(c, shown);
#ifdef WALL
  c = mix(c, uBack, smoothstep(uFade * .3, uFade, length(vPos - uAim)));
#endif
  outColour = vec4(min(c, vec3(4)), 1);
}`;

export const FULL = `#version 300 es
out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0, 1); }`;

/**
 * The wall and the paint on it as a relief: height, how much paint, how wet it is, and what of it stuck to the foil.
 * It depends on nothing but the second, and it is worked out once for every picture, for the part of the wall in view.
 */
export const COAT = `${HEAD}
in vec2 vUv; out vec4 o;
uniform sampler2D uStencil, uWay;
uniform vec4 uSpan;    // the stretch the table is for, where the second stroke sets in, how far it goes before it covers, 0 if there is none
uniform vec4 uDrip;    // where it starts on the wall, how long it is, how fat
uniform vec4 uSwell;   // where the paint wells up along the stripe, how much, height of the wet edge at the roller, where that is
uniform float uDents;  // how deep the roller marks are
${NOISE}${PLACE}${TAPE}
vec4 passed(float s){
  int n = textureSize(uWay, 0).x; float x = clamp((s - uSpan.x) / (uSpan.y - uSpan.x), 0., 1.) * float(n - 1); int i = min(int(x), n - 2);
  return mix(texelFetch(uWay, ivec2(i, 0), 0), texelFetch(uWay, ivec2(i + 1, 0), 0), x - float(i));
}
float hill(float x, float w){ return exp(-x*x / (w*w)); }
float lip(float x){ x = 1. - clamp(x, 0., 1.); return sqrt(1. - x*x); }
void main(){
  vec2 p = mix(uBox.xy, uBox.zw, vUv), q = onStripe(p), r1 = TURN * q, r2 = TURN * r1; float s = q.x, c = q.y, now = uStripe.w;
  // The wall has been painted before, and not only once.
  float broad = (g2(p * .7 + 7.) * .6 + g2(r1 * 1.9) * .4) * .05, skin = g2(r1 * 6.3) * .5 + g2(r2 * 13.1 + 3.) * .5;
  float wall = broad + skin * .019 + g2(r1 * 31.) * .0022;
  float h = wall, paint = 0., wet = 1., stuck = 0., dent = DENT * uStripe.y;

  // The edge of the paint is never quite straight, but the wet film draws it smooth.
  float ragged = (g2(vec2(c * 1.3, 1.7)) - .5) * .16 + (g2(vec2(c * 5.3, s * 2.)) - .5) * .07 + (g2(vec2(c * 21., s * 9.)) - .5) * .035;
  vec4 w = passed(s + ragged); float age1 = now - w.x, age2 = now - w.y;
  float side = uStripe.y - abs(c) + (g2(vec2(s * .9, 4. + sign(c) * 3.)) - .5) * .1 + (g2(q * vec2(2.7, 2.) + 2.) - .5) * .04 + (g2(q * vec2(12., 7.)) - .5) * .02 + (g2(r1 * 37.) - .5) * .012;
  float start = s + .17 + ragged, rim = min(side, start);
  if (max(age1, uSpan.w > 0. ? age2 : -1.) > 0. && rim > -.04) {
    // Where the roller is short of paint, only what stands up catches any, drawn out along the way.
    float catches = g2(q * vec2(1.3, 6.)) * .30 + g2(q * vec2(4.6, 17.) + 9.) * .24 + (1. - skin) * .26 + g2(q * vec2(20., 44.)) * .20;
    float load = w.z * smoothstep(-.12, .3, side - .1 + w.z * .42);
    float holds = load * 1.34 - .04 - (.5 + (catches - .5) * 2.4);
    float t1 = age1 > 0. ? lip(rim / .06) * smoothstep(0., .2, holds) * step(0., rim) : 0., age = age1 > 0. ? age1 : age2, rich = w.z;
    float fat = .55 + .9 * g2(vec2(s * 1.4, sign(c) * 9.));
    float body = t1 * mix(.007, .022, load), edge = (.017 * hill(side - .11, .09) + .014 * hill(start - .12, .09)) * fat * load;
    paint = t1;
    if (uSpan.w > 0. && age2 > 0.) {
      // The second stroke lays a thick coat over the thin one and presses the paint out at its edges.
      float q2 = lip((side + .03) / .07) * step(-.03, side), into = s - uSpan.z, over = q2 * smoothstep(0., .6, into / uSpan.w - catches + .3);
      float thick = q2 * smoothstep(-.1, 2.2, into);
      body = max(mix(body, .034, thick), over * mix(.02, .034, thick)); edge = mix(edge, .034 * hill(side - .1, .09) * fat, thick);
      paint = max(paint, over); age = mix(age, age2, q2 * smoothstep(-.2, 2.6, into + (catches - .5) * 1.6)); rich = mix(max(rich, over), 1.25, thick);
    }
    // The film fills the wall in. What the pile pulls out of it sinks back into long, low waves.
    float fresh = exp(-max(age, 0.) / .4), dry = smoothstep(.5, mix(5., 8.5, smoothstep(1., 1.25, rich)), age), cover = clamp(paint * rich, 0., 1.);
    // What the pile leaves behind: flat round dents of one size, and long faint tracks the way it went. A thick coat levels out more.
    float peel = (g2(r1 / dent) + g2(r2 / dent + 5.)) * .5 * smoothstep(1.5, 3.5, dent / length(dFdx(p))) * mix(1., .4, dry) * mix(1., .55, smoothstep(1., 1.25, rich));
    float tracks = g2(vec2(c * 2.2, s * .2 + 3.)) * .0045 + g2(vec2(c * 9. + g2(q * 1.7) * 1.4, s * 1.3)) * .003 * fresh;
    h = mix(wall, broad * .35 + .025, cover);
    body += (peel * .029 * dent + tracks) * uDents * rich * paint + edge * paint;
    body += uSwell.y * hill(s - uSwell.x, .1) * (.4 + 1.1 * g2(vec2(c * 1.7, 2.))) * paint * step(s, uSwell.x + .25);
    body += uSwell.z * exp(-max(uSwell.w - s, 0.) / .06) * paint * step(s, uSwell.w + .02);

    // The letters: no paint gets under the foil, and against its edge the paint stands a little higher.
    float d = texture(uStencil, stencilAt(p)).r; vec2 away = abs(p - uStencilBox.xy); if (away.x > uStencilBox.z || away.y > uStencilBox.w) d = -1.;
    float tape = inTape(q); d = max(d, tape);
    float beads = g2(r1 * vec2(4.2, 5.)) * .40 + g2(r2 * 11.) * .36 + g2(q * 29.) * .24;
    stuck = tape > 0. ? paint : rim > 0. ? smoothstep(0., .07, min(rich, 1.25) * .14 + .235 - beads + .22 * exp(-max(d, 0.) / .045)) : 0.;
    h = mix(wall, h + body + .008 * hill(d + .035, .035) * paint, smoothstep(.004, -.012, d));
    paint *= smoothstep(.0035, -.0035, d);
    wet = 1. - .75 * dry;
  }

  if (uDrip.z > 0.) {
    vec2 r = p - uDrip.xy; float y = -r.y, x = r.x + (g2(vec2(y * 1.3, 1.)) - .5) * .06, f = uDrip.w;
    float thin = f * (.5 + .5 * smoothstep(.6, 0., uDrip.z - y) + 1.7 * exp(-max(y, 0.) / .08)) - abs(x), ball = f * 1.12 - length(vec2(x, (y - uDrip.z) * .72));
    float in2 = y > uDrip.z ? ball : y > -.12 ? max(thin, ball) : -1.;
    if (in2 > 0.) { float up = lip(in2 / f) * f * .7; h = max(h, wall + up); paint = max(paint, smoothstep(0., .012, in2)); wet = mix(wet, 1., smoothstep(0., .02, in2)); }
  }
  o = vec4(h, paint, wet, stuck);
}`;

export const COPY = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform float uGain; out vec4 o;
void main(){ o = texture(uTex, vUv) * uGain; }`;

/** From light to the picture: a little glow of the lens, darker corners, and a curve that only bends what is brighter than paper. */
export const DEVELOP = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex, uGlow; uniform vec4 uForm; uniform float uGain, uSteps; out vec4 o;
float speckle(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
vec4 cubic(float v){ vec4 n = vec4(1,2,3,4) - v, s = n*n*n; float y = s.y - 4.*s.x, z = s.z - 4.*s.y + 6.*s.x; return vec4(s.x, y, z, 6. - s.x - y - z)/6.; }
vec3 wide(float l){
  l = min(l, uSteps);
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
