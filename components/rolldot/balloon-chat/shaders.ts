/** How many balloons a surface can show a reflection of. */
export const MOST = 8;
export const STATES = 7;
/** Width of the pictures the points of the net are kept in. */
export const ROW = 1024;

/** Puts a point of the foil in its place: between two fillings, leaning, on its cord. */
export const VERT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location=0) in vec4 aPoint; // place on the flat foil, how far along from the tail, 1 for the welded rim
layout(location=1) in vec3 aAt;
layout(location=2) in vec3 aNor;
uniform sampler2D tPlace, tSlope;
uniform mat4 uSee;
uniform int uKind;                 // 0 the room, 1 foil, 2 a cord
uniform ivec2 uNet;                // where the points of this balloon start, how many it has
uniform float uAirs[${STATES}];
uniform vec4 uAir;                 // how full, how far the filling runs ahead at the tail, how thick the front and the back may be
uniform vec4 uLean;                // lean, bend, x and y of the mouth piece
uniform vec3 uTip;
uniform mat3 uTurn;
uniform vec3 uCord[3];
const float CORD = .017;
invariant gl_Position;
out vec3 vPos; out vec3 vNor; out vec2 vUv; out vec2 vFoil;
vec3 at(sampler2D t, int k){ return texelFetch(t, ivec2(k % ${ROW}, k / ${ROW}), 0).xyz; }
void main(){
  vUv = aPoint.xy; vFoil = vec2(1., aPoint.w);
  if (uKind == 0) { vPos = aAt; vNor = aNor; }
  else if (uKind == 2) {
    float s = aAt.x, r = 1. - s;
    vec3 p = uCord[0]*r*r + uCord[1]*2.*r*s + uCord[2]*s*s, d = normalize((uCord[1]-uCord[0])*r + (uCord[2]-uCord[1])*s);
    vec3 a = normalize(cross(d, vec3(0.,.31,.95))), b = cross(d, a);
    vNor = a*aAt.y + b*aAt.z; p.y = max(p.y, CORD); vPos = p + vNor*CORD;
  } else {
    float air = clamp(uAir.x + uAir.y * (.5 - aPoint.z), 0., 1.06);
    int s = 0;
    for (int k = 1; k < ${STATES - 1}; k++) if (air > uAirs[k]) s = k;
    float f = max((air - uAirs[s]) / (uAirs[s+1] - uAirs[s]), 0.);
    int k = uNet.x + s*uNet.y + gl_VertexID;
    vec3 p = mix(at(tPlace, k), at(tPlace, k + uNet.y), f), n = normalize(mix(at(tSlope, k), at(tSlope, k + uNet.y), f));
    float side = 1. - 2.*float(gl_InstanceID);
    vFoil.x = (air + .001) * side;
    // There is only one rim.
    if (aPoint.w > .5) side = 1.;
    n.z *= side;
    p.z *= side;
    // The side it lies on is pressed flat, and so is the one others lie on.
    float thick = side > 0. ? uAir.z : uAir.w; p.z *= thick; n = normalize(n * vec3(thick, thick, 1.));
    // The sheets never touch: else the back would show through a deep crease.
    p.z += side * .009 * (1. - aPoint.w);
    float h = p.y - uLean.w, a = uLean.x + uLean.y*h, c = cos(a), q = sin(a);
    vec2 up = abs(uLean.y) < 1e-3 ? h*vec2(cos(uLean.x), -sin(uLean.x)) : vec2(q - sin(uLean.x), c - cos(uLean.x)) / uLean.y;
    vPos = uTip + uTurn * vec3(p.x - uLean.z, up.x + p.z*q, up.y + p.z*c);
    vNor = uTurn * vec3(n.x, n.y*c + n.z*q, -n.y*q + n.z*c);
  }
  gl_Position = uSee * vec4(vPos, 1.);
}`;

export const NOTHING = `#version 300 es
precision mediump float;
void main(){}`;

/**
 * Foil is judged by what it mirrors. So the room is described once, as a function of a direction: a long softbox above,
 * a strip at the side, floor, wall, and the other balloons as soft bodies. The surface looks into it twice: through the
 * clear layer on top, which is nearly a mirror, and through the metal below, which blurs.
 */
export const FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;
precision highp sampler2DArrayShadow;
in vec3 vPos; in vec3 vNor; in vec2 vUv; in vec2 vFoil;
uniform int uKind, uWho, uCount;
uniform vec3 uEye, uLamp, uLampColour, uAim, uFill, uFillColour;
uniform vec4 uLampForm;   // size of a shadow texel, near, far, size of the lamp in this picture
uniform mat4 uLampSee; uniform sampler2DShadow uLampMap; uniform sampler2D uLampDeep;
uniform int uDomes; uniform vec3 uDomeTo[2]; uniform mat4 uDomeSee[2]; uniform sampler2DArrayShadow uDomeMap;
uniform vec2 uDomeForm; uniform float uClear;
uniform vec3 uBoxAt[2], uBoxU[2], uBoxV[2], uBoxColour[2];
uniform vec3 uRoom, uSky; uniform float uWall, uTurnBy;
uniform vec3 uColour, uInk; uniform vec4 uSkin; // metal, blur of the metal, clear layer, its blur
uniform vec4 bAt[${MOST}]; uniform vec3 bColour[${MOST}]; uniform mat3 bInto[${MOST}]; // the middle, and 0 as long as others cover it
uniform sampler2DArray tPrint; uniform vec4 uPage; // page, half its width and height, its pixels per unit
uniform sampler2D tCrumple;
out vec4 outColour;
const float TAU = 6.2831853;
float speckle(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 disc(int i, int n, float turn){ float r = sqrt((float(i) + .5) / float(n)), a = float(i) * 2.3999632 + turn * TAU; return r * vec2(cos(a), sin(a)); }
void axes(vec3 n, out vec3 a, out vec3 b){ a = normalize(abs(n.y) < .9 ? cross(n, vec3(0,1,0)) : cross(n, vec3(1,0,0))); b = cross(n, a); }

vec3 lit(vec3 n, vec3 p){ // about how bright something with this slope is here
  vec3 l = normalize(uLamp - p);
  return uLampColour * max(dot(n, l), 0.) + uFillColour * max(dot(n, normalize(uFill - p)), 0.) + uSky * (.7 + .5*n.y);
}
vec3 ground(vec3 p, vec3 n){ return uRoom * lit(n, p); }
/** What stands in the direction d, seen from p, blurred by r. */
vec3 seen(vec3 p, vec3 d, float r){
  // The bend between floor and wall is one soft step.
  float down = smoothstep(.05 + r*.6, -.05 - r*.6, d.y + .02), away = smoothstep(.3 + r*.4, -.3 - r*.4, d.z);
  float tf = p.y / max(-d.y, .06), tw = (p.z - uWall) / max(-d.z, .12);
  vec3 pf = p + d*min(tf, 26.), pw = p + d*min(tw, 26.);
  float toFloor = down * mix(1., smoothstep(-1.5, 1.5, tw - tf), away);
  vec3 c = uSky * (.55 + .45*d.y);
  c = mix(c, ground(vec3(pw.xy, uWall), vec3(0,0,1)), away * (1. - .55*smoothstep(4., 22., abs(pw.y - uAim.y))));
  // Close to the floor a body shades what it mirrors.
  c = mix(c, ground(vec3(pf.x, 0., pf.z), vec3(0,1,0)) * smoothstep(-.4, 1.6, p.y), toFloor);
  for (int i = 0; i < 2; i++) {
    vec3 n = cross(uBoxU[i], uBoxV[i]); float t = dot(uBoxAt[i] - p, n) / dot(d, n);
    if (t <= 0.) continue;
    vec3 q = p + d*t - uBoxAt[i]; float a = dot(q, uBoxU[i]) / dot(uBoxU[i], uBoxU[i]), b = dot(q, uBoxV[i]) / dot(uBoxV[i], uBoxV[i]);
    float w = r * t; vec2 s = vec2(w / length(uBoxU[i]), w / length(uBoxV[i])) + .05;
    float on = smoothstep(1. + s.x, 1. - s.x, abs(a)) * smoothstep(1. + s.y, 1. - s.y, abs(b));
    // The same light on a larger patch.
    c += uBoxColour[i] * on / ((1. + s.x*.8) * (1. + s.y*.8));
  }
  for (int i = 0; i < uCount; i++) {
    if (uKind == 1 && i == uWho) continue;
    vec3 o = bInto[i] * (p - bAt[i].xyz), v = bInto[i] * d; float l = length(v); v /= l;
    float t = -dot(o, v); if (t < 0.) continue;
    vec3 q = o + v*t; float e = length(q), soft = .4 + r*1.8*clamp(t/3., .3, 1.);
    float on = smoothstep(1. + soft, 1. - soft, e); if (on <= 0.) continue;
    vec3 h = o + v*(t - sqrt(max(1. - e*e, 0.)));
    c = mix(c, bColour[i] * lit(normalize(h * bInto[i]), bAt[i].xyz), on * .62 * bAt[i].w * smoothstep(7., .2, t*l));
  }
  return c;
}
float lampOn(vec3 p, vec3 n, vec3 to, float far, float turn){
  float t = uLampForm.x * far / length(uLamp - uAim);
  p += n * (uClear + t * (1. + 2.2 * (1. - max(dot(n, to), 0.))));
  vec4 s = uLampSee * vec4(p, 1.); vec3 q = s.xyz / s.w * .5 + .5;
  if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) return 1.;
  if (uLampForm.w <= 0.) return texture(uLampMap, vec3(q.xy, q.z - .00004));
  // Only a few pictures are averaged: each one has to spread its shadow itself.
  vec3 a, b; axes(to, a, b);
  float near = uLampForm.y, end = uLampForm.z, sum = 0., found = 0.;
  float here = 2.*near*end / (end + near - (q.z*2. - 1.)*(end - near)), wide = uLampForm.w * .5;
  vec3 half1 = a * wide, half2 = b * wide;
  for (int i = 0; i < 5; i++) {
    vec2 d = disc(i, 5, turn); vec4 e = uLampSee * vec4(p + half1*d.x + half2*d.y, 1.); vec3 u = e.xyz / e.w * .5 + .5;
    float z = texture(uLampDeep, u.xy).r;
    if (z < u.z - .0004) { sum += 2.*near*end / (end + near - (z*2. - 1.)*(end - near)); found += 1.; }
  }
  if (found < .5) return 1.;
  float throws = sum / found, edge = clamp(uLampForm.w * (here - throws) / throws, t, wide), open = 0.;
  for (int i = 0; i < 7; i++) {
    vec2 d = disc(i, 7, turn) * edge; vec3 o = a*d.x + b*d.y; o -= to * dot(o, n) / max(dot(to, n), .25);
    vec4 e = uLampSee * vec4(p + o, 1.); vec3 u = e.xyz / e.w * .5 + .5;
    open += texture(uLampMap, vec3(u.xy, u.z - .00004));
  }
  return open / 7.;
}
void main(){
  vec3 V = normalize(uEye - vPos), G = normalize(vNor), N = G;
  vec3 base = uColour; float metal = uSkin.x, rough = uSkin.y, coat = uSkin.z, clear = uSkin.w;
  float turn = speckle(gl_FragCoord.xy + uTurnBy);
  if (uKind == 1) {
    bool rim = vFoil.y > .5;
    if (rim && dot(N, V) < 0.) { N = -N; G = N; }
    float air = abs(vFoil.x), slack = 1. - smoothstep(.1, .97, air);
    // The small creases go where the foil comes under tension.
    vec3 g = texture(tCrumple, vUv * .23).rgb * 2. - 1., g2 = texture(tCrumple, vUv.yx * .61 + .37).rgb * 2. - 1.;
    vec2 e = g.xy * (.022 + .34*slack*slack) + g2.xy * (.012 + .13*slack);
    vec3 a, b; axes(N, a, b); N = normalize(N + a*e.x + b*e.y);
    if (vFoil.x > 0. && !rim) {
      vec2 q = vec2(vUv.x / uPage.y, -vUv.y / uPage.z) * .5 + .5;
      if (all(greaterThan(q, vec2(0))) && all(lessThan(q, vec2(1)))) {
        float ink = texture(tPrint, vec3(q, uPage.x), -.5).r;
        // Close up the edge of a letter stays sharp.
        float each = length(vec2(length(dFdx(vUv)), length(dFdy(vUv)))) * .7 * uPage.w, w = clamp(each, .12, 1.) * .5;
        ink = smoothstep(.5 - w, .5 + w, ink);
        base = mix(base, uInk, ink); metal *= 1. - ink; rough = mix(rough, .5, ink); coat *= 1. - .5*ink; clear = mix(clear, .24, ink);
      }
    }
    if (rim) {
      // Welded with a knurled roller: small diamonds, as long as they are large enough to be seen.
      vec2 k = mat2(.7071, .7071, -.7071, .7071) * vUv * 210.;
      float each = max(length(dFdx(k)), length(dFdy(k)));
      vec3 a2, b2; axes(G, a2, b2);
      N = normalize(N + (a2*cos(k.x) + b2*cos(k.y)) * .3 * smoothstep(1.8, .5, each));
      rough = .3; coat *= .7;
    } else metal = mix(metal, .86, slack*.5);
  }
  float nv = clamp(dot(N, V), .03, 1.);
  // Light that comes in: one large lamp with its shadow, a weak one from the other side without, and the room.
  vec3 to = uLamp - vPos; float far = length(to); vec3 L = to / far; float nl = max(dot(N, L), 0.), ref = length(uLamp - uAim);
  float s = nl > 0. && dot(G, L) > 0. ? lampOn(vPos, G, L, far, turn) : 0.;
  float open = 0., facing = 0.;
  for (int i = 0; i < uDomes; i++) {
    vec3 d = uDomeTo[i]; float side = dot(G, d); if (side <= 0.) continue;
    vec3 p = vPos + G * (uClear + uDomeForm.x * (1.2 + 2.4*(1. - side)));
    // A few directions would draw as many outlines on the wall: each one is spread wide then.
    int taps = uDomeForm.y > 0. ? 6 : 1; vec3 a, b; axes(d, a, b);
    for (int k = 0; k < taps; k++) {
      vec2 j = taps > 1 ? disc(k, taps, turn + float(i)*.37) * uDomeForm.y : vec2(0); vec3 o = a*j.x + b*j.y; o -= d * dot(o, G) / max(side, .3);
      vec3 q = (uDomeSee[i] * vec4(p + o, 1.)).xyz * .5 + .5;
      open += side / float(taps) * (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1))) ? 1. : texture(uDomeMap, vec4(q.xy, float(i), q.z - .0006)));
    }
    facing += side;
  }
  // 4 times the average over all directions, half of which are behind the surface.
  float free = uDomes > 0 ? open * 4. / float(uDomes) : 1.;
  float share = facing > 0. ? open / facing : 0.;
  vec3 F = normalize(uFill - vPos);
  vec3 light = uLampColour * nl * s * mix(1., ref*ref / (far*far), .7) + (uFillColour * max(dot(N, F), 0.) + uSky * (.7 + .5*N.y) + uRoom * uLampColour * .16 * (.6 - .4*N.y)) * free * .8;
  // A coloured neighbour throws its colour on what is near.
  for (int i = 0; i < uCount; i++) {
    if (uKind == 1 && i == uWho) continue;
    vec3 o = bAt[i].xyz - vPos; vec3 q = bInto[i] * o; float d2 = dot(q, q), l = length(o);
    light += bColour[i] * uLampColour * .3 * bAt[i].w * max(dot(N, o / l) * .8 + .2, 0.) / (1. + d2*d2*.7);
  }
  vec3 c = base * (1. - metal) * light;
  if (uKind == 0) {
    // A satin floor: it shows a hint of what stands on it.
    float f = .02 + .3*pow(1. - nv, 4.);
    if (N.y > .5) c += seen(vPos, reflect(-V, N), .5) * f * .5 * share;
  } else {
    vec3 R = reflect(-V, N); R = normalize(R + G * max(0., .04 - dot(R, G)));
    float shade = .22 + .78*share;
    vec3 under = base * metal; under += (vec3(1.) - under) * .25*metal * pow(1. - nv, 5.);
    c += under * seen(vPos, R, rough) * shade;
    float fresnel = .045 + .955*pow(1. - nv, 5.) * .75;
    c = mix(c, seen(vPos, R, clear) * (.35 + .65*shade), coat * fresnel);
    // The lamp itself is only a faint sheen, else it would lie on the words.
    vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.); c += uLampColour * s * nl * .05 * coat * pow(nh, 60.);
  }
  outColour = vec4(min(c, vec3(9)), 1);
}`;

