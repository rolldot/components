import {
  add,
  basis,
  frustum,
  linear,
  mul,
  spread,
  times,
  type V3,
  viewOf,
} from "./math";
import { claw, type Mesh, net, rim } from "./mesh";
import { type Look, paintFrame, WAITING } from "./paint";
import {
  ACROSS,
  type Body,
  GATE,
  LEAD,
  PITCH,
  type Plan,
  type Pose,
  TABLE,
} from "./plan";
import {
  BODY_FRAG,
  BODY_VERT,
  COPY_FRAG,
  FILM_FRAG,
  FILM_VERT,
  FLAT_FRAG,
  FLAT_VERT,
  FULL_VERT,
  PRINT_FRAG,
} from "./shaders";

/** What is on the table and how the room is lit. */
export type Stage = {
  plan: Plan;
  look: Look;
  light: boolean;
  /** The desk, in linear light. */
  ground: V3;
  upright: boolean;
  /** Half the depth of the glass. */
  half: number;
};

export type Renderer = {
  load: (stage: Stage) => void;
  /** Draws a moment. With `samples` it averages that many pictures, else it takes one quick pass. */
  draw: (poseAt: (within: number) => Pose, samples?: number) => void;
  dispose: () => void;
};

type Program = {
  on: () => void;
  at: (name: string) => WebGLUniformLocation | null;
};
type Thing = { vao: WebGLVertexArrayObject; count: number; free: () => void };
type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer };

const HELP =
  'Film Strip needs WebGL 2 and a graphics card. Render with --gl=angle (on Linux --gl=angle-egl), or put Config.setChromiumOpenGlRenderer("angle") in remotion.config.ts.';
/** A lost context draws nothing and says nothing: better no film than one with an empty picture. */
export const LOST = `Film Strip lost the graphics card while it was drawing, so this picture would be empty. Render again with a lower --concurrency. ${HELP}`;

/** Pixels to a centimeter of film: enough for the closest picture of a full HD film, less for the preview. */
const FINE = { full: 480, quick: 280 };

const ROOM = {
  dark: {
    lamp: 2.6,
    ambient: 0.02,
    metal: [0.15, 0.148, 0.144] as V3,
    feel: [0.4, 0.5, 0.022] as V3,
    exposure: 1,
    vignette: 0.26,
    power: 0.8,
  },
  light: {
    lamp: 2.4,
    ambient: 0.62,
    metal: [0.56, 0.555, 0.545] as V3,
    feel: [0.42, 0, 0.03] as V3,
    exposure: 0.98,
    vignette: 0.1,
    power: 0.86,
  },
};

