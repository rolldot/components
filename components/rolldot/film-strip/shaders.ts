/* One light table, computed per pixel: no shadow maps, so no steps in a shadow and no noise. */

const HEAD = `#version 300 es
precision highp float;
`;

/** Values and functions that every surface shares. */
const ROOM = `
uniform vec3 uEye;
uniform vec3 uLampAt, uLampX, uLampY, uLampColor; // a soft lamp over the table: its middle, two half sides, its light
uniform vec3 uTubeAt, uTubeX, uTubeY; // a thin tube above it that draws a line of sheen along the film
uniform vec4 uTable;  // left, right, half depth, height of the rim
uniform vec2 uGate;   // half the picture that is shot
uniform float uPower, uFlash, uAmbient;
uniform vec3 uBlur;   // opening of the lens, distance that is sharp, size of a pixel at the distance 1
const float ACROSS = 3.5;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
// How wide a point is out of focus, in centimeters on the object. 0 when every ray is followed.
float blurAt(float far){ return uBlur.x * abs(far - uBlur.y) / uBlur.y + uBlur.z * far * .6; }
// A lamp as a surface shows it that is rough by r.
float lampBy(vec3 p, vec3 d, float r, vec3 at, vec3 x, vec3 y, float soft){
  vec3 n = normalize(cross(x, y));
  float down = dot(d, n); if (abs(down) < .001) return 0.;
  float t = dot(at - p, n) / down; if (t <= 0.) return 0.;
  vec3 h = p + d * t - at;
  vec2 q = abs(vec2(dot(h, x) / dot(x, x), dot(h, y) / dot(y, y)));
  vec2 s = r * t * .9 / vec2(length(x), length(y)) + soft;
  vec2 m = smoothstep(1. + s, 1. - min(s, vec2(1.)), q);
  return m.x * m.y / ((1. + s.x * .6) * (1. + s.y * .6));
}
float lampIn(vec3 p, vec3 d, float r){ return lampBy(p, d, r, uLampAt, uLampX, uLampY, .3); }
float tubeIn(vec3 p, vec3 d, float r){ return lampBy(p, d, r, uTubeAt, uTubeX, uTubeY, .5); }
float lampOn(vec3 p, vec3 n){ vec3 l = uLampAt - p; float d = length(l); float ref = length(uLampAt); return max(dot(n, l / d), 0.) * ref * ref / (d * d); }
float inside(vec2 p, vec2 lo, vec2 hi, float w){ vec2 m = smoothstep(lo - w, lo + w, p) * (1. - smoothstep(hi - w, hi + w, p)); return m.x * m.y; }
// The light that leaves the glass at a point.
float glass(vec2 p){
  vec2 q = vec2(min(p.x - uTable.x, uTable.y - p.x), uTable.z - abs(p.y));
  float d = min(q.x, q.y);
  float rim = (1. - .5 * exp(-max(d, 0.) / .5)) * (1. - .45 * exp(-max(d, 0.) / .07));
  float fl = inside(p, -uGate, uGate, .12) + .2 * inside(p, -uGate - .5, uGate + .5, 1.1);
  return uPower * rim + uFlash * fl;
}
`;

