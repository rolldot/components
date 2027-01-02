import type { Moment, Plan } from "./action";
import { DEVELOP, FULL, GLASS } from "./shader";

export type V3 = [number, number, number];
/** The colours of a scene, in linear light. */
export type Look = {
  dark: boolean;
  /** The background comes from CSS, and the canvas only adds shadow and glow to it. */
  bare: boolean;
  accent: V3;
  room: V3;
  ink: V3;
  /** The print where the liquid stands behind it. */
  inkWet: V3;
};
/** Something printed on the glass: where it goes, and how many pixels a unit has. */
export type Page = {
  canvas: HTMLCanvasElement;
  low: number;
  high: number;
  density: number;
};

type Program = {
  p: WebGLProgram;
  made: WebGLShader[];
  u: (name: string) => WebGLUniformLocation | null;
};

/** A graphics process that starts anew leaves canvases behind that are empty, and nobody is told. */
export const EMPTY =
  "the graphics card let go of the canvas while this picture was drawn. Render again, and with a lower --concurrency if it happens more often.";

/** Calls back once the browser has put up two more pictures. */
const refreshed = (done: () => void) => {
  let next = requestAnimationFrame(() => {
    next = requestAnimationFrame(done);
  });
  return () => cancelAnimationFrame(next);
};

