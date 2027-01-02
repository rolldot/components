import type { Foil } from "./foil";
import {
  add,
  basis,
  beam,
  dot,
  len,
  lens,
  type M4,
  mul,
  shuffled,
  smallest,
  spread,
  sub,
  type V3,
} from "./math";
import {
  COPY,
  DEVELOP,
  FRAG,
  FULL,
  MOST,
  NOTHING,
  ROW,
  STATES,
  VERT,
} from "./shaders";

/** One balloon as the card draws it. */
export type Body = {
  air: number;
  /** How much further the filling is at the tail than at the far end. */
  ahead: number;
  /** How thick the front and the back may be: 1 is free, less is pressed. */
  thick: readonly [number, number];
  mouth: readonly [number, number];
  lean: number;
  bend: number;
  tip: V3;
  turn: Float32Array;
  cord: readonly [V3, V3, V3];
  colour: V3;
  ink: V3;
  skin: readonly [number, number, number, number];
  /** Its shape as the others mirror it: the middle, and a matrix that makes it a ball. */
  at: V3;
  into: Float32Array;
  /** 0 as long as others cover it. */
  seen: number;
};

export type Softbox = { at: V3; u: V3; v: V3; colour: V3 };
export type Shot = {
  eye: V3;
  to: V3;
  roll: number;
  /** Half the height of the picture at a distance of 1. */
  half: number;
  focus: V3;
  open: number;
  /** The large lamp: a square, `size` from its middle to each side. */
  lamp: { at: V3; size: number; colour: V3 };
  fill: { at: V3; colour: V3 };
  boxes: readonly [Softbox, Softbox];
  sky: V3;
  room: V3;
  wall: number;
  /** Half the size of the space in which bodies cast shadows. */
  cover: number;
  gain: number;
  glow: number;
  vignette: number;
  /** The balloons at a moment within the shutter, from -0.5 to 0.5. */
  bodies: (within: number) => Body[];
  moving: boolean;
};
export type Quality = { samples: number; map: number; domes: 0 | 1 | 2 };