export const FILM_VERT = `${HEAD}
layout(location=0) in vec2 aAt;
uniform mat4 uSee;
uniform vec4 uBody;  // left end, length, room for a soft edge, off the line
uniform vec4 uLift;  // height, rise of the edges, curl left, curl right
uniform vec4 uBend;  // far end up, hanging to a side, cosine and sine of its turn
uniform vec4 uPress; // the two joints and how far across they are pressed
uniform vec3 uBow;   // where it bulges, how much, how wide
uniform float uTape; // below 0: film. else how far across the tape is down
out vec3 vPos; out vec3 vNor; out vec2 vAt;
float pressed(float a, float y, float at, float to){ float d = (a - at) / .5; return exp(-d * d) * smoothstep(-.15, .35, to - (y + 1.75)); }
float high(vec2 p){
  if (uTape >= 0.) { float over = max(p.y + 1.75 - uTape, 0.); return .045 + uLift.x + .17 * pow(over, 1.75); }
  float y = p.y / 1.75;
  float h = .018 + uLift.y * y * y + uLift.z * exp(-max(p.x, 0.) / .85) + uLift.w * exp(-max(uBody.y - p.x, 0.) / .85);
  h += .012 * (1. + sin(p.x * .9 + .6 + p.y * .3));
  float a = uBody.x + p.x;
  float b = (a - uBow.x) / uBow.z; h += uBow.y * exp(-b * b);
  h = mix(h, .02, max(pressed(a, p.y, uPress.x, uPress.y), pressed(a, p.y, uPress.z, uPress.w)));
  return h + uLift.x + uBend.x * pow(max(p.x, 0.) / 1.9, 1.7) + uBend.y * p.y;
}
void main(){
  vec2 p = vec2(-uBody.z + aAt.x * (uBody.y + 2. * uBody.z), -1.75 - uBody.z + aAt.y * (3.5 + 2. * uBody.z));
  const float e = .02;
  float h = high(p);
  vec3 n = vec3(high(p - vec2(e, 0.)) - high(p + vec2(e, 0.)), 2. * e, high(p - vec2(0., e)) - high(p + vec2(0., e)));
  mat2 turn = mat2(uBend.z, uBend.w, -uBend.w, uBend.z);
  vec2 g = turn * p;
  n.xz = turn * n.xz;
  vPos = vec3(uBody.x + g.x, h, uBody.w + g.y); vNor = normalize(n); vAt = vec2(p.x, p.y + 1.75);
  gl_Position = uSee * vec4(vPos, 1.);
}`;

