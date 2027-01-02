import {
  add,
  basis,
  beam,
  dot,
  len,
  lens,
  type M4,
  mul,
  norm,
  shuffled,
  smallest,
  spread,
  sub,
  type V3,
} from "./math";
import type { Mesh } from "./mesh";

/** One body in the room. */
export type Part = {
  mesh: string;
  at: M4;
  colour: V3;
  /** 0 is a mirror, 1 is chalk. */
  rough: number;
  metal?: number;
  /** What is printed on the front and on the back: a page of the print, or nothing. */
  front?: number;
  back?: number;
  ink?: V3;
  /** The back of a leaf belongs to the next character, so it has colours of its own. */
  behind?: V3;
  inkBehind?: V3;
  /** What the leaf itself is made of. It shows at its edges. */
  core?: V3;
  /** Metal from the lathe: how strongly the fine grooves round its middle draw the light out, from 0 to 1. */
  turned?: number;
  /** Half the field the print fills, and how far the leaf stands off the middle of it. */
  field?: readonly [number, number];
  off?: number;
  /** Fine unevenness of the surface: how strong, and how many times it repeats over one unit. */
  grain?: readonly [number, number];
  /** Runs into the background from this distance on. Such a ground casts no shadow. */
  fade?: number;
  /** Too small for a shadow of its own. */
  tiny?: boolean;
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
};

export type Room = {
  /** Light from above, from the side and from below. */
  sky: V3;
  side: V3;
  floor: V3;
  back: V3;
  /** A pale surface somewhere in the room. Metal and plastic show it. */
  board?: { to: V3; size: number; soft: number; colour: V3 };
};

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
  lens: Lens;
  lamp: Lamp;
  room: Room;
  /** The bodies at a moment within the shutter, from -0.5 to 0.5. */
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
};