/** The small creases of foil that has been folded: its slope in two directions, as a picture that repeats. */
const crumple = (size: number) => {
  const folds = [
    [1, 2, 0.13, 1],
    [3, -1, 0.61, 0.8],
    [2, 3, 0.37, 0.7],
    [-4, 1, 0.83, 0.5],
    [3, 5, 0.07, 0.42],
    [6, -3, 0.47, 0.34],
    [-2, 7, 0.29, 0.3],
    [8, 4, 0.71, 0.2],
  ] as const;
  const high = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size];
      // Folds are straight, but not quite: every one is bent a little by a wave that repeats as well.
      const wave = Math.sin((u + 2 * v) * 6.2831853) * 0.09;
      const other = Math.sin((3 * u - v) * 6.2831853 + 1.7) * 0.07;
      let h = 0;
      for (const [a, b, shift, high_] of folds) {
        const f = a * u + b * v + shift + wave * b * 0.5 + other * a * 0.4;
        const e = Math.abs(f - Math.floor(f) - 0.5) * 2;
        h += (high_ * e) / Math.hypot(a, b);
      }
      high[y * size + x] = h;
    }
  const at = (x: number, y: number) =>
    high[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  const out = new Uint8Array(size * size * 4);
  const put = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v * 0.5 + 0.5)) * 255);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      out.set(
        [
          put((at(x + 1, y) - at(x - 1, y)) * size * 0.07),
          put((at(x, y + 1) - at(x, y - 1)) * size * 0.07),
          128,
          255,
        ],
        (y * size + x) * 4,
      );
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
type Net = {
  vao: WebGLVertexArrayObject;
  rough: WebGLVertexArrayObject;
  fine: number;
  few: number;
  first: number;
  count: number;
  buffers: WebGLBuffer[];
};
type Mesh = {
  vao: WebGLVertexArrayObject;
  count: number;
  buffers: WebGLBuffer[];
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

/** Films balloons on a canvas. A picture depends on nothing but the shot it is given. */
export class Film {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Record<
    "main" | "deep" | "copy" | "develop",
    Program
  >;
  private readonly targets = new Map<string, Target>();
  private readonly plain: WebGLSampler;
  private readonly crumple: WebGLTexture;
  private readonly cord: Mesh;
  private readonly sum: number;
  private readonly blank: WebGLVertexArrayObject;
  private room: { mesh: Mesh; wall: number } | null = null;
  private nets: Net[] = [];
  private forms: [WebGLTexture, WebGLTexture] | null = null;
  private pages: {
    tex: WebGLTexture;
    half: readonly [number, number];
    ink: number;
  } | null = null;
  private airs = new Float32Array(STATES);
  private maps: Maps | null = null;

  /** The last picture read back as empty. */
  private empty = false;
  private seen = false;
  private taken: {
    shot: Shot;
    w: number;
    h: number;
    sum: WebGLTexture;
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
    this.blank = gl.createVertexArray();
    this.crumple = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.crumple);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      256,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      crumple(256),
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
    // A cord: seven sides, bent in the shader.
    const [round, long] = [7, 72];
    const points: number[] = [];
    const tri: number[] = [];
    for (let i = 0; i <= long; i++)
      for (let k = 0; k < round; k++) {
        const a = (k / round) * Math.PI * 2;
        points.push(0, 0, 0, 0, i / long, Math.cos(a), Math.sin(a), 0, 0, 0);
        if (i === long) continue;
        const [p, q] = [i * round + k, i * round + ((k + 1) % round)];
        tri.push(p, q, p + round, q, q + round, p + round);
      }
    this.cord = this.mesh(points, tri);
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

  private sharper(kind: number) {
    const { gl } = this;
    const more = gl.getExtension("EXT_texture_filter_anisotropic");
    if (more) gl.texParameterf(kind, more.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  private mesh(points: readonly number[], tri: readonly number[]): Mesh {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const [corners, order] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    for (const [at, n, off] of [
      [0, 4, 0],
      [1, 3, 4],
      [2, 3, 7],
    ] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, 40, off * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint32Array(tri),
      gl.STATIC_DRAW,
    );
    gl.bindVertexArray(null);
    return { vao, count: tri.length, buffers: [corners, order] };
  }
  private drop(mesh: { vao: WebGLVertexArrayObject; buffers: WebGLBuffer[] }) {
    this.gl.deleteVertexArray(mesh.vao);
    for (const b of mesh.buffers) this.gl.deleteBuffer(b);
  }

  /** Floor and wall in one piece, like the paper in a studio. */
  private roomOf(wall: number): Mesh {
    if (this.room?.wall === wall) return this.room.mesh;
    if (this.room) this.drop(this.room.mesh);
    const points: number[] = [];
    const tri: number[] = [];
    const bend = 1.7;
    const line: [number, number, number, number][] = [[60, 0, 0, 1]];
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * (Math.PI / 2);
      line.push([
        wall + bend - Math.sin(a) * bend,
        bend - Math.cos(a) * bend,
        Math.sin(a),
        Math.cos(a),
      ]);
    }
    line.push([wall, 90, 1, 0]);
    line.forEach(([z, y, nz, ny], i) => {
      for (const x of [-90, 90]) points.push(0, 0, 0, 0, x, y, z, 0, ny, nz);
      if (i > 0)
        tri.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const mesh = this.mesh(points, tri);
    this.room = { mesh, wall };
    return mesh;
  }

  /** The balloons there are from now on. All their fillings stay on the card. */
  load(foils: readonly Foil[]) {
    const { gl } = this;
    for (const n of this.nets) {
      this.drop(n);
      gl.deleteVertexArray(n.rough);
    }
    const sizes = foils.map((f) => f.count + f.rim);
    const total = sizes.reduce((a, b) => a + b * STATES, 0);
    const rows = Math.max(1, Math.ceil(total / ROW));
    const [place, slope] = [
      new Float32Array(rows * ROW * 4),
      new Float32Array(rows * ROW * 4),
    ];
    let first = 0;
    this.nets = foils.map((f, i): Net => {
      const count = sizes[i] ?? 0;
      f.states.forEach(({ p, n }, s) => {
        for (let k = 0; k < count; k++) {
          const at = (first + s * count + k) * 4;
          for (let c = 0; c < 3; c++) {
            place[at + c] = p[k * 3 + c] ?? 0;
            slope[at + c] = n[k * 3 + c] ?? 0;
          }
        }
      });
      // How far each point is from the end of the tail.
      let [low, far] = [0, 1];
      for (let k = 0; k < count; k++)
        if ((f.uv[k * 2 + 1] ?? 0) < (f.uv[low * 2 + 1] ?? 0)) low = k;
      const [tx, ty] = [f.uv[low * 2] ?? 0, f.uv[low * 2 + 1] ?? 0];
      const away = (k: number) =>
        Math.hypot((f.uv[k * 2] ?? 0) - tx, (f.uv[k * 2 + 1] ?? 0) - ty);
      for (let k = 0; k < count; k++) far = Math.max(far, away(k));
      const points = new Float32Array(count * 4);
      for (let k = 0; k < count; k++)
        points.set(
          [
            f.uv[k * 2] ?? 0,
            f.uv[k * 2 + 1] ?? 0,
            away(k) / far,
            k >= f.count ? 1 : 0,
          ],
          k * 4,
        );
      const corners = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      const buffers = [corners];
      const [vao, rough] = [f.tri, f.rough].map((tri) => {
        const own = gl.createVertexArray();
        const order = gl.createBuffer();
        buffers.push(order);
        gl.bindVertexArray(own);
        gl.bindBuffer(gl.ARRAY_BUFFER, corners);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        return own;
      }) as [WebGLVertexArrayObject, WebGLVertexArrayObject];
      const net = {
        vao,
        rough,
        fine: f.tri.length,
        few: f.rough.length,
        first,
        count,
        buffers,
      };
      first += count * STATES;
      return net;
    });
    foils[0]?.states.forEach((s, k) => {
      this.airs[k] = s.air;
    });
    for (const t of this.forms ?? []) gl.deleteTexture(t);
    this.forms = [place, slope].map((data) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        ROW,
        rows,
        0,
        gl.RGBA,
        gl.FLOAT,
        data,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return tex;
    }) as [WebGLTexture, WebGLTexture];
  }

  /** Prints the foil: white is ink, one page for each balloon. */
  print(
    pages: readonly ((c: CanvasRenderingContext2D) => void)[],
    half: readonly [number, number],
    ink: number,
  ) {
    const { gl } = this;
    if (this.pages) gl.deleteTexture(this.pages.tex);
    const paper = document.createElement("canvas");
    [paper.width, paper.height] = [
      Math.ceil(half[0] * 2 * ink),
      Math.ceil(half[1] * 2 * ink),
    ];
    const c = paper.getContext("2d", { willReadFrequently: true });
    if (!c) throw new Error("This browser has no canvas to print on.");
    const tex = gl.createTexture();
    const kind = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(kind, tex);
    gl.texStorage3D(
      kind,
      smallest(paper.width, paper.height) + 1,
      gl.R8,
      paper.width,
      paper.height,
      Math.max(1, pages.length),
    );
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.sharper(kind);
    pages.forEach((draw, i) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = "#000";
      c.fillRect(0, 0, paper.width, paper.height);
      c.fillStyle = "#fff";
      c.setTransform(ink, 0, 0, ink, paper.width / 2, paper.height / 2);
      draw(c);
      gl.texSubImage3D(
        kind,
        0,
        0,
        0,
        i,
        paper.width,
        paper.height,
        1,
        gl.RED,
        gl.UNSIGNED_BYTE,
        paper,
      );
    });
    gl.generateMipmap(kind);
    this.pages = {
      tex,
      half: [paper.width / ink / 2, paper.height / ink / 2],
      ink,
    };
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
      else gl.texStorage3D(kind, 1, gl.DEPTH_COMPONENT24, small, small, 2);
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
    const fbos = [0, 1, 2].map((k) => {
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

  private draw(
    program: Program,
    see: M4,
    bodies: readonly Body[],
    how: "shadow" | "quick" | "depth" | "colour",
    shot: Shot,
  ) {
    const { gl } = this;
    const { u } = program;
    this.wield(program);
    gl.uniformMatrix4fv(u("uSee"), false, see);
    gl.uniform1i(u("uKind"), 1);
    bodies.forEach((b, i) => {
      const net = this.nets[i];
      if (!net) return;
      gl.uniform2i(u("uNet"), net.first, net.count);
      gl.uniform4f(u("uAir"), b.air, b.ahead, b.thick[0], b.thick[1]);
      gl.uniform4f(u("uLean"), b.lean, b.bend, b.mouth[0], b.mouth[1]);
      gl.uniform3f(u("uTip"), ...b.tip);
      gl.uniformMatrix3fv(u("uTurn"), false, b.turn);
      if (how === "colour") {
        gl.uniform1i(u("uWho"), i);
        gl.uniform3f(u("uColour"), ...b.colour);
        gl.uniform3f(u("uInk"), ...b.ink);
        gl.uniform4f(u("uSkin"), ...b.skin);
        const page = this.pages;
        gl.uniform4f(
          u("uPage"),
          i,
          page?.half[0] ?? 1,
          page?.half[1] ?? 1,
          page?.ink ?? 1,
        );
      }
      const rough = how === "quick";
      gl.bindVertexArray(rough ? net.rough : net.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        rough ? net.few : net.fine,
        gl.UNSIGNED_INT,
        0,
        2,
      );
    });
    gl.uniform1i(u("uKind"), 2);
    if (how === "colour") {
      gl.uniform3f(u("uColour"), 0.62, 0.615, 0.6);
      gl.uniform4f(u("uSkin"), 0, 0.6, 0.1, 0.4);
    }
    gl.bindVertexArray(this.cord.vao);
    for (const b of bodies) {
      gl.uniform3fv(u("uCord[0]"), b.cord.flat());
      gl.drawElements(gl.TRIANGLES, this.cord.count, gl.UNSIGNED_INT, 0);
    }
    if (how === "shadow" || how === "quick") return;
    gl.uniform1i(u("uKind"), 0);
    if (how === "colour") {
      gl.uniform3f(u("uColour"), ...shot.room);
      gl.uniform4f(u("uSkin"), 0, 0.8, 0, 0.5);
    }
    const room = this.roomOf(shot.wall);
    gl.bindVertexArray(room.vao);
    gl.drawElements(gl.TRIANGLES, room.count, gl.UNSIGNED_INT, 0);
  }

  shoot(shot: Shot, w: number, h: number, q: Quality) {
    const { gl } = this;
    const { main, deep } = this.programs;
    const samples = Math.max(1, Math.round(q.samples));
    const pass = this.target("pass", w, h, gl.RGBA16F, true);
    const sum = this.target("sum", w, h, this.sum);
    const maps = this.shadowMaps(q.map);
    // With few pictures each one has to spread its shadow points itself.
    const few = samples < 48;
    const { lamp, cover, to: aim } = shot;

    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);

    let bodies = shot.bodies(0).slice(0, MOST);
    const cam = basis(shot.eye, aim, shot.roll);
    const sharp = Math.max(0.5, dot(sub(shot.eye, shot.focus), cam.back));
    const lampAxes = basis(lamp.at, aim);

    this.wield(main);
    const v3 = (name: string, v: V3) => gl.uniform3f(main.u(name), ...v);
    v3("uLampColour", lamp.colour);
    v3("uAim", aim);
    v3("uFill", shot.fill.at);
    v3("uFillColour", shot.fill.colour);
    v3("uSky", shot.sky);
    v3("uRoom", shot.room);
    gl.uniform1f(main.u("uWall"), shot.wall);
    shot.boxes.forEach((b, i) => {
      v3(`uBoxAt[${i}]`, b.at);
      v3(`uBoxU[${i}]`, b.u);
      v3(`uBoxV[${i}]`, b.v);
      v3(`uBoxColour[${i}]`, b.colour);
    });
    gl.uniform2f(main.u("uDomeForm"), (2 * cover) / maps.small, few ? 1.1 : 0);
    gl.uniform1i(main.u("uDomes"), q.domes);
    // The shadows of a quick picture come from the coarse net, which is not quite where the fine one is.
    gl.uniform1f(main.u("uClear"), few ? 0.03 : 0.004);
    for (const p of [main, deep]) {
      this.wield(p);
      gl.uniform1i(p.u("tPlace"), 3);
      gl.uniform1i(p.u("tSlope"), 4);
      gl.uniform1fv(p.u("uAirs[0]"), this.airs);
    }
    this.wield(main);
    for (const [unit, name, kind, tex] of [
      [0, "uLampMap", gl.TEXTURE_2D, maps.lamp],
      [1, "uLampDeep", gl.TEXTURE_2D, maps.lamp],
      [2, "uDomeMap", gl.TEXTURE_2D_ARRAY, maps.dome],
      [3, "tPlace", gl.TEXTURE_2D, this.forms?.[0] ?? null],
      [4, "tSlope", gl.TEXTURE_2D, this.forms?.[1] ?? null],
      [5, "tPrint", gl.TEXTURE_2D_ARRAY, this.pages?.tex ?? null],
      [6, "tCrumple", gl.TEXTURE_2D, this.crumple],
    ] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(kind, tex);
      gl.uniform1i(main.u(name), unit);
    }
    gl.bindSampler(1, this.plain);
    gl.activeTexture(gl.TEXTURE7);

    for (let i = 0; i < samples; i++) {
      if (shot.moving && samples > 1)
        bodies = shot.bodies((i + 0.5) / samples - 0.5).slice(0, MOST);
      // Each of these runs through its own row of numbers, in its own order, so that none follows another.
      const [jx, jy] = spread(i, 1);
      const [la, lb] = spread(shuffled(i, samples, 73), 2);
      const [oa, ob] = spread(shuffled(i, samples, 29), 3);

      const from = add(
        lamp.at,
        add(
          mul(lampAxes.right, (la * 2 - 1) * lamp.size),
          mul(lampAxes.up, (lb * 2 - 1) * lamp.size),
        ),
      );
      const away = len(sub(from, aim));
      const [near, far] = [
        Math.max(0.5, away - cover * 1.75),
        away + cover * 1.75,
      ];
      const reach = (cover * near) / away;
      const lampSee = lens(
        from,
        basis(from, aim, few ? 0 : i * 2.399),
        [-reach, reach, -reach, reach],
        near,
        far,
      );
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.1, 2);
      const shade = (k: number, size: number, see: M4) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, maps.fbos[k] ?? null);
        gl.viewport(0, 0, size, size);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        this.draw(deep, see, bodies, few ? "quick" : "shadow", shot);
      };
      shade(0, maps.size, lampSee);
      const domes = Array.from({ length: q.domes }, (_, k) => {
        // All around, evenly: a spiral from the top to the bottom.
        const all = samples * q.domes;
        const n = shuffled(i * q.domes + k, all, 61);
        const y = 1 - (2 * (n + 0.5)) / all;
        const r = Math.sqrt(1 - y * y);
        const a = n * 2.3999632;
        const to: V3 = [r * Math.cos(a), y, r * Math.sin(a)];
        const eye = add(aim, mul(to, cover * 2));
        const see = beam(
          eye,
          basis(eye, aim, few ? 0 : i * 1.7),
          cover,
          0.1,
          cover * 4,
        );
        shade(1 + k, maps.small, see);
        return { to, see };
      });
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // A few pictures would show the edges of what is not sharp several times. They get a smaller opening.
      const wide = Math.sqrt(oa) * shot.open * (few ? 0.35 : 1);
      const [ox, oy] = [
        wide * Math.cos(ob * Math.PI * 2),
        wide * Math.sin(ob * Math.PI * 2),
      ];
      const eye = add(shot.eye, add(mul(cam.right, ox), mul(cam.up, oy)));
      const n = 0.3;
      const [hh, ww] = [shot.half * n, (shot.half * n * w) / h];
      const dx = (ww * (jx - 0.5) * 2) / w - (ox * n) / sharp;
      const dy = (hh * (jy - 0.5) * 2) / h - (oy * n) / sharp;
      const see = lens(eye, cam, [dx - ww, dx + ww, dy - hh, dy + hh], n, 160);

      gl.bindFramebuffer(gl.FRAMEBUFFER, pass.fbo);
      gl.viewport(0, 0, w, h);
      gl.clearColor(...shot.sky, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Depth first, so that only what is seen is lit.
      gl.colorMask(false, false, false, false);
      this.draw(deep, see, bodies, "depth", shot);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);

      this.wield(main);
      gl.uniformMatrix4fv(main.u("uLampSee"), false, lampSee);
      v3("uEye", eye);
      v3("uLamp", from);
      gl.uniform4f(
        main.u("uLampForm"),
        (2 * cover) / maps.size,
        near,
        far,
        (lamp.size * 2.3) / Math.sqrt(samples),
      );
      domes.forEach((d, k) => {
        v3(`uDomeTo[${k}]`, d.to);
        gl.uniformMatrix4fv(main.u(`uDomeSee[${k}]`), false, d.see);
      });
      gl.uniform1f(main.u("uTurnBy"), i * 5.588238);
      gl.uniform1i(main.u("uCount"), bodies.length);
      bodies.forEach((b, k) => {
        gl.uniform4f(main.u(`bAt[${k}]`), ...b.at, b.seen);
        v3(`bColour[${k}]`, b.colour);
        gl.uniformMatrix3fv(main.u(`bInto[${k}]`), false, b.into);
      });
      this.draw(main, see, bodies, "colour", shot);

      gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.copy(pass.tex, 1 / samples);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      if (i % 16 === 15) gl.flush();
    }
    this.taken = { shot, w, h, sum: sum.tex };
    this.show();
  }

  /** Puts what was filmed on the canvas. Costs next to nothing, so it can be done again. */
  show() {
    const { gl } = this;
    const taken = this.taken;
    if (!taken) return;
    const { shot, w, h, sum } = taken;
    const { develop } = this.programs;
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE7);
    const glow = this.target(
      "glow",
      w,
      h,
      gl.RGBA16F,
      false,
      smallest(w, h) + 1,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, glow.fbo);
    this.copy(sum, 1);
    gl.bindTexture(gl.TEXTURE_2D, glow.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    this.wield(develop);
    gl.uniform1i(develop.u("uGlow"), 7);
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D, sum);
    gl.uniform1i(develop.u("uTex"), 8);
    gl.uniform4f(
      develop.u("uForm"),
      shot.glow,
      shot.vignette,
      Math.max(1, w / h),
      Math.max(1, h / w),
    );
    gl.uniform1f(develop.u("uGain"), shot.gain);
    gl.bindVertexArray(this.blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindSampler(1, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  private copy(tex: WebGLTexture, gain: number) {
    const { gl } = this;
    const { copy } = this.programs;
    this.wield(copy);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(copy.u("uTex"), 7);
    gl.uniform1f(copy.u("uGain"), gain);
    gl.bindVertexArray(this.blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private wield(program: Program) {
    this.gl.useProgram(program.p);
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

  get lost() {
    return this.empty || this.gl.isContextLost();
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/** Three axes as the columns of a matrix. */
export const columns = (a: V3, b: V3, c: V3) =>
  new Float32Array([...a, ...b, ...c]);
/** Makes a ball with a radius of 1 out of a body with these axes and these three radii. */
export const ball = (a: V3, b: V3, c: V3, [x, y, z]: V3) => {
  const [p, q, r] = [mul(a, 1 / x), mul(b, 1 / y), mul(c, 1 / z)];
  return new Float32Array([
    ...[p[0], q[0], r[0]],
    ...[p[1], q[1], r[1]],
    ...[p[2], q[2], r[2]],
  ]);
};