export const createRenderer = (
  canvas: HTMLCanvasElement,
  full: boolean,
): Renderer => {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    depth: false,
    preserveDrawingBuffer: full,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error(HELP);
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error(HELP);
  const exact = full && gl.getExtension("EXT_float_blend") !== null;
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const [w, h] = [canvas.width, canvas.height];

  const program = (vert: string, frag: string): Program => {
    const p = gl.createProgram() as WebGLProgram;
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ] as const) {
      const s = gl.createShader(kind) as WebGLShader;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(
        `Film Strip could not build its shader. ${gl.getProgramInfoLog(p) ?? ""} ${(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)).join(" ")}`,
      );
    const seen = new Map<string, WebGLUniformLocation | null>();
    return {
      on: () => gl.useProgram(p),
      at: (name) => {
        if (!seen.has(name)) seen.set(name, gl.getUniformLocation(p, name));
        return seen.get(name) ?? null;
      },
    };
  };
  const film = program(FILM_VERT, FILM_FRAG);
  const flat = program(FLAT_VERT, FLAT_FRAG);
  const body = program(BODY_VERT, BODY_FRAG);
  const copy = program(FULL_VERT, COPY_FRAG);
  const print = program(FULL_VERT, PRINT_FRAG);

  const thing = (m: Mesh, sizes: readonly number[]): Thing => {
    const vao = gl.createVertexArray() as WebGLVertexArrayObject;
    const [points, order] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, points);
    gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
    const stride = sizes.reduce((a, b) => a + b, 0) * 4;
    let off = 0;
    sizes.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off);
      off += n * 4;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {
      vao,
      count: m.index.length,
      free: () => {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(points);
        gl.deleteBuffer(order);
      },
    };
  };
  const long = thing(net(260, 14), [2]);
  const small = thing(net(14, 44), [2]);
  const square = thing(net(1, 1), [2]);
  const fingers = thing(claw(), [3, 3]);
  let frame: Thing | null = null;

  const target = (format: number, levels = 1): Target => {
    const tex = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    const smooth = format === gl.RGBA16F;
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      levels > 1 ? gl.LINEAR_MIPMAP_NEAREST : smooth ? gl.LINEAR : gl.NEAREST,
    );
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MAG_FILTER,
      smooth ? gl.LINEAR : gl.NEAREST,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    return { tex, fbo };
  };
  const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
  // One picture: drawn with smoothed edges, then handed over to a texture.
  const many = full
    ? 1
    : Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
  const pass = gl.createFramebuffer() as WebGLFramebuffer;
  gl.bindFramebuffer(gl.FRAMEBUFFER, pass);
  for (const [format, place] of [
    [gl.RGBA16F, gl.COLOR_ATTACHMENT0],
    [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
  ] as const) {
    const store = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    if (many > 1)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, many, format, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, store);
  }
  const glow = target(gl.RGBA16F, levels);
  const one = full ? target(gl.RGBA16F) : null;
  const sum = full ? target(exact ? gl.RGBA32F : gl.RGBA16F) : null;

  let stage: Stage | null = null;
  let prints: WebGLTexture | null = null;

  const load = (next: Stage) => {
    stage = next;
    const { plan, look } = next;
    const px = full ? FINE.full : FINE.quick;
    const [pw, ph] = [Math.round(PITCH * px), Math.round(ACROSS * px)];
    if (prints) gl.deleteTexture(prints);
    prints = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, prints);
    gl.texStorage3D(
      gl.TEXTURE_2D_ARRAY,
      Math.floor(Math.log2(Math.max(pw, ph))) + 1,
      gl.SRGB8_ALPHA8,
      pw,
      ph,
      plan.frames.length,
    );
    const sheet = document.createElement("canvas");
    plan.frames.forEach((f, k) => {
      paintFrame(sheet, f, look, px);
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        0,
        0,
        k,
        pw,
        ph,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        sheet,
      );
    });
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(
      gl.TEXTURE_2D_ARRAY,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso)
      gl.texParameterf(
        gl.TEXTURE_2D_ARRAY,
        aniso.TEXTURE_MAX_ANISOTROPY_EXT,
        full ? 16 : 8,
      );
    frame?.free();
    const [left, right] = edges(plan);
    frame = thing(rim(left, right, next.half, TABLE.rim), [3, 3]);
  };

  /** From the left to the right end of the glass. */
  const edges = (plan: Plan) =>
    [
      (-plan.past + 0.5 - LEAD) * PITCH - TABLE.past,
      (plan.count - plan.past + 0.5 + LEAD) * PITCH + TABLE.past,
    ] as const;

  const paint = (
    s: Stage,
    pose: Pose,
    see: Float32Array,
    eye: V3,
    blur: V3,
  ) => {
    const room = s.light ? ROOM.light : ROOM.dark;
    const [left, right] = edges(s.plan);
    // The lamp hangs to the upper left behind the table, whichever way the strip runs.
    const seat = (v: V3): V3 => (s.upright ? [v[2], v[1], -v[0]] : v);
    const mid = (left + right) / 2;
    const [lamp, lx, ly] = [
      seat([-5.5, 10, -11]),
      seat([3.4, 0, -0.6]),
      seat([0.1, 1, 0.9]),
    ];
    const shared = (p: Program) => {
      p.on();
      gl.uniformMatrix4fv(p.at("uSee"), false, see);
      gl.uniform3fv(p.at("uEye"), eye as unknown as number[]);
      gl.uniform3f(p.at("uLampAt"), lamp[0] + mid * 0.5, lamp[1], lamp[2]);
      gl.uniform3f(p.at("uLampX"), ...lx);
      gl.uniform3f(p.at("uLampY"), ...ly);
      gl.uniform3f(
        p.at("uTubeAt"),
        ...add(seat([0, 9, -5.3]), [mid * 0.5, 0, 0]),
      );
      gl.uniform3f(p.at("uTubeX"), ...seat([7, 0, 0]));
      gl.uniform3f(p.at("uTubeY"), ...seat([0, 0, 0.42]));
      gl.uniform3f(
        p.at("uLampColor"),
        room.lamp,
        room.lamp * 0.985,
        room.lamp * 0.96,
      );
      gl.uniform4f(p.at("uTable"), left, right, s.half, 0.2);
      gl.uniform2f(p.at("uGate"), GATE[0], GATE[1]);
      gl.uniform1f(p.at("uPower"), pose.power * room.power);
      gl.uniform1f(p.at("uFlash"), pose.flash * 4.2);
      gl.uniform1f(p.at("uAmbient"), room.ambient);
      gl.uniform3fv(p.at("uBlur"), blur as unknown as number[]);
    };
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clearColor(s.ground[0], s.ground[1], s.ground[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    shared(body);
    gl.bindVertexArray(frame?.vao ?? null);
    gl.uniform3f(body.at("uMove"), 0, 0, 0);
    gl.uniform3f(body.at("uColor"), ...room.metal);
    gl.uniform3f(body.at("uFeel"), ...room.feel);
    gl.drawElements(gl.TRIANGLES, frame?.count ?? 0, gl.UNSIGNED_INT, 0);
    if (pose.claw[1] > -0.29) {
      gl.bindVertexArray(fingers.vao);
      gl.uniform3f(body.at("uMove"), pose.claw[0], pose.claw[1], 0);
      gl.uniform3f(body.at("uColor"), 0.62, 0.61, 0.6);
      gl.uniform3f(body.at("uFeel"), 0.28, 0.35, 0);
      gl.drawElements(gl.TRIANGLES, fingers.count, gl.UNSIGNED_INT, 0);
    }

    shared(flat);
    gl.bindVertexArray(square.vao);
    const over = new Float32Array(20);
    const beside = new Float32Array(10);
    [...pose.films].slice(0, 5).forEach((f, i) => {
      over.set(
        [
          f.at,
          f.at + f.length,
          Math.max(0.03, f.lift + f.fold * 0.35 + 0.03),
          1 / (1 + f.lift * 0.5),
        ],
        i * 4,
      );
      beside[i * 2] = f.aside;
    });
    gl.uniform4fv(flat.at("uOver"), over);
    gl.uniform2fv(flat.at("uOverAt"), beside);
    gl.uniform3f(flat.at("uGround"), ...s.ground);
    gl.uniform1f(flat.at("uDesk"), 0);
    gl.uniform1f(flat.at("uLevel"), 0);
    gl.uniform4f(
      flat.at("uArea"),
      left - 0.1,
      right + 0.1,
      -s.half - 0.1,
      s.half + 0.1,
    );
    gl.drawElements(gl.TRIANGLES, square.count, gl.UNSIGNED_INT, 0);
    gl.uniform1f(flat.at("uDesk"), 1);
    gl.uniform1f(flat.at("uLevel"), -1.2);
    gl.uniform4f(flat.at("uArea"), -70, 70, -70, 70);
    gl.drawElements(gl.TRIANGLES, square.count, gl.UNSIGNED_INT, 0);

    // Film takes away light and adds its sheen: first the one, then the other.
    shared(film);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, prints);
    gl.uniform1i(film.at("uFilm"), 0);
    const dark = new Float32Array(32).fill(1);
    dark.set(pose.dark.subarray(0, 32));
    gl.uniform1fv(film.at("uDark"), dark);
    gl.uniform3f(
      film.at("uWaiting"),
      ...linear(
        [1, 3, 5].map((i) => Number.parseInt(WAITING.slice(i, i + 2), 16)),
      ),
    );
    const [t1, t2] = [pose.tapes[0], pose.tapes[1]];
    const down = (t: Body | undefined) =>
      [
        t ? t.at + t.length / 2 : 99,
        t ? (t.lift > 0.02 ? -1 : t.pressed) : -1,
      ] as const;
    gl.uniform4f(film.at("uPress"), ...down(t1), ...down(t2));
    for (const f of [...pose.films, ...pose.tapes]) {
      const tape = f.first < 0;
      const m = tape ? small : long;
      gl.bindVertexArray(m.vao);
      gl.uniform4f(film.at("uBody"), f.at, f.length, 0.12, f.aside);
      gl.uniform4f(film.at("uLift"), f.lift, f.cup, f.left, f.right);
      gl.uniform4f(
        film.at("uBend"),
        f.fold,
        f.hang,
        Math.cos(f.turn),
        Math.sin(f.turn),
      );
      gl.uniform3f(film.at("uBow"), -2.5, f.first === 0 ? pose.bow : 0, 0.95);
      gl.uniform1f(film.at("uFirst"), Math.max(0, f.first));
      gl.uniform1f(film.at("uTape"), tape ? Math.max(0, f.pressed) : -1);
      gl.uniform1f(film.at("uAdd"), 0);
      gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      gl.uniform1f(film.at("uAdd"), 1);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  };

  const cover = (p: Program, tex: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.at("uTex"), 0);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const draw: Renderer["draw"] = (poseAt, samples) => {
    if (!stage) return;
    const s = stage;
    const n = full ? Math.max(1, samples ?? 1) : 1;
    gl.viewport(0, 0, w, h);
    if (sum) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    let flash = 0;
    for (let i = 0; i < n; i++) {
      const [jx, jy] = n > 1 ? spread(i, 1) : [0.5, 0.5];
      const [oa, ob] = n > 1 ? spread((i * 29) % n, 3) : [0, 0];
      const pose = poseAt(n > 1 ? (((i * 37) % n) + 0.5) / n - 0.5 : 0);
      flash += pose.flash / n;
      const { lens } = pose;
      const cam = basis(lens.eye, lens.to, lens.up, lens.roll);
      const tan = Math.tan((lens.angle * Math.PI) / 360);
      const r = Math.sqrt(oa) * lens.open;
      const [ox, oy] = [
        r * Math.cos(ob * Math.PI * 2),
        r * Math.sin(ob * Math.PI * 2),
      ];
      const eye = add(lens.eye, add(mul(cam.right, ox), mul(cam.up, oy)));
      const near = 0.4;
      const [hh, ww] = [tan * near, (tan * near * w) / h];
      const dx = (ww * (jx - 0.5) * 2) / w - (ox * near) / lens.focus;
      const dy = (hh * (jy - 0.5) * 2) / h - (oy * near) / lens.focus;
      const see = times(
        frustum(-ww + dx, ww + dx, -hh + dy, hh + dy, near, 160),
        viewOf(eye, cam),
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, pass);
      paint(s, pose, see, eye, [
        n > 1 ? 0 : lens.open * 0.8,
        lens.focus,
        ((2 * tan) / h) * (n > 1 ? 0.6 : 1),
      ]);
      const to = one ?? glow;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, pass);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fbo);
      gl.blitFramebuffer(
        0,
        0,
        w,
        h,
        0,
        0,
        w,
        h,
        gl.COLOR_BUFFER_BIT,
        gl.NEAREST,
      );
      if (sum) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fbo);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        copy.on();
        gl.uniform1f(copy.at("uGain"), 1 / n);
        cover(copy, to.tex);
        gl.disable(gl.BLEND);
        // Not the whole frame at once: a slow card would be taken for one that hangs.
        if (i % 16 === 15) gl.finish();
      }
    }
    gl.disable(gl.DEPTH_TEST);
    if (sum) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, glow.fbo);
      copy.on();
      gl.uniform1f(copy.at("uGain"), 1);
      cover(copy, sum.tex);
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glow.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    const room = s.light ? ROOM.light : ROOM.dark;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    print.on();
    gl.uniform1i(print.at("uGlow"), 1);
    gl.uniform4f(
      print.at("uForm"),
      room.exposure,
      0.065 + 0.12 * flash,
      room.vignette,
      full ? 0.006 : 0.004,
    );
    gl.uniform2f(print.at("uSize"), w, h);
    cover(print, sum ? sum.tex : glow.tex);
    if (full) {
      // Reading a point back makes sure the picture is there before Remotion takes it. It has no transparent
      // pixel: one that reads as empty was never drawn, and the browser only says so after this frame.
      const pixel = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      if (gl.isContextLost() || pixel[3] === 0) throw new Error(LOST);
      const problem = gl.getError();
      if (problem)
        throw new Error(
          `Film Strip could not draw its picture (WebGL ${problem}).`,
        );
    }
  };

  return {
    load,
    draw,
    dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
};