export const FILM_FRAG = `${HEAD}
precision highp sampler2DArray;
${ROOM}
in vec3 vPos; in vec3 vNor; in vec2 vAt;
uniform vec4 uBody;
uniform sampler2DArray uFilm;
uniform float uFirst, uTape, uAdd;
uniform float uDark[32];
uniform vec3 uWaiting;
out vec4 outColor;
const float PITCH = 1.9;
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec3 V = uEye - vPos; float far = length(V); V /= far;
  vec3 N = normalize(vNor); float side = sign(dot(N, V)); N *= side;
  float w = max(blurAt(far), .0015);
  float edge = min(min(vAt.x, uBody.y - vAt.x), min(vAt.y, ACROSS - vAt.y));
  // The holes: four to a picture, along both edges. The tape has them too.
  float along = mod(vAt.x + (uTape >= 0. ? uBody.x - .95 : 0.), .475) - .2375;
  float rows = min(vAt.y, ACROSS - vAt.y) - .3395;
  float hole = box(vec2(along, rows), vec2(.099, .1395), .05);
  float on = smoothstep(-w, w, edge) * smoothstep(-w, w, hole);
  if (on < .002) discard;
  float nv = max(dot(N, V), .03);
  float thin = .012 / (.012 + w);

  vec3 T; float shine = 1.; float rough = .035; float haze = 0.;
  if (uTape >= 0.) {
    // Pressed down it nearly vanishes. Where air is under it, it is milky.
    float air = smoothstep(-.05, .5, vAt.y - uTape);
    T = vec3(mix(.93, .9, air)); haze = .012 * air; shine = .7 + 1.3 * air; rough = .05;
    // Where it is just being pressed down the air leaves a bright line.
    float line = (vAt.y - uTape + .06) / .09; haze += .2 * exp(-line * line) * step(.001, uTape) + .10 * air * exp(-max(edge, 0.) / .016);
    T *= 1. - .3 * exp(-max(edge, 0.) / .012) * thin;
  } else {
    float n = clamp(floor(vAt.x / PITCH), 0., floor(uBody.y / PITCH + .5) - 1.);
    vec2 uv = vec2(vAt.x / PITCH, vAt.y / ACROSS);
    float soft = uBlur.x > 0. ? max(1., w * 1.5 / (uBlur.z * far)) : 1.;
    vec2 dx = dFdx(uv), dy = dFdy(uv); vec3 at3 = vec3(uv.x - n, uv.y, uFirst + n);
    vec3 print;
    if (soft < 1.6) print = textureGrad(uFilm, at3, dx * soft * .7, dy * soft * .7).rgb;
    else {
      // Four finer looks around the point: one coarse look would show its squares.
      vec2 a = (dx * .38 + dy * .16) * soft, b = (dy * .38 - dx * .16) * soft; vec2 gx = dx * soft * .42, gy = dy * soft * .42;
      print = .25 * (textureGrad(uFilm, at3 + vec3(a, 0.), gx, gy) + textureGrad(uFilm, at3 - vec3(a, 0.), gx, gy) + textureGrad(uFilm, at3 + vec3(b, 0.), gx, gy) + textureGrad(uFilm, at3 - vec3(b, 0.), gx, gy)).rgb;
    }
    float dark = uDark[int(uFirst + n + .5)];
    if (dark < .999) {
      float at = box(vec2(vAt.x - (n + .5) * PITCH, vAt.y - 1.75), uGate, .07);
      vec3 clear = mix(print, uWaiting, smoothstep(w, -w, at - .008 - w * 1.5));
      print = clear * pow(max(print, vec3(.004)) / clear, vec3(dark));
    }
    // Wear: a few hairs of scratches that run with the film, a little dust.
    vec2 q = vec2(vAt.x + uFirst * PITCH, vAt.y);
    float lane = floor(q.y * 9.); float r = hash(vec2(lane, 3.));
    float line = abs(fract(q.y * 9.) - .2 - .6 * hash(vec2(lane, 7.)) - .02 * sin(q.x * .7 + lane)) / 9.;
    float run = smoothstep(.62, .78, noise(vec2(q.x * .55 + lane * 7.3, lane)));
    float scratch = step(.68, r) * run * exp(-line * line / (.0000045 + w * w * .3)) * (.0022 / (.0022 + w * .55));
    vec2 cell = floor(q * 2.1); vec2 at = (cell + .15 + .7 * vec2(hash(cell + 1.7), hash(cell + 9.1))) / 2.1;
    float grain = smoothstep(.0085 + w * .5, .002, length((q - at) * vec2(1., .7 + hash(cell + 4.)))) * step(.8, hash(cell + 2.3)) * (.007 / (.007 + w * .5));
    print = mix(print, vec3(.5), scratch * .13) * (1. - grain * .6);
    // Light creeps into the film where a hole lets it through.
    float halo = .30 * exp(-max(hole, 0.) / .03) + .10 * exp(-max(hole, 0.) / .11);
    print = mix(print, vec3(1.), halo * .8);
    // Punched and cut edges break the light.
    print *= 1. - .62 * thin * exp(-max(hole, 0.) / .010) - .6 * thin * exp(-max(edge, 0.) / .010);
    T = pow(max(print, vec3(.0005)), vec3(mix(1., 1. / max(nv, .3), .22)));
    // Film that lies on the glass is clearer than film in the air.
    haze = .012 * smoothstep(.1, .8, vPos.y);
    rough = mix(.075, .03, smoothstep(.02, .3, dot(print, vec3(.333))));
  }
  if (uAdd < .5) { outColor = vec4(mix(vec3(1.), T, on), 1.); return; }
  // Never perfectly flat, so the sheen is never a straight band.
  vec2 g = vAt + vec2(uFirst * 1.9, 0.);
  N = normalize(N + .016 * vec3(sin(g.x * 1.9 + 1.1 * sin(g.y * 1.3)), 0., sin(g.y * 2.6 + g.x * .7) + .4 * sin(g.x * 3.1 - g.y * 1.7)));
  float F = .04 + .96 * pow(1. - nv, 5.);
  vec3 R = reflect(-V, N); float L = lampIn(vPos, R, rough + uBlur.x * .1) * 1.5 + tubeIn(vPos, R, rough + uBlur.x * .1) * 1.3;
  vec3 c = uLampColor * (F * shine * L + (.012 + haze) * lampOn(vPos, N) * .5) + F * uAmbient * .6;
  c += haze * glass(vPos.xz);
  outColor = vec4(c * on, 0.);
}`;

export const FLAT_VERT = `${HEAD}
layout(location=0) in vec2 aAt;
uniform mat4 uSee; uniform vec4 uArea; uniform float uLevel;
out vec3 vPos;
void main(){ vPos = vec3(mix(uArea.x, uArea.y, aAt.x), uLevel, mix(uArea.z, uArea.w, aAt.y)); gl_Position = uSee * vec4(vPos, 1.); }`;