/** Where print starts to count as wide: from here on a page belongs to the second sheet. */
export const SECOND_SHEET = 500;

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in float aPart;
layout(location=3) in mat4 iAt;
layout(location=7) in vec4 iColour;
layout(location=8) in vec4 iInk;
layout(location=9) in vec4 iPrint;
layout(location=10) in vec4 iGrain;
layout(location=11) in vec4 iBehind;
layout(location=12) in vec4 iInkBehind;
layout(location=13) in vec4 iCore;
uniform mat4 uSee;
invariant gl_Position;
out vec3 vPos; out vec3 vNor; out vec3 vLocal;
flat out vec4 vBase; flat out vec4 vInk; flat out vec4 vPrint; flat out vec4 vGrain; flat out vec3 vFlat;
flat out mat3 vTurn; flat out float vLathe;
void main(){
  vec4 p = iAt * vec4(aPos, 1.);
  vPos = p.xyz; vTurn = mat3(iAt); vNor = vTurn * aNor; vLocal = aPos; vFlat = aNor;
  bool back = aPart > .5 && aPart < 1.5;
  vBase = vec4(aPart > 1.5 && aPart < 2.5 ? iCore.rgb : back ? iBehind.rgb : iColour.rgb, iColour.a);
  vInk = vec4(back ? iInkBehind.rgb : iInk.rgb, iInk.a);
  vPrint = vec4(aPart < .5 ? iPrint.x : back ? iPrint.y : -1., back ? -1. : 1., iPrint.zw);
  vGrain = iGrain; vLathe = iCore.w * step(.6, abs(aNor.z));
  gl_Position = uSee * p;
}`;

const NOTHING = `#version 300 es
precision mediump float;
void main(){}`;

/**
 * Light is one lamp and the room around it. Shadows of the lamp get softer with the distance to what casts them;
 * where only a few pictures are averaged, the points of a shadow are turned from pixel to pixel, so what is left
 * of them is a fine grain and never a step.
 */
const FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
precision highp sampler2DArray;
precision highp sampler2DArrayShadow;
in vec3 vPos; in vec3 vNor; in vec3 vLocal;
flat in vec4 vBase; flat in vec4 vInk; flat in vec4 vPrint; flat in vec4 vGrain; flat in vec3 vFlat;
flat in mat3 vTurn; flat in float vLathe;
uniform vec3 uEye, uLamp, uLampColour, uAim;
uniform vec4 uLampForm;   // how it gives out, size of a shadow texel, near, far
uniform vec4 uSoft;       // size of the lamp in this picture, cover, points to look for a caster, points of the shadow
uniform mat4 uLampSee; uniform sampler2DShadow uLampMap; uniform sampler2D uLampDeep;
uniform int uDomes; uniform vec3 uDomeTo[4]; uniform mat4 uDomeSee[4]; uniform sampler2DArrayShadow uDomeMap;
uniform vec2 uDomeForm;   // size of a texel, how far a point is moved
uniform vec3 uSky, uSide, uFloor, uBoardTo, uBoardColour, uBack; uniform vec2 uBoard;
uniform sampler2DArray uPrint, uSecond; uniform sampler2D uGrain; uniform float uTurn;
out vec4 outColour;

const float TAU = 6.2831853;
float speckle(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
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
vec3 around(vec3 d, float r){
  float w = mix(.1, .8, r), h = d.y;
  vec3 c = mix(mix(uSide, uSky, smoothstep(-w*.4, w, h)), uFloor, smoothstep(w*.4, -w, h));
  float s = uBoard.y + r * .5;
  return c + uBoardColour * smoothstep(uBoard.x - s, uBoard.x + s*.4, dot(uBoardTo, d));
}
float lampOn(vec3 p, vec3 n, vec3 to, float far, float turn){
  float t = uLampForm.y * far / length(uLamp - uAim);
  p += n * t * (.8 + 1.6 * (1. - max(dot(n, to), 0.)));
  vec4 s = uLampSee * vec4(p, 1.);
  vec3 q = s.xyz / s.w * .5 + .5;
  if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) return 1.;
  int looks = int(uSoft.z), points = int(uSoft.w);
  if (points < 2) return texture(uLampMap, vec3(q.xy, q.z - .00003));
  vec3 a, b; axes(to, a, b);
  float near = uLampForm.z, end = uLampForm.w, sum = 0., found = 0.;
  float here = 2. * near * end / (end + near - (q.z * 2. - 1.) * (end - near));
  float wide = uSoft.x * .55;
  for (int i = 0; i < looks; i++) {
    vec4 e = uLampSee * vec4(beside(p, n, to, a, b, disc(i, looks, turn) * wide), 1.);
    vec3 u = e.xyz / e.w * .5 + .5;
    float z = texture(uLampDeep, u.xy).r;
    if (z < u.z - .00006) { sum += 2. * near * end / (end + near - (z * 2. - 1.) * (end - near)); found += 1.; }
  }
  if (found < .5) return 1.;
  float throws = sum / found;
  float edge = clamp(uSoft.x * (here - throws) / throws, t * .8, wide);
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
  vec3 base = vBase.rgb; float rough = vBase.a, metal = vInk.a;
  float turn = speckle(gl_FragCoord.xy + uTurn);

  if (vGrain.x > 0.) {
    // The side of the body decides which way the grain lies on it.
    vec3 f = abs(vFlat);
    vec2 uv = (f.z > .6 ? vLocal.xy : f.x > .6 ? vLocal.yz : vLocal.xz) * vGrain.y;
    vec3 g = texture(uGrain, uv).rgb * 2. - 1.;
    vec3 d = f.z > .6 ? vec3(g.xy, 0) : f.x > .6 ? vec3(0, g.xy) : vec3(g.x, 0, g.y);
    N = normalize(N - vTurn * d * vGrain.x);
    rough = clamp(rough + g.z * vGrain.x * .6, .06, 1.);
  }
  if (vPrint.x >= 0.) {
    float y = vLocal.y + iOffset();
    vec2 uv = vec2(vLocal.x / (2. * vPrint.z) + .5, .5 - vPrint.y * y / (2. * vPrint.w));
    float ink = vPrint.x < ${SECOND_SHEET - 0.5} ? texture(uPrint, vec3(uv, vPrint.x), -.6).r : texture(uSecond, vec3(uv, vPrint.x - ${SECOND_SHEET}.), -.6).r;
    base = mix(base, vInk.rgb, ink); rough *= 1. - .12 * ink;
  }
  vec3 F0 = mix(vec3(.04), base, metal), body = base * (1. - metal), c = vec3(0);
  float nv = max(dot(N, V), .02), a2 = pow(max(rough * rough, .004), 2.);

  // Fine grooves round the middle of a disc: it mirrors the room in wedges.
  vec3 groove = vLathe > 0. ? normalize(vTurn * vec3(-vLocal.y, vLocal.x + 1e-5, 0.)) : vec3(0), mirror = N;
  if (vLathe > 0.) { groove = normalize(groove - N * dot(groove, N)); mirror = normalize(mix(N, cross(cross(groove, V), groove), vLathe * .8)); }

  // The lamp.
  vec3 to = uLamp - vPos; float far = length(to); vec3 L = to / far;
  float nl = dot(N, L);
  if (nl > 0. && dot(flat3, L) > 0.) {
    float s = lampOn(vPos, flat3, L, far, turn);
    float ref = length(uLamp - uAim);
    s *= mix(1., ref*ref / (far*far), uLampForm.x);
    vec3 H = normalize(L + V);
    float nh = max(dot(N, H), 0.), dd = nh*nh*(a2 - 1.) + 1., k = (rough + 1.)*(rough + 1.) / 8., d = a2 / (dd*dd);
    if (vLathe > 0.) {
      float along = max(rough*rough * (1. - vLathe), .002), over = rough*rough * (1. + vLathe), th = dot(groove, H) / along, bh = dot(cross(N, groove), H) / over;
      dd = th*th + bh*bh + nh*nh; d = 1. / (along * over * dd * dd);
    }
    float shine = d / ((nl*(1.-k) + k) * (nv*(1.-k) + k)) * .25;
    vec3 F = F0 + (1. - F0) * pow(1. - max(dot(V, H), 0.), 5.);
    c += (body * (1. - F) + shine * F) * uLampColour * nl * s;
  }
  // The room: light from a few directions, and what the surface mirrors of it.
  float open = 0., facing = 0.; vec3 fill = vec3(0);
  for (int i = 0; i < uDomes; i++) {
    vec3 d = uDomeTo[i]; float nd = dot(N, d), side = dot(flat3, d);
    if (nd <= 0. || side <= 0.) continue;
    vec3 p = vPos + flat3 * uDomeForm.x * (.9 + 1.8 * (1. - side));
    if (uDomeForm.y > 0.) { vec3 a, b; axes(d, a, b); p = beside(p, flat3, d, a, b, disc(i, uDomes, turn) * uDomeForm.y); }
    vec3 q = (uDomeSee[i] * vec4(p, 1.)).xyz * .5 + .5;
    float s = any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1))) ? 1. : texture(uDomeMap, vec4(q.xy, float(i), q.z - .0004));
    fill += around(d, 1.) * nd * s; open += s; facing += 1.;
  }
  c += body * fill * 4. / float(uDomes);
  vec3 Fr = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.);
  c += Fr * around(reflect(-V, mirror), rough) * (facing > 0. ? .15 + .85 * open / facing : .15);

  if (vGrain.z > 0.) c = mix(c, uBack, smoothstep(vGrain.z * .3, vGrain.z, length(vPos - uAim)));
  outColour = vec4(min(c, vec3(4)), 1);
}`.replace("iOffset()", "vGrain.w");