/** Draws the glass on a canvas. A picture depends on nothing but what it is given. */
export class Film {
  private readonly gl: WebGL2RenderingContext;
  private readonly glass: Program;
  private readonly develop: Program;
  private readonly pages: [WebGLTexture, WebGLTexture];
  private readonly shown: (HTMLCanvasElement | null)[] = [null, null];
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  private target: {
    w: number;
    h: number;
    tex: WebGLTexture;
    fbo: WebGLFramebuffer;
  } | null = null;
  private empty = false;
  private seen = false;
  private checked = false;
  private fence: WebGLSync | null = null;
  private warmed = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      depth: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    if (gl?.isContextLost())
      throw new Error("The graphics card has let go of this canvas.");
    if (!gl?.getExtension("EXT_color_buffer_float"))
      throw new Error("This browser offers no WebGL 2 with float textures.");
    this.gl = gl;
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.glass = this.program(FULL, GLASS);
    this.develop = this.program(FULL, DEVELOP);
    this.pages = [gl.createTexture(), gl.createTexture()];
  }

  /** Hands both shaders to the graphics card and does not wait for it. */
  private program(vert: string, frag: string): Program {
    const { gl } = this;
    const p = gl.createProgram();
    const made = (
      [
        [gl.VERTEX_SHADER, vert],
        [gl.FRAGMENT_SHADER, frag],
      ] as const
    ).map(([kind, source]) => {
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
    if (this.checked || !parallel || gl.isContextLost()) return true;
    return [this.glass, this.develop].every(({ p }) =>
      gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR),
    );
  }

  /** Throws what the graphics card has to say against the shaders. */
  check() {
    if (this.checked) return;
    const { gl } = this;
    for (const { p, made } of [this.glass, this.develop]) {
      if (gl.getProgramParameter(p, gl.LINK_STATUS) || gl.isContextLost())
        continue;
      const why = made.map((s) => gl.getShaderInfoLog(s)).join(" ");
      throw new Error(`Shader: ${why} ${gl.getProgramInfoLog(p)}`);
    }
    this.checked = true;
  }

  /** Puts a print on the glass: 0 is the title above the line, 1 the percentage below it. */
  print(slot: 0 | 1, page: Page) {
    if (this.shown[slot] === page.canvas) return;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, this.pages[slot]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      page.canvas,
    );
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    this.shown[slot] = page.canvas;
  }

  /** Where a picture is collected. Preview and export share its format, so that the card needs one pipeline for both. */
  private screen(w: number, h: number) {
    const { gl } = this;
    const old = this.target;
    gl.activeTexture(gl.TEXTURE2);
    if (old && old.w === w && old.h === h) {
      gl.bindTexture(gl.TEXTURE_2D, old.tex);
      return old;
    }
    if (old) {
      gl.deleteTexture(old.tex);
      gl.deleteFramebuffer(old.fbo);
    }
    const [tex, fbo] = [gl.createTexture(), gl.createFramebuffer()];
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    this.target = { w, h, tex, fbo };
    return this.target;
  }

  private set(
    plan: Plan,
    m: Moment,
    pages: [Page, Page],
    w: number,
    h: number,
  ) {
    const { gl } = this;
    const { u } = this.glass;
    const pixel = m.high / h;
    gl.uniform4f(u("uView"), m.middle, pixel, w / 2, h / 2);
    gl.uniform2f(u("uEye"), ...m.eye);
    gl.uniform4f(u("uGlass"), plan.floor, plan.line, plan.top, plan.inner);
    for (const [name, value] of [
      ["uLevel", m.level],
      ["uCrest", m.crest],
      ["uTip", m.tip],
      ["uBulge", m.bulge],
      ["uPuddle", m.puddle],
      ["uDry", m.dry],
      ["uSheen", m.sheen],
      ["uLong", m.long],
      ["uTurn", m.turn],
    ] as const)
      gl.uniform1f(u(name), value);
    gl.uniform2f(u("uRipple"), ...m.ripple);
    gl.uniform2f(u("uRing"), ...m.ring);
    gl.uniform2f(u("uTilt"), ...m.tilt);
    gl.uniform2f(u("uDent"), ...m.dent);
    gl.uniform4f(u("uDrop"), ...m.drop);
    gl.uniform3f(u("uStream"), ...m.stream);
    const runs = new Float32Array(12);
    m.runs.forEach((r, i) => {
      runs.set([r.angle, r.end, r.width, r.seed], i * 4);
    });
    gl.uniform4fv(u("uRun"), runs);
    for (const [name, page] of [
      ["uLabelAt", pages[0]],
      ["uNumberAt", pages[1]],
    ] as const)
      gl.uniform4f(
        u(name),
        plan.arc,
        page.low,
        page.high,
        Math.max(0, Math.log2(page.density * pixel * 0.86)),
      );
  }

  private light(look: Look) {
    const { gl } = this;
    const { p, u } = this.glass;
    gl.useProgram(p);
    gl.uniform1i(u("uLabel"), 0);
    gl.uniform1i(u("uNumber"), 1);
    gl.uniform1i(u("uRaw"), 2);
    gl.uniform1f(u("uDark"), look.dark ? 1 : 0);
    gl.uniform1f(u("uBare"), look.bare ? 1 : 0);
    gl.uniform3f(u("uAccent"), ...look.accent);
    gl.uniform3f(u("uRoom"), ...look.room);
    gl.uniform3f(u("uInk"), ...look.ink);
    gl.uniform3f(u("uInkWet"), ...look.inkWet);
  }

  private bindPages() {
    const { gl } = this;
    this.pages.forEach((page, slot) => {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, page);
    });
  }

  private fill(mode: number, x: number, y: number) {
    const { gl } = this;
    const { u } = this.glass;
    gl.uniform1i(u("uMode"), mode);
    gl.uniform2f(u("uJitter"), x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Starts an empty sum of so many pictures. */
  private gather(samples: number) {
    const { gl } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendColor(0, 0, 0, 1 / samples);
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE);
  }

  /**
   * Draws everything once, a few pixels small, and wipes it away: a graphics card builds what it needs at the first use,
   * and that must not hold up the film. Tells whether the card is through with it, and never waits.
   */
  warm(plan: Plan, m: Moment, look: Look, pages: [Page, Page]) {
    const { gl } = this;
    if (this.warmed) return true;
    if (!this.fence) {
      this.live(plan, m, look, pages, 4, 4);
      this.fine(plan, () => m, look, pages, 4, 4, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (this.fence) return false;
    } else if (gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED)
      return false;
    gl.deleteSync(this.fence);
    this.fence = null;
    this.warmed = true;
    return true;
  }

  /** The quick picture: one look at every pixel, and one more where edges and fine lines would flicker. */
  live(
    plan: Plan,
    m: Moment,
    look: Look,
    pages: [Page, Page],
    w: number,
    h: number,
  ) {
    const { gl } = this;
    const { fbo } = this.screen(w, h);
    this.bindPages();
    gl.viewport(0, 0, w, h);
    this.light(look);
    this.set(plan, m, pages, w, h);
    // The picture that is being drawn must not be one it reads from.
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    this.gather(1);
    this.fill(0, -0.25, -0.25);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, this.target?.tex ?? null);
    this.fill(1, 0, 0);
  }

  /**
   * The finished picture: many looks at every pixel, spread over the time the shutter is open.
   * `first` and `last` take only a part of them, and the picture goes up with the last one.
   */
  fine(
    plan: Plan,
    at: (share: number) => Moment,
    look: Look,
    pages: [Page, Page],
    w: number,
    h: number,
    samples: number,
    first = 0,
    last = samples,
  ) {
    const { gl } = this;
    const { fbo, tex } = this.screen(w, h);
    this.bindPages();
    gl.viewport(0, 0, w, h);
    this.light(look);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    if (first) gl.enable(gl.BLEND);
    else this.gather(samples);
    for (let i = first; i < last; i++) {
      this.set(plan, at((i + 0.5) / samples - 0.5), pages, w, h);
      this.fill(
        2,
        ((i * 0.7548776662466927 + 0.5) % 1) - 0.5,
        ((i * 0.5698402909980532 + 0.5) % 1) - 0.5,
      );
    }
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (last === samples) this.show();
  }

  /** Puts up the finished picture once more. */
  private show() {
    const { gl, develop } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(develop.p);
    gl.uniform1i(develop.u("uRaw"), 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Waits until the picture is really there, and looks whether it is. */
  finish() {
    const { gl } = this;
    const dot = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    // The corner is never quite clear. A card that has let go of the canvas reads nothing, long before the browser says so.
    if (!dot[3]) this.empty = true;
    const error = gl.getError();
    if (error && error !== gl.CONTEXT_LOST_WEBGL && !this.lost)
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
}