export const FULL = `#version 300 es
out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0, 1); }`;
export const COPY = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform float uGain; out vec4 o;
void main(){ o = texture(uTex, vUv) * uGain; }`;
/** From light to the picture: a little glow of the lens, darker corners, a soft shoulder for what is brighter than paper. */
export const DEVELOP = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex, uGlow; uniform vec4 uForm; uniform float uGain; out vec4 o;
float speckle(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  c = mix(c, textureLod(uGlow, vUv, 3.).rgb*.45 + textureLod(uGlow, vUv, 4.6).rgb*.35 + textureLod(uGlow, vUv, 6.2).rgb*.2, uForm.x);
  c *= uGain * (1. - uForm.y * smoothstep(.3, 1.2, length((vUv - .5) * uForm.zw)));
  float peak = max(c.r, max(c.g, c.b));
  if (peak > .7) { float n = .7 + .3*(1. - exp(-(peak - .7)/.3 * .8)); c *= n/peak; c = mix(c, vec3(n), 1. - 1./(.22*(peak - n) + 1.)); }
  c = mix(c*12.92, 1.055*pow(max(c, vec3(0)), vec3(1./2.4)) - .055, step(.0031308, c));
  o = vec4(c + (speckle(gl_FragCoord.xy) + speckle(gl_FragCoord.xy + 71.7) - 1.) * .006, 1);
}`;