const FULL = `#version 300 es
out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0, 1); }`;
const COPY = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform float uGain; out vec4 o;
void main(){ o = texture(uTex, vUv) * uGain; }`;
/** From light to the picture: a little glow of the lens, darker corners, and a curve that only bends what is brighter than paper. */
const DEVELOP = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex, uGlow; uniform float uLast; uniform vec4 uForm; out vec4 o;
float speckle(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
vec4 cubic(float v){ vec4 n = vec4(1,2,3,4) - v, s = n*n*n; float y = s.y - 4.*s.x, z = s.z - 4.*s.y + 6.*s.x; return vec4(s.x, y, z, 6. - s.x - y - z)/6.; }
vec3 wide(float level){
  float l = min(level, uLast);
  vec2 size = vec2(textureSize(uGlow, int(l))), p = vUv*size - .5, f = fract(p); p -= f;
  vec4 x = cubic(f.x), y = cubic(f.y), c = p.xxyy + vec2(-.5, 1.5).xyxy, s = vec4(x.xz + x.yw, y.xz + y.yw), q = (c + vec4(x.yw, y.yw)/s) / size.xxyy;
  float sx = s.x/(s.x+s.y), sy = s.z/(s.z+s.w);
  return mix(mix(textureLod(uGlow, q.yw, l).rgb, textureLod(uGlow, q.xw, l).rgb, sx), mix(textureLod(uGlow, q.yz, l).rgb, textureLod(uGlow, q.xz, l).rgb, sx), sy);
}
vec3 paper(vec3 c){
  float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25*x*x : .04; c -= off;
  float peak = max(c.r, max(c.g, c.b)); if (peak < .76) return c;
  float n = 1. - .0576/(peak + .24 - .76); c *= n/peak;
  return mix(c, vec3(n), 1. - 1./(.15*(peak - n) + 1.));
}
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  if (uForm.x > 0.) c = mix(c, wide(3.)*.4 + wide(5.)*.35 + wide(7.)*.25, uForm.x);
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
        wave(u, v, 16) * 0.5 + wave(u, v, 37) * 0.3 + wave(u, v, 80) * 0.2;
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

type Program = {
  p: WebGLProgram;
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

const FLOATS = 16 + 7 * 4;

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
    "main" | "deep" | "copy" | "develop",
    Program
  >;
  private readonly meshes = new Map<
    string,
    { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] }
  >();
  private readonly targets = new Map<string, Target>();
  private readonly sheets: [WebGLTexture, WebGLTexture];
  private readonly grain: WebGLTexture;
  private readonly plain: WebGLSampler;
  private readonly sum: number;
  private maps: Maps | null = null;

  /** The last picture read back as empty. */
  private empty = false;
  private seen = false;
  private taken: {
    w: number;
    h: number;
    sum: WebGLTexture;
    bloom: number;
    vignette: number;
  } | null = null;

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
    this.programs = {
      main: this.program(VERT, FRAG),
      deep: this.program(VERT, NOTHING),
      copy: this.program(FULL, COPY),
      develop: this.program(FULL, DEVELOP),
    };
    this.sheets = [gl.createTexture(), gl.createTexture()];
    for (const slot of [0, 1] as const) this.sheet(slot, 2, 2, 1);
    this.grain = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.grain);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      256,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      grainPicture(256),
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    this.sharper(gl.TEXTURE_2D);
    // The same shadow map once more, read as plain numbers.
    this.plain = gl.createSampler();
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_COMPARE_MODE, gl.NONE],
    ] as const)
      gl.samplerParameteri(this.plain, key, value);
  }

  private program(vert: string, frag: string): Program {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ] as const) {
      const s = gl.createShader(kind);
      if (!s) throw new Error("The graphics card is gone.");
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw this.broken(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw this.broken(gl.getProgramInfoLog(p));
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      u: (name) => {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(p, name));
        return known.get(name) ?? null;
      },
    };
  }

  /** The bodies there are from now on, by name. */
  build(meshes: Record<string, Mesh>) {
    const { gl } = this;
    for (const m of this.meshes.values()) {
      gl.deleteVertexArray(m.vao);
      for (const b of m.buffers) gl.deleteBuffer(b);
    }
    this.meshes.clear();
    for (const [name, mesh] of Object.entries(meshes))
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
    ] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, 28, off * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (let k = 0; k < FLOATS / 4; k++) {
      gl.enableVertexAttribArray(3 + k);
      gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, FLOATS * 4, k * 16);
      gl.vertexAttribDivisor(3 + k, 1);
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
      smallest(w, h) + 1,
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
    if (this.maps?.size === size) return this.maps;
    if (this.maps) {
      gl.deleteTexture(this.maps.lamp);
      gl.deleteTexture(this.maps.dome);
      for (const f of this.maps.fbos) gl.deleteFramebuffer(f);
    }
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
    this.maps = { lamp, dome, fbos, size, small };
    return this.maps;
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
      if (!m) throw new Error(`There is no body called "${name}".`);
      const d = new Float32Array(group.length * FLOATS);
      group.forEach((p, k) => {
        const ink = p.ink ?? p.colour;
        d.set(p.at, k * FLOATS);
        d.set(
          [
            ...[...p.colour, p.rough],
            ...[...ink, p.metal ?? 0],
            ...[p.front ?? -1, p.back ?? -1, ...(p.field ?? [1, 1])],
            ...[...(p.grain ?? [0, 1]), p.fade ?? 0, p.off ?? 0],
            ...[...(p.behind ?? p.colour), 0],
            ...[...(p.inkBehind ?? ink), 0],
            ...[...(p.core ?? p.colour), p.turned ?? 0],
          ],
          k * FLOATS + 16,
        );
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[0] ?? null);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      return [
        { ...m, n: group.length, still: group.every((p) => p.fade || p.tiny) },
      ];
    });
  }

  shoot(
    { lens: glass, lamp, room, parts, moving, bloom, vignette }: Shot,
    w: number,
    h: number,
    q: Quality,
  ) {
    const { gl } = this;
    const { main, deep } = this.programs;
    const samples = Math.max(1, Math.round(q.samples));
    const pass = this.target("pass", w, h, gl.RGBA16F, true);
    const sum = this.target("sum", w, h, this.sum);
    const maps = this.shadowMaps(q.map);
    // With few pictures each one has to spread its shadow points itself.
    const few = samples < 48;

    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);

    let bodies = this.load(parts(0));
    const draw = (all: boolean) => {
      for (const b of bodies) {
        if (b.still && !all) continue;
        gl.bindVertexArray(b.vao);
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          b.count,
          gl.UNSIGNED_INT,
          0,
          b.n,
        );
      }
    };
    const shade = (
      fbo: WebGLFramebuffer | undefined,
      size: number,
      see: M4,
    ) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo ?? null);
      gl.viewport(0, 0, size, size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(deep.u("uSee"), false, see);
      draw(false);
    };

    const cam = basis(glass.eye, glass.to, glass.roll ?? 0);
    const sharp = dot(sub(glass.eye, glass.focus), cam.back);
    const tan = Math.tan((glass.angle * Math.PI) / 360);
    const lampAxes = basis(lamp.at, lamp.aim);
    // In a narrow picture a small wheel stands further away than that.
    const horizon = Math.max(60, len(sub(glass.eye, glass.to)) + 16);
    const v3 = (p: Program, name: string, v: V3) =>
      gl.uniform3f(p.u(name), v[0], v[1], v[2]);

    this.wield(main);
    v3(main, "uLampColour", lamp.colour);
    v3(main, "uAim", lamp.aim);
    v3(main, "uSky", room.sky);
    v3(main, "uSide", room.side);
    v3(main, "uFloor", room.floor);
    v3(main, "uBack", room.back);
    v3(main, "uBoardTo", norm(room.board?.to ?? [0, 0, 1]));
    v3(main, "uBoardColour", room.board?.colour ?? [0, 0, 0]);
    gl.uniform2f(
      main.u("uBoard"),
      room.board?.size ?? 2,
      room.board?.soft ?? 0.1,
    );
    gl.uniform4f(
      main.u("uSoft"),
      few ? (lamp.half * 2.3) / Math.sqrt(samples) : 0,
      lamp.cover,
      5,
      few ? 8 : 1,
    );
    gl.uniform2f(
      main.u("uDomeForm"),
      (2 * lamp.cover) / maps.small,
      few ? 0.16 : 0,
    );
    gl.uniform1i(main.u("uDomes"), q.domes);
    for (const [unit, name, kind, tex] of [
      [0, "uLampMap", gl.TEXTURE_2D, maps.lamp],
      [1, "uLampDeep", gl.TEXTURE_2D, maps.lamp],
      [2, "uDomeMap", gl.TEXTURE_2D_ARRAY, maps.dome],
      [3, "uPrint", gl.TEXTURE_2D_ARRAY, this.sheets[0]],
      [4, "uSecond", gl.TEXTURE_2D_ARRAY, this.sheets[1]],
      [5, "uGrain", gl.TEXTURE_2D, this.grain],
    ] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(kind, tex);
      gl.uniform1i(main.u(name), unit);
    }
    gl.bindSampler(1, this.plain);
    // Uploads and copies use a unit of their own from here on, so these stay as they are.
    gl.activeTexture(gl.TEXTURE6);

    for (let i = 0; i < samples; i++) {
      if (moving && samples > 1)
        bodies = this.load(parts((i + 0.5) / samples - 0.5));
      // Each of these runs through its own row of numbers, in its own order, so that none follows another.
      const [jx, jy] = spread(i, 1);
      const [la, lb] = spread(shuffled(i, samples, 73), 2);
      const [oa, ob] = spread(shuffled(i, samples, 29), 3);

      const from = add(
        lamp.at,
        add(
          mul(lampAxes.right, (la * 2 - 1) * lamp.half),
          mul(lampAxes.up, (lb * 2 - 1) * lamp.half),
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
      shade(maps.fbos[0], maps.size, lampSee);
      const domes = Array.from({ length: q.domes }, (_, k) => {
        // All around, evenly: a spiral from the top to the bottom.
        const all = samples * q.domes;
        const n = shuffled(i * q.domes + k, all, 61);
        const y = 1 - (2 * (n + 0.5)) / all;
        const r = Math.sqrt(1 - y * y);
        const a = n * 2.3999632;
        const to: V3 = [r * Math.cos(a), y, r * Math.sin(a)];
        const eye = add(lamp.aim, mul(to, lamp.cover * 2));
        const see = beam(
          eye,
          basis(eye, lamp.aim, few ? 0 : i * 1.7),
          lamp.cover,
          0.1,
          lamp.cover * 4,
        );
        shade(maps.fbos[1 + k], maps.small, see);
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
      const n = 0.08;
      const [hh, ww] = [tan * n, (tan * n * w) / h];
      const dx = (ww * (jx - 0.5) * 2) / w - (ox * n) / sharp;
      const dy = (hh * (jy - 0.5) * 2) / h - (oy * n) / sharp;
      const see = lens(
        eye,
        cam,
        [dx - ww, dx + ww, dy - hh, dy + hh],
        n,
        horizon,
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, pass.fbo);
      gl.viewport(0, 0, w, h);
      gl.clearColor(...room.back, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Depth first, so that only what is seen is lit.
      gl.colorMask(false, false, false, false);
      gl.uniformMatrix4fv(deep.u("uSee"), false, see);
      draw(true);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);

      this.wield(main);
      gl.uniformMatrix4fv(main.u("uSee"), false, see);
      gl.uniformMatrix4fv(main.u("uLampSee"), false, lampSee);
      v3(main, "uEye", eye);
      v3(main, "uLamp", from);
      gl.uniform4f(
        main.u("uLampForm"),
        lamp.fall,
        (2 * lamp.cover) / maps.size,
        near,
        far,
      );
      domes.forEach((d, k) => {
        v3(main, `uDomeTo[${k}]`, d.to);
        gl.uniformMatrix4fv(main.u(`uDomeSee[${k}]`), false, d.see);
      });
      gl.uniform1f(main.u("uTurn"), i * 5.588238);
      draw(true);

      gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.copy(pass.tex, 1 / samples);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      if (i % 16 === 15) gl.flush();
    }

    this.taken = { w, h, sum: sum.tex, bloom, vignette };
    this.show();
  }

  /** Puts what was filmed on the canvas. Costs next to nothing, so it can be done again. */
  show() {
    const { gl } = this;
    const taken = this.taken;
    if (!taken) return;
    const { w, h, sum, bloom, vignette } = taken;
    const { develop } = this.programs;
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE6);
    const last = smallest(w, h);
    const glow = this.target("glow", w, h, gl.RGBA16F, false, last + 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, glow.fbo);
    this.copy(sum, 1);
    gl.bindTexture(gl.TEXTURE_2D, glow.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    this.wield(develop);
    gl.uniform1i(develop.u("uGlow"), 6);
    gl.uniform1f(develop.u("uLast"), last);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, sum);
    gl.uniform1i(develop.u("uTex"), 7);
    gl.uniform4f(
      develop.u("uForm"),
      bloom,
      vignette,
      Math.max(1, w / h),
      Math.max(1, h / w),
    );
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindSampler(1, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** A shader that fails without a word: the graphics card is gone and the browser has not said so yet. */
  private broken(log: string | null) {
    this.empty = !log?.trim();
    return new Error(`Shader: ${log ?? ""}`);
  }

  /** Throws what the graphics card has to say against the picture. With `wait` it is really there afterwards. */
  finish(wait: boolean) {
    const { gl } = this;
    if (wait) {
      const pixel = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      // The picture has no transparent pixel. One that reads as empty was never drawn, and the browser
      // only says so after this frame has been handed over.
      this.empty = pixel[3] === 0;
    }
    const error = gl.getError();
    if (error && error !== gl.CONTEXT_LOST_WEBGL)
      throw new Error(`WebGL error ${error}`);
  }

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
        this.finish(true);
        if (this.lost) throw new Error(EMPTY);
        this.seen = true;
        done();
      } catch (error) {
        fail(error);
      }
    });
  }

  /**
   * Calls back once the graphics card is through with everything it was given. It builds its programs with the first
   * picture, and that one shows up much later than it was drawn. Returns how to call that off.
   */
  through(done: () => void) {
    const { gl } = this;
    const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      // The next canvas asks for itself.
      if (this.lost) return;
      if (mark && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED) {
        timer = setTimeout(look, 4);
        return;
      }
      gl.deleteSync(mark);
      done();
    };
    timer = setTimeout(look, 0);
    return () => clearTimeout(timer);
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