/** The glass, and the desk the table stands on. */
export const FLAT_FRAG = `${HEAD}
${ROOM}
in vec3 vPos;
uniform float uDesk;
uniform vec3 uGround;
uniform vec4 uOver[5];  // what lies on it: left, right, height, how much of it there is
uniform vec2 uOverAt[5];
out vec4 outColor;
float under(vec2 p){
  float s = 0.;
  for (int i = 0; i < 5; i++) {
    if (uOver[i].w <= 0.) continue;
    float h = uOver[i].z; vec2 off = -uLampAt.xz / uLampAt.y * h;
    vec2 lo = vec2(uOver[i].x, uOverAt[i].x - 1.75) + off, hi = vec2(uOver[i].y, uOverAt[i].x + 1.75) + off;
    float close = inside(p, lo, hi, .07 + h * .8), wide = inside(p, lo, hi, .3 + h * 1.1);
    // Under the film itself the light comes from the glass, so only the rim of the shadow counts.
    float core = inside(p, lo + .12, hi - .12, .16 + h * .8);
    s = 1. - (1. - s) * (1. - uOver[i].w * (.36 * close + .24 * wide) * (1. - .8 * core));
  }
  return s;
}
void main(){
  vec3 V = uEye - vPos; float far = length(V); V /= far;
  if (uDesk > .5) {
    vec2 lo = vec2(uTable.x, -uTable.z) - .95, hi = vec2(uTable.y, uTable.z) + .95;
    vec2 off = -uLampAt.xz / uLampAt.y * 1.2;
    float s = 1. - .8 * inside(vPos.xz, lo + off, hi + off, 1.1) * .8 - .3 * inside(vPos.xz, lo, hi, .35);
    float spot = lampOn(vPos, vec3(0., 1., 0.));
    vec3 c = uGround * (uAmbient * .95 + uLampColor.x * .2 * spot * smoothstep(34., 6., length(vPos.xz))) * s;
    outColor = vec4(c, 1.); return;
  }
  float s = under(vPos.xz);
  float lamp = lampOn(vPos, vec3(0., 1., 0.));
  vec2 q = vec2(min(vPos.x - uTable.x, uTable.y - vPos.x), uTable.z - abs(vPos.z));
  float rim = 1. - .55 * exp(-max(min(q.x, q.y), 0.) / .3);
  float body = .5 * (uLampColor.x * .22 * lamp + uAmbient * .5) * rim;
  float light = glass(vPos.xz);
  float F = .04 + .96 * pow(1. - max(V.y, .05), 5.);
  vec3 c = vec3(light + body) * (1. - s) + F * uLampColor * lampIn(vPos, reflect(-V, vec3(0., 1., 0.)), .05 + uBlur.x * .1) * 1.4;
  outColor = vec4(c, 1.);
}`;

export const BODY_VERT = `${HEAD}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
uniform mat4 uSee; uniform vec3 uMove;
out vec3 vPos; out vec3 vNor;
void main(){ vPos = aPos + uMove; vNor = aNor; gl_Position = uSee * vec4(vPos, 1.); }`;

