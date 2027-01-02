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
import {
  bodyFrag,
  bodyVert,
  COAT,
  COPY,
  DEVELOP,
  deepFrag,
  FULL,
  type Kind,
} from "./shaders";

type V4 = readonly [number, number, number, number];
/** One body in the room. */
export type Part = {
  mesh: string;
  kind?: Kind;
  at: M4;
  colour: V3;
  /** 0 is a mirror, 1 is chalk. */
  rough: number;
  metal?: number;
  /** Fine unevenness of the surface: how strong, and how many times it repeats over one unit. */
  grain?: readonly [number, number];
  /** How much of it is smeared with paint: from 0 to 1, and between which places along it. */
  smear?: readonly [much: number, from: number, to: number];
  /** For the roller: how wet it is. For foil: the line it is rolled up to, the direction of that, the radius. */
  own?: V4;
  /** For foil: middle and half size of its piece of the wall. */
  field?: V4;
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
  core: V4;
  /** The window the light falls through: where its middle lies on the wall, how far it reaches, how broad its bars are. */
  window?: {
    on: V3;
    right: V3;
    up: V3;
    bar: number;
    rows: number;
    columns: number;
    dim: number;
  };
};

export type Room = {
  /** Light from above, from the side and from below. */
  sky: V3;
  side: V3;
  floor: V3;
  /** What the wall runs into, and how far from its middle. */
  back: V3;
  fade: number;
  /** A row of windows behind the camera that only wet paint shows: where they begin in height, how high they are, from one to the next, how bright. */
  panes: V4;
  /** A pale surface somewhere in the room. Metal and wet paint show it. */
  boards?: {
    to: V3;
    w: number;
    h: number;
    soft?: number;
    colour: V3;
    roll?: number;
  }[];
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

/** What the wall looks like at one moment. */
export type Coat = {
  along: V4;
  stripe: V4;
  tape: V4;
  span: V4;
  drip: V4;
  swell: V4;
  dents: number;
  roll: V4;
  ink: V3;
  paint: V3;
  tapeColour: V3;
};
/** A page printed on the wall: its middle, half its size, and the directions its lines and columns run in. */
export type Page = { at: V4; axes: V4 };

export type Shot = {
  lens: Lens;
  lamp: Lamp;
  room: Room;
  coat: Coat;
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
  /** Dots of the relief for every dot of the picture. */
  relief: number;
  /** Points every shadow of the lamp and of the room is spread over, where only a few pictures are averaged. */
  points?: number;
  taps?: number;
};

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

const KINDS: readonly Kind[] = ["plain", "wall", "cover", "foil"];
const FLOATS = 16 + 4 * 4;
const GRAIN = 128;
/**
 * When picture `k`, from 0 to 1, is taken, from -0.5 to 0.5. The shutter opens and closes gradually, so that most of the
 * light comes from the middle of its time. One that snaps would show the edges of a moving letter twice.
 */
const shutter = (k: number) =>
  k < 0.5 ? Math.sqrt(k / 2) - 0.5 : 0.5 - Math.sqrt((1 - k) / 2);
/** With fewer pictures than this each one has to spread its shadow points itself. */
const FEW = 48;

/** Picture `i` of `count` in another order. The order must not fall into step with the count, or many pictures share one place. */
const shuffled = (i: number, count: number, stride: 29 | 61 | 73) =>
  (i * (count % stride === 0 ? 47 : stride)) % count;

/** How far the lens sees. In a narrow picture it stands far off. */
const depthOf = ({ eye, to }: Lens) => Math.max(60, len(sub(eye, to)) * 3);

type Body = {
  vao: WebGLVertexArrayObject;
  count: number;
  n: number;
  kind: Kind;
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
  coat: Target;
  bodies: Body[];
  cam: Basis;
  lampAxes: Basis;
};

/** What an export stops with when a picture was never drawn. The browser would hand over an empty frame. */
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
  private readonly lit: Record<Kind, Program>;
  private readonly deep: Record<Kind, Program>;
  private readonly flat: Record<"coat" | "copy" | "develop", Program>;
  private readonly meshes = new Map<
    string,
    { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] }
  >();
  private readonly targets = new Map<string, Target>();
  private print: WebGLTexture;
  private readonly grain: WebGLTexture;
  private readonly stencil: WebGLTexture;
  private readonly way: WebGLTexture;
  private stencilBox: V4 = [0, 0, 1, 1];
  private pages: readonly Page[] = [];
  private readonly sum: number;
  /** One set for a film that plays and one for a picture that stands. */
  private readonly maps = new Map<number, Maps>();
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  /** The last picture read back as empty. */
  private empty = false;
  /** The browser has shown a picture of this canvas. */
  private seen = false;
  /** After this the page waits for the shaders, whatever the driver says about them. */
  private readonly patience = performance.now() + 10_000;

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
    const each = (make: (kind: Kind) => Program) =>
      Object.fromEntries(KINDS.map((k) => [k, make(k)])) as Record<
        Kind,
        Program
      >;
    this.lit = each((k) => this.program(bodyVert(k), bodyFrag(k)));
    this.deep = each((k) => this.program(bodyVert(k), deepFrag(k)));
    this.flat = {
      coat: this.program(FULL, COAT),
      copy: this.program(FULL, COPY),
      develop: this.program(FULL, DEVELOP),
    };
    this.print = gl.createTexture();
    this.stencil = this.plain();
    this.way = this.plain();
    this.grain = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.grain);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      GRAIN,
      GRAIN,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      grainPicture(GRAIN),
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    this.sharper(gl.TEXTURE_2D);
  }

  private plain() {
    const { gl } = this;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [what, how] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, what, how);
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

  private get programs() {
    return [this.lit, this.deep, this.flat].flatMap((all) =>
      Object.values(all),
    );
  }

  /** Whether the shaders are compiled. Asking does not hold the page up where the browser can tell. */
  get compiled() {
    const { gl } = this;
    const parallel = this.parallel;
    if (!parallel || gl.isContextLost() || performance.now() > this.patience)
      return true;
    return this.programs.every(({ p }) =>
      gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR),
    );
  }

  /** Throws what the graphics card has to say against the shaders. */
  check() {
    const { gl } = this;
    for (const { p, made } of this.programs) {
      if (gl.getProgramParameter(p, gl.LINK_STATUS) || gl.isContextLost())
        continue;
      const why = made.map((s) => gl.getShaderInfoLog(s) ?? "").join(" ");
      const log = `${why} ${gl.getProgramInfoLog(p) ?? ""}`;
      // A shader that fails without a word: the graphics card is gone, and the browser has not said so yet.
      this.empty = !log.trim();
      throw new Error(`Shader: ${log}`);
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
      [2, 2, 6],
    ] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, 32, off * 4);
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

  /** Makes room for the pages on the wall, all of one size. */
  sheet(w: number, h: number, pages: readonly Page[]) {
    const { gl } = this;
    this.pages = pages;
    gl.deleteTexture(this.print);
    this.print = gl.createTexture();
    const kind = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(kind, this.print);
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    gl.texStorage3D(kind, levels, gl.R8, w, h, Math.max(1, pages.length));
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.sharper(kind);
  }

  /** Prints one page: white is ink, black is none. */
  page(k: number, picture: HTMLCanvasElement) {
    const { gl } = this;
    const { width: w, height: h } = picture;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.print);
    gl.texSubImage3D(
      ...([gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, w, h, 1] as const),
      gl.RED,
      gl.UNSIGNED_BYTE,
      picture,
    );
  }
  dry() {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.print);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }

  /** The letters: how far every point of a field lies inside them, in units of the wall. */
  letters(w: number, h: number, inside: Float32Array, box: V4) {
    const { gl } = this;
    this.stencilBox = box;
    gl.bindTexture(gl.TEXTURE_2D, this.stencil);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const [kind, one] = [gl.TEXTURE_2D, gl.RED];
    gl.texImage2D(kind, 0, gl.R16F, w, h, 0, one, gl.FLOAT, inside);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  /** When the roller passed every place along the stripe, and how much paint it had then. */
  passes(table: Float32Array) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.way);
    const kind = gl.TEXTURE_2D;
    const n = table.length / 4;
    gl.texImage2D(kind, 0, gl.RGBA32F, n, 1, 0, gl.RGBA, gl.FLOAT, table);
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
      levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter,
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
    // While it plays, the shadows of the room come from few sides. A coarse map blurs their edges and costs less.
    const small = size > 1024 ? size / 2 : size / 4;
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

  private load(parts: Part[]): Body[] {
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
        const [much, from, to] = p.smear ?? [0, 0, 1];
        d.set(p.at, k * FLOATS);
        d.set(
          [
            ...[...p.colour, p.rough],
            ...[p.metal ?? 0, ...(p.grain ?? [0, 1]), much],
            ...(p.own ?? [3.7 * k, 1.3, from, to]),
            ...(p.field ?? [0, 0, 1, 1]),
          ],
          k * FLOATS + 16,
        );
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[0] ?? null);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      return [{ ...m, n: group.length, kind: group[0]?.kind ?? "plain" }];
    });
  }

  private take: Take | null = null;

  /** The part of the wall the lens sees, with a margin: left, bottom, right, top. */
  private inView(glass: Lens, cam: Basis, aspect: number): V4 {
    const tan = Math.tan((glass.angle * Math.PI) / 360);
    const most = depthOf(glass);
    const spots = [-1, 1].flatMap((x) =>
      [-1, 1].map((y) => {
        const d = add(
          add(mul(cam.right, x * tan * aspect), mul(cam.up, y * tan)),
          mul(cam.back, -1),
        );
        const far = Math.min(glass.eye[2] / Math.max(-d[2], 0.05), most);
        return add(glass.eye, mul(d, far));
      }),
    );
    const xs = spots.map((p) => p[0]);
    const ys = spots.map((p) => p[1]);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const m = 0.03 * Math.max(x1 - x0, y1 - y0);
    return [
      Math.max(x0 - m, -58),
      Math.max(y0 - m, -58),
      Math.min(x1 + m, 58),
      Math.min(y1 + m, 58),
    ];
  }

  private place(program: Program, coat: Coat, box: V4) {
    const { gl } = this;
    gl.uniform4f(program.u("uAlong"), ...coat.along);
    gl.uniform4f(program.u("uStripe"), ...coat.stripe);
    gl.uniform4f(program.u("uTape"), ...coat.tape);
    gl.uniform4f(program.u("uBox"), ...box);
    gl.uniform4f(program.u("uStencilBox"), ...this.stencilBox);
  }

  /** Works out the relief of the wall and of the paint on it. */
  private lay(coat: Coat, box: V4, w: number, h: number) {
    const { gl } = this;
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    const to = this.target("coat", w, h, gl.RGBA16F, false, levels);
    const { coat: own } = this.flat;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.wield(own);
    this.place(own, coat, box);
    gl.uniform4f(own.u("uSpan"), ...coat.span);
    gl.uniform4f(own.u("uDrip"), ...coat.drip);
    gl.uniform4f(own.u("uSwell"), ...coat.swell);
    gl.uniform1f(own.u("uDents"), coat.dents);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.stencil);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.way);
    gl.uniform1i(own.u("uStencil"), 4);
    gl.uniform1i(own.u("uWay"), 5);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    gl.viewport(0, 0, w, h);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, to.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    return to;
  }

  /** Sets a shot up. `add` exposes it, as often as there is time for, and `show` develops what is there so far. */
  begin(shot: Shot, w: number, h: number, q: Quality) {
    const { gl } = this;
    const { lens: glass, lamp, room, parts, coat } = shot;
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
    const cam = basis(glass.eye, glass.to, glass.roll ?? 0);
    const box = this.inView(glass, cam, w / h);
    const relief = this.lay(
      coat,
      box,
      Math.round(w * q.relief),
      Math.round(h * q.relief),
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.take = {
      ...{ shot, w, h, few, pass, sum, maps, cam, coat: relief },
      q: { ...q, samples },
      done: 0,
      bodies: this.load(parts(0)),
      lampAxes: basis(lamp.at, lamp.aim),
    };
    for (const kind of KINDS) {
      const deep = this.deep[kind];
      this.wield(deep);
      this.place(deep, coat, box);
      gl.uniform1i(deep.u("uStencil"), 4);
      const own = this.lit[kind];
      const v3 = (name: string, v: V3) => gl.uniform3f(own.u(name), ...v);
      this.wield(own);
      this.place(own, coat, box);
      v3("uInk", coat.ink);
      v3("uPaint", coat.paint);
      v3("uTapeColour", coat.tapeColour);
      gl.uniform4f(own.u("uRoll"), ...coat.roll);
      for (const k of [0, 1]) {
        const page = this.pages[k];
        gl.uniform4f(own.u(`uPage[${k}]`), ...(page?.at ?? [0, 99, 0.1, 0.1]));
        gl.uniform4f(own.u(`uPageAxes[${k}]`), ...(page?.axes ?? [1, 0, 0, 1]));
      }
      v3("uLampColour", lamp.colour);
      v3("uLampHome", lamp.at);
      v3("uAim", lamp.aim);
      v3("uSky", room.sky);
      v3("uSide", room.side);
      v3("uFloor", room.floor);
      v3("uBack", room.back);
      gl.uniform1f(own.u("uFade"), room.fade);
      gl.uniform4f(own.u("uPanes"), ...room.panes);
      const boards = (room.boards ?? []).slice(0, 6);
      gl.uniform1i(own.u("uBoards"), boards.length);
      boards.forEach((b, k) => {
        const ax = basis([0, 0, 0], b.to, b.roll ?? 0);
        v3(`uBoardTo[${k}]`, norm(b.to));
        v3(`uBoardX[${k}]`, mul(ax.right, 1 / b.w));
        v3(`uBoardY[${k}]`, mul(ax.up, 1 / b.h));
        gl.uniform4f(own.u(`uBoardColour[${k}]`), ...b.colour, b.soft ?? 0.08);
      });
      const pane = lamp.window;
      // The window stands between the lamp and the wall, so a broad lamp softens its edges.
      const near = 0.42;
      const size = (v: V3) => mul(v, 1 / (dot(v, v) * (1 - near)));
      v3(
        "uPaneOn",
        pane ? add(mul(pane.on, 1 - near), mul(lamp.at, near)) : [0, 0, 0],
      );
      v3("uPaneX", pane ? size(pane.right) : [1, 0, 0]);
      v3("uPaneY", pane ? size(pane.up) : [0, 1, 0]);
      gl.uniform4f(
        own.u("uPane"),
        pane?.columns ?? 1,
        pane?.rows ?? 1,
        (pane?.bar ?? 0) * (1 - near),
        pane ? 1 : 0,
      );
      gl.uniform1f(own.u("uDim"), pane?.dim ?? 1);
      gl.uniform1f(own.u("uPaneSoft"), few ? lamp.half * near * 1.05 : 0.003);
      gl.uniform3f(
        own.u("uSoft"),
        lamp.half * 1.15,
        lamp.cover,
        few ? (q.points ?? 12) : 1,
      );
      gl.uniform4f(own.u("uCore"), ...lamp.core);
      gl.uniform2f(
        own.u("uDomeForm"),
        (2 * lamp.cover) / maps.small,
        few ? 0.6 : 0,
      );
      gl.uniform1i(own.u("uDomes"), q.domes);
      gl.uniform1i(own.u("uTaps"), few ? (q.taps ?? 8) : 1);
      for (const [name, unit] of [
        ["uLampMap", 0],
        ["uDomeMap", 1],
        ["uPrint", 2],
        ["uCoat", 3],
        ["uStencil", 4],
        ["uGrain", 5],
      ] as const)
        gl.uniform1i(own.u(name), unit);
    }
  }

  private wield(program: Program) {
    this.gl.useProgram(program.p);
  }

  private draw(programs: Record<Kind, Program>, see: M4, shadow: boolean) {
    const { gl } = this;
    for (const b of this.take?.bodies ?? []) {
      // The wall lies behind everything: nothing is in its shadow.
      if (shadow && b.kind === "wall") continue;
      const own = programs[b.kind];
      this.wield(own);
      gl.uniformMatrix4fv(own.u("uSee"), false, see);
      gl.bindVertexArray(b.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, 0, b.n);
    }
  }

  private shade(fbo: WebGLFramebuffer | undefined, size: number, see: M4) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo ?? null);
    gl.viewport(0, 0, size, size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.draw(this.deep, see, true);
  }

  /** Exposes up to `count` more pictures. True once all of them are there. */
  add(count: number): boolean {
    const { gl } = this;
    const take = this.take;
    if (!take) return true;
    const { shot, w, h, q, few, pass, sum, maps, cam, lampAxes } = take;
    const { lens: glass, lamp, room, parts, moving } = shot;
    const { samples } = q;
    const sharp = dot(sub(glass.eye, glass.focus), cam.back);
    const tan = Math.tan((glass.angle * Math.PI) / 360);
    for (const [unit, kind, tex] of [
      [0, gl.TEXTURE_2D, maps.lamp],
      [1, gl.TEXTURE_2D_ARRAY, maps.dome],
      [2, gl.TEXTURE_2D_ARRAY, this.print],
      [3, gl.TEXTURE_2D, take.coat.tex],
      [4, gl.TEXTURE_2D, this.stencil],
      [5, gl.TEXTURE_2D, this.grain],
    ] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(kind, tex);
    }
    // Uploads and copies use a unit of their own from here on, so these stay as they are.
    gl.activeTexture(gl.TEXTURE6);
    gl.disable(gl.CULL_FACE);

    const end = Math.min(samples, take.done + Math.max(1, count));
    for (let i = take.done; i < end; i++) {
      if (moving && samples > 1)
        take.bodies = this.load(parts(shutter((i + 0.5) / samples)));
      // Each of these runs through its own row of numbers, in its own order, so that none follows another.
      const [jx, jy] = spread(i, 1);
      const [la, lb] = spread(shuffled(i, samples, 73), 2);
      const [oa, ob] = spread(shuffled(i, samples, 29), 3);

      // With a few pictures the shadows are soft by themselves. The lamp stays where it is, and one map does for all.
      const roam = few ? 0 : lamp.half;
      const from = add(
        lamp.at,
        add(
          mul(lampAxes.right, (la * 2 - 1) * roam),
          mul(lampAxes.up, (lb * 2 - 1) * roam),
        ),
      );
      const away = len(sub(from, lamp.aim));
      const [near, far] = [
        // Nothing ever comes nearer to the lamp than this.
        Math.max(1.3, away - lamp.cover * 1.75),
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
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.1, 2);
      if (!few || moving || i === 0)
        this.shade(maps.fbos[0], maps.size, lampSee);
      const domes = Array.from({ length: q.domes }, (_, k) => {
        // All around, evenly: a spiral from the top to the bottom.
        const n = i * q.domes + k;
        const all = samples * q.domes;
        const turn = shuffled(n, all, 61);
        const y = 1 - (2 * (turn + 0.5)) / all;
        const r = Math.sqrt(1 - y * y);
        const a = turn * 2.3999632;
        const to: V3 = [r * Math.cos(a), y, r * Math.sin(a)];
        const eye = add(lamp.aim, mul(to, lamp.cover * 2));
        const see = beam(
          eye,
          basis(eye, lamp.aim, few ? 0 : i * 1.7),
          lamp.cover,
          0.1,
          lamp.cover * 4,
        );
        this.shade(maps.fbos[1 + k], maps.small, see);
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
        depthOf(glass),
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, pass.fbo);
      gl.viewport(0, 0, w, h);
      gl.clearColor(...room.back, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Depth first, so that only what is seen is lit.
      gl.colorMask(false, false, false, false);
      this.draw(this.deep, see, false);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);

      for (const kind of new Set(take.bodies.map((b) => b.kind))) {
        const own = this.lit[kind];
        this.wield(own);
        gl.uniformMatrix4fv(own.u("uLampSee"), false, lampSee);
        gl.uniform3f(own.u("uEye"), ...eye);
        gl.uniform3f(own.u("uLamp"), ...from);
        gl.uniform2f(
          own.u("uLampForm"),
          lamp.fall,
          (2 * lamp.cover) / maps.size,
        );
        domes.forEach((d, k) => {
          gl.uniform3f(own.u(`uDomeTo[${k}]`), ...d.to);
          gl.uniformMatrix4fv(own.u(`uDomeSee[${k}]`), false, d.see);
        });
        // Turned from picture to picture and never from pixel to pixel: that would show as grain while it plays.
        gl.uniform1f(own.u("uTurn"), (i * 0.381966) % 1);
      }
      this.draw(this.lit, see, false);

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
    const { develop } = this.flat;
    const { w, h, sum } = take;
    const { bloom, vignette } = take.shot;
    const [gw, gh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const steps = Math.floor(Math.log2(Math.max(gw, gh)));
    const glow = this.target("glow", gw, gh, gl.RGBA16F, false, steps + 1);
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
    gl.uniform1f(develop.u("uSteps"), steps);
    gl.uniform1f(develop.u("uGain"), 1 / take.done);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, sum.tex);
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
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Asks whether anything went wrong. For a render it also waits until the picture is really there. */
  finish(wait = true) {
    const { gl } = this;
    if (wait) {
      const dot = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
      // The picture is opaque everywhere. A dot that reads as empty was never drawn, and the browser says so only after the frame has left.
      this.empty = dot[3] === 0;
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
    const { copy } = this.flat;
    this.wield(copy);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(copy.u("uTex"), 6);
    gl.uniform1f(copy.u("uGain"), gain);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