/** The frame of the table and the claw. */
export const BODY_FRAG = `${HEAD}
${ROOM}
in vec3 vPos; in vec3 vNor;
uniform vec3 uColor; uniform vec3 uFeel; // rough, metal, grain
out vec4 outColor;
void main(){
  vec3 V = normalize(uEye - vPos); vec3 N = normalize(vNor);
  vec2 g = vPos.xz * 58.; float e = .3; float h0 = noise(g) + .5 * noise(g * 2.3);
  vec3 bump = vec3(noise(g + vec2(e, 0.)) + .5 * noise((g + vec2(e, 0.)) * 2.3) - h0, 0., noise(g + vec2(0., e)) + .5 * noise((g + vec2(0., e)) * 2.3) - h0) / e;
  N = normalize(N - uFeel.z * bump * max(N.y, 0.));
  float nv = max(dot(N, V), .03);
  vec3 F0 = mix(vec3(.04), uColor, uFeel.y);
  vec3 F = F0 + (max(vec3(1. - uFeel.x), F0) - F0) * pow(1. - nv, 5.);
  vec3 body = uColor * (1. - uFeel.y);
  vec3 R = reflect(-V, N);
  vec3 c = body * (uLampColor * .5 * lampOn(vPos, N) + uAmbient * (.75 + .35 * N.y));
  c += F * (uLampColor * lampIn(vPos, R, uFeel.x) * 1.6 + uAmbient * (.4 + .4 * R.y));
  // The table lights what stands around it.
  vec2 near = clamp(vPos.xz, vec2(uTable.x, -uTable.z), vec2(uTable.y, uTable.z));
  vec3 way = vec3(near.x - vPos.x, -.12 - vPos.y, near.y - vPos.z); float d = length(way); way /= max(d, .001);
  float faces = max(dot(N, way), 0.);
  float all = uPower + uFlash * .35 * exp(-abs(vPos.x) / 5.);
  c += body * all * faces * .75 / (1. + d * 5.);
  // Straight above the glass the light comes from below, from every side.
  float over = inside(vPos.xz, vec2(uTable.x, -uTable.z), vec2(uTable.y, uTable.z), .05) * step(0., vPos.y);
  c += body * glass(vPos.xz) * over * (.5 - .5 * N.y) * .9;
  c += F * all * smoothstep(.1, -.35, R.y) * .5 * exp(-d * 1.4);
  outColor = vec4(c, 1.);
}`;

export const FULL_VERT = `${HEAD}
out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

export const COPY_FRAG = `${HEAD}
in vec2 vUv; uniform sampler2D uTex; uniform float uGain; out vec4 o; void main(){ o = texture(uTex, vUv) * uGain; }`;

/** Glow, the edges of the lens, and from light to what a screen shows. */
export const PRINT_FRAG = `${HEAD}
in vec2 vUv; uniform sampler2D uTex, uGlow; uniform vec4 uForm; uniform vec2 uSize; out vec4 o;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
vec4 cubic(float v){ vec4 n = vec4(1.,2.,3.,4.) - v; vec4 s = n*n*n; float x = s.x; float y = s.y - 4.*s.x; float z = s.z - 4.*s.y + 6.*s.x; return vec4(x,y,z,6.-x-y-z)/6.; }
vec3 wide(sampler2D t, vec2 uv, float l){
  vec2 size = vec2(textureSize(t, int(l))); vec2 p = uv*size - .5; vec2 f = fract(p); p -= f;
  vec4 xc = cubic(f.x), yc = cubic(f.y); vec4 c = p.xxyy + vec2(-.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw); vec4 off = (c + vec4(xc.yw, yc.yw)/s) / size.xxyy;
  float sx = s.x/(s.x+s.y), sy = s.z/(s.z+s.w);
  return mix(mix(textureLod(t, off.yw, l).rgb, textureLod(t, off.xw, l).rgb, sx), mix(textureLod(t, off.yz, l).rgb, textureLod(t, off.xz, l).rgb, sx), sy);
}
// Keeps a color what it is and only bends what is brighter than paper.
vec3 paper(vec3 c){
  float x = min(c.r, min(c.g, c.b)); float off = x < .08 ? x - 6.25*x*x : .04; c -= off;
  float peak = max(c.r, max(c.g, c.b)); const float s = .76; if (peak < s) return c;
  float d = 1. - s; float n = 1. - d*d/(peak + d - s); c *= n/peak;
  float g = 1. - 1./(.15*(peak - n) + 1.); return mix(c, vec3(n), g);
}
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  // The glow is the same share of the picture at every size.
  float l = log2(uSize.y / 1080.);
  vec3 g = wide(uGlow, vUv, floor(max(1., 3. + l) + .5))*.42 + wide(uGlow, vUv, floor(max(1., 5. + l) + .5))*.34 + wide(uGlow, vUv, floor(max(1., 7. + l) + .5))*.24;
  c = mix(c, g, min(uForm.y, .3));
  vec2 q = (vUv - .5) * vec2(uSize.x, uSize.y) / max(uSize.x, uSize.y) * 1.78; c *= 1. - uForm.z * smoothstep(.25, 1.15, length(q));
  c = paper(c * uForm.x);
  c = mix(c*12.92, 1.055*pow(max(c, vec3(0.)), vec3(1./2.4)) - .055, step(.0031308, c));
  c += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.7) - 1.) * uForm.w;
  o = vec4(c, 1.);
}`;
