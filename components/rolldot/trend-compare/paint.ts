import { clamp, type Point, smooth, walk } from "./curve";
import {
  type Bent,
  blow,
  blur,
  bow,
  fire,
  type Glass,
  letter,
  sheet,
  trace,
} from "./glass";
import {
  buttonOf,
  capOf,
  chalk,
  footOf,
  housing,
  metal,
  sand,
  wireOf,
} from "./parts";
import { camera, light, type Plan } from "./plan";
import {
  type Color,
  type Glow,
  glowsOf,
  lights,
  Net,
  Spread,
  type Stone,
  shineOn,
  skin,
} from "./wall";

/** Everything in front of the wall moves a little faster than the wall, like in a lens. */
const DEPTH = 0.035;
const PARTS = 40;
const WHITE: Color = [226, 231, 238];

/** Any CSS color as numbers. A gradient counts with the mean of its colors. */
export function toRgb(value: string, fallback: Color): Color {
  const pen = sheet(1, 1, true);
  const read = (color: string): Color | null => {
    if (!CSS.supports("color", color)) return null;
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = color;
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return a ? [r, g, b] : null;
  };
  const whole = read(value);
  if (whole) return whole;
  const all = (
    value.match(
      /#[\da-f]{3,8}\b|\b(?:rgb|hsl|hwb|ok\w+|lab|lch)a?\([^)]*\)|\b[a-z]+\b/gi,
    ) ?? []
  ).flatMap((c) => read(c) ?? []);
  if (!all.length) return fallback;
  return [0, 1, 2].map((i) => {
    const own = all.filter((_, k) => k % 3 === i);
    return own.reduce((a, b) => a + b, 0) / own.length;
  }) as Color;
}

/** Light has no dark colors: the accent keeps its hue and burns at full strength. */
const burning = (c: Color): Color => {
  const most = Math.max(...c);
  if (most < 20) return [236, 240, 246];
  return c.map((v) => Math.min(255, (v * Math.max(most, 242)) / most)) as Color;
};
/** 1 for white light, which has no color to tell the glass from its glow, 0 for a full color. */
const paleness = (c: Color) => (Math.min(...c) / Math.max(...c)) ** 2;
/** How far the older line steps back, so that a white line beside it stays apart from it. */
export const stepBack = (accent: Color) =>
  Math.round(10 * smooth(0.55, 0.8, paleness(burning(accent)))) / 10;
const between = (a: Color, b: Color, t: number) =>
  a.map((v, i) => v + (b[i] - v) * t) as Color;
const css = (c: readonly number[], a = 1) =>
  `rgba(${c.map((v) => Math.round(v)).join(",")},${a})`;

type Rect = { x: number; y: number; w: number; h: number };
type Picture = Rect & { canvas: HTMLCanvasElement };

/** Everything that does not depend on the color of the light. */
export interface Stage {
  plan: Plan;
  dark: boolean;
  px: number;
  space: Rect;
  density: number;
  cold: Picture;
  words: ReturnType<typeof letter>;
  signBox: Rect;
  box: Picture;
  tube: Spread;
  sign: Spread;
  steps: ReturnType<typeof walk>;
  tubing: Bent;
  /** The light of the older line and its lamp. */
  past: { net: Net; color: Color; lamp: Color; glow: number };
  skin: HTMLCanvasElement;
  veil: HTMLCanvasElement;
  text: HTMLCanvasElement;
  wallDensity: number;
  grain: CanvasPattern | null;
  buffer: CanvasRenderingContext2D;
}

export interface Art extends Stage {
  walls: Picture[];
  hot: Picture;
  signHot: HTMLCanvasElement;
  color: Color;
  spark: HTMLCanvasElement;
}

const room = (r: Rect, want: number, most: number) =>
  Math.min(want, Math.sqrt(most / (r.w * r.h)));

/** The wall behind a frame. It knows nothing of the chart, so it can be painted before it. */
export function ground(
  { vw, vh, tall }: Pick<Plan, "vw" | "vh" | "tall">,
  dark: boolean,
  px: number,
  sharp: number,
  zoomOut: number,
): Stone {
  const [w, h] = [(vw / zoomOut) * 1.13, (vh / zoomOut) * 1.13];
  const box: Rect = { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
  // The joints stay where they are, whatever the chart shows. Seven dates stand clear of them.
  const roomy = smooth(1080, 1700, vh);
  const seams = tall
    ? {
        x: [vw * 0.482],
        y: [263 + 198 * roomy, ...(roomy > 0.3 ? [vh - 22 - 178 * roomy] : [])],
      }
    : { x: [vw * 0.43], y: [vh * 0.452] };
  const rods = [-96, 96].map(
    (x) => [seams.x[0] + x, seams.y[0] + (tall ? 96 : -96)] as const,
  );
  const density = room(box, (sharp > 1.5 ? 1.35 : 1.05) * px, 7e6);
  return { box, density, dark, seams, rods };
}

/** Everything that stays the same from frame to frame is painted once. */
export function build(
  plan: Plan,
  look: { dark: boolean; ink: string; font: string; back: number },
  px: number,
  sharp: number,
  zoomOut: number,
): Stage {
  const { dark, font, back } = look;
  const { vw, now, then, thick, sign, joint, caps, holders, cables, box } =
    plan;
  const old = dark
    ? between([168, 175, 186], [100, 126, 166], back)
    : between([222, 227, 234], [134, 158, 192], back);
  const steps = walk(now, 1);
  const past = walk(then, 1);
  const stone = ground(plan, dark, px, sharp, zoomOut);
  const { box: space, density: wallDensity } = stone;
  const signDensity = Math.min(1.5 * px, 2600 / (sign.width + 60));
  const words = letter(sign.text, font, sign.size, signDensity);
  const clear: Glass = { dark, color: WHITE, heat: 0, rim: 0 };
  const letters = fire(words, clear, false);
  const signBox: Rect = {
    ...words.box,
    x: words.box.x + sign.x,
    y: words.box.y + sign.y,
  };
  const rails = [0.27, 0.73].map((t) => sign.y - sign.cap * t);

  const shadowDensity = 0.5 * px;
  const veil = sheet(space.w * shadowDensity, space.h * shadowDensity);
  veil.scale(shadowDensity, shadowDensity);
  veil.translate(-space.x, -space.y);
  veil.lineCap = veil.lineJoin = "round";
  const cast = (shift: Point, soft: number, alpha: number, draw: () => void) =>
    blur(veil, "#000", soft, shift, alpha, draw);
  cast([19, 27], 7, 0.62, () => {
    for (const [line, r] of [
      [now, thick[0]],
      [then, thick[1]],
    ] as const) {
      veil.lineWidth = r * 1.7;
      trace(veil, line);
      veil.stroke();
    }
  });
  cast([7, 9], 3.5, 0.8, () => {
    veil.lineWidth = 9;
    for (const c of cables) {
      trace(veil, c);
      veil.stroke();
    }
    for (const h of holders) {
      veil.beginPath();
      veil.arc(...h.at, h.r * 1.35, 0, 7);
      veil.fill();
    }
    for (const y of rails)
      veil.fillRect(sign.x - 18, y - 4, sign.width + 46, 8);
    veil.fillRect(joint.x, joint.y, joint.w, joint.h);
  });
  cast([15, 21], 7, 0.75, () => {
    veil.lineCap = "butt";
    for (const c of caps) {
      veil.lineWidth = c.r * 2;
      trace(veil, [
        c.at,
        [c.at[0] + Math.cos(c.angle) * 60, c.at[1] + Math.sin(c.angle) * 60],
      ]);
      veil.stroke();
    }
  });
  cast([24, 34], 20, 0.85, () => veil.fillRect(box.x, box.y, box.w, box.h));
  cast([5, 7], 3.5, 0.9, () => veil.fillRect(box.x, box.y, box.w, box.h));
  cast([19, 27], 7, 0.5, () =>
    veil.drawImage(letters, signBox.x, signBox.y, signBox.w, signBox.h),
  );

  // Every source of light, in parts that go on one after the other.
  const arc = glowsOf(steps, 9, 1);
  const long = steps.length;
  const parts = Array.from({ length: PARTS }, (_, i) =>
    arc.filter((_, k) => Math.floor((k * 9 * PARTS) / long) === i),
  );
  const signParts = words.parts.map(({ points }): Glow[] => {
    const every = Math.max(1, Math.ceil(points.length / 46));
    return points.flatMap(([x, y], i) =>
      i % every
        ? []
        : [
            {
              x: sign.x + x,
              y: sign.y + y,
              power: 0.62 * every * (5 / signDensity),
            },
          ],
    );
  });
  const row = plan.tickSize;
  const quiet = [
    ...plan.ticks.map(({ y }) => ({
      x: plan.tickX - 14,
      y: y - row * 0.7,
      w: vw - plan.tickX,
      h: row * 1.4,
    })),
    {
      x: plan.x0 - 60,
      y: plan.labelY - row * 0.8,
      w: plan.x1 - plan.x0 + 120,
      h: row * 1.6,
    },
  ];
  const wall = skin(stone, quiet);
  const net = new Net(space.x, space.y, space.w, space.h);
  net.add(glowsOf(past, 10, (dark ? 0.26 : 0.34) * (1 - 0.5 * back)));
  const text = sheet(wall.width, wall.height);
  text.scale(wallDensity, wallDensity);
  text.translate(-space.x, -space.y);
  chalk(plan, text, font, dark ? "#eceded" : "#262524");

  // In front of the wall.
  const all: Point[] = [
    ...now,
    ...then,
    ...cables.flat(),
    ...caps.map(
      ({ at, angle }): Point => [
        at[0] + Math.cos(angle) * 74,
        at[1] + Math.sin(angle) * 74,
      ],
    ),
    [signBox.x, signBox.y],
    [joint.x + joint.w, Math.max(joint.y + joint.h, signBox.y + signBox.h)],
    [sign.x - 20, rails[0]],
  ];
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
  const span = (list: number[], pad: number): [number, number] => [
    Math.min(...list) - pad,
    Math.max(...list) + pad,
  ];
  const [l, r] = span(xs, 30);
  const [t, b] = span(ys, 30);
  const front: Rect = { x: l, y: t, w: r - l, h: b - t };
  const density = room(front, sharp * px, 9e6);
  const cold = sheet(front.w * density, front.h * density);
  const units = () =>
    cold.setTransform(
      density,
      0,
      0,
      density,
      -front.x * density,
      -front.y * density,
    );
  const plain = () => cold.setTransform(1, 0, 0, 1, 0, 0);
  units();
  cold.lineCap = cold.lineJoin = "round";
  const [light, mid, deep] = metal(dark);
  for (const y of rails) {
    const g = cold.createLinearGradient(0, y - 4.5, 0, y + 4.5);
    g.addColorStop(0, light);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, deep);
    cold.fillStyle = g;
    cold.fillRect(sign.x - 18, y - 4.5, sign.width + 46, 9);
  }
  for (const c of cables)
    for (const [width, tone, dy] of dark
      ? ([
          [10.5, "#060607", 0],
          [7, "#1f2023", -0.9],
          [1.9, "#84878d", -2.6],
        ] as const)
      : ([
          [10.5, "#161617", 0],
          [7, "#3a3b3e", -0.9],
          [1.9, "#a6a8ad", -2.6],
        ] as const)) {
      cold.save();
      cold.translate(0, dy);
      cold.lineWidth = width;
      cold.strokeStyle = tone;
      trace(cold, c);
      cold.stroke();
      cold.restore();
    }
  for (const h of holders) footOf(cold, h.at, h.r * 1.28, dark);
  plain();
  const older = { dark, color: old, rim: 0.26 };
  const heat = (dark ? 0.74 : 1) * (1 - 0.4 * back);
  blow(
    bow(past, thick[1], density, front.x, front.y),
    { ...older, heat },
    true,
    cold,
  );
  units();
  // The electrode can be seen through the cold glass.
  for (const c of caps.filter((c) => c.now)) {
    cold.save();
    cold.translate(...c.at);
    cold.rotate(c.angle);
    const q = thick[0] * 0.56;
    const g = cold.createLinearGradient(0, -q, 0, q);
    g.addColorStop(0, mid);
    g.addColorStop(0.25, light);
    g.addColorStop(1, deep);
    cold.fillStyle = g;
    cold.beginPath();
    cold.roundRect(-30, -q, 40, q * 2, [q * 0.8, 0, 0, q * 0.8]);
    cold.fill();
    cold.restore();
  }
  plain();
  const tubing = bow(steps, thick[0], density, front.x, front.y);
  blow(tubing, clear, false, cold);
  units();
  for (const h of holders) wireOf(cold, h, dark);
  for (const c of [...caps.slice(2), ...caps.slice(0, 2)]) capOf(cold, c, dark);
  const shell = cold.createLinearGradient(joint.x, 0, joint.x + joint.w, 0);
  for (const [at, tone] of dark
    ? ([
        [0, "#3b3d41"],
        [0.22, "#5b5d62"],
        [0.5, "#26272a"],
        [1, "#0a0a0b"],
      ] as const)
    : ([
        [0, "#6c6e72"],
        [0.22, "#95979c"],
        [0.5, "#494b4f"],
        [1, "#232426"],
      ] as const))
    shell.addColorStop(at, tone);
  cold.fillStyle = shell;
  cold.beginPath();
  cold.roundRect(joint.x, joint.y, joint.w, joint.h, 7);
  cold.fill();
  for (const y of [joint.y + 14, joint.y + joint.h - 14])
    buttonOf(cold, [joint.x + joint.w / 2, y], 4.6, dark);
  cold.drawImage(letters, signBox.x, signBox.y, signBox.w, signBox.h);

  return {
    ...{ plan, dark, px, space, density, words, signBox, steps, tubing },
    cold: { canvas: cold.canvas, ...front },
    box: housing(plan, Math.min(2.7 * px, 2600 / box.w), font, look.ink, dark),
    tube: new Spread(space, parts),
    sign: new Spread(space, signParts),
    past: {
      net,
      color: between(WHITE, [150, 186, 238], back),
      lamp: between(WHITE, dark ? [104, 132, 176] : [122, 148, 186], back),
      glow: 1 - 0.6 * back,
    },
    ...{ skin: wall, veil: veil.canvas, text: text.canvas, wallDensity },
    grain: sand(cold),
    buffer: sheet(1, 1),
  };
}

/** Puts light of one color on the stage. */
export function ignite(stage: Stage, accent: Color, stone: Color): Art {
  const { plan, dark, px, space, density, words, signBox, past } = stage;
  const { now, then, thick, holders, caps } = plan;
  const color = burning(accent);
  const pale = paleness(color);
  const neon: Glass = {
    dark,
    color,
    heat: dark ? 0.97 : 0.84,
    rim: 0.26 + (dark ? 0.22 : 0.5) * pale,
  };
  const signHot = fire(words, { ...neon, heat: dark ? 0.96 : 0.8 }, true);
  const front = stage.cold;
  const hot = sheet(front.canvas.width, front.canvas.height);
  hot.lineCap = hot.lineJoin = "round";
  blow(stage.tubing, neon, true, hot);
  hot.setTransform(
    density,
    0,
    0,
    density,
    -front.x * density,
    -front.y * density,
  );
  for (const h of holders) if (h.now) wireOf(hot, h, dark);
  for (const c of caps) if (c.now) capOf(hot, c, dark);

  // The air close to the glass glows, too. That is soft, so small pictures of it are enough.
  const air = (
    tint: Color,
    near: number,
    wide: number,
    draw: (pen: CanvasRenderingContext2D) => void,
  ) => {
    const pen = sheet(space.w * 0.4 * px, space.h * 0.4 * px);
    pen.scale(0.4 * px, 0.4 * px);
    pen.translate(-space.x, -space.y);
    pen.lineCap = pen.lineJoin = "round";
    blur(pen, css(tint), 8, [0, 0], near, () => draw(pen));
    blur(pen, css(tint), 26, [0, 0], wide, () => draw(pen));
    return pen.canvas;
  };
  const along =
    (line: readonly Point[], r: number) => (pen: CanvasRenderingContext2D) => {
      pen.lineWidth = r * 2.1;
      trace(pen, line);
      pen.stroke();
    };
  const thin = 1 - 0.55 * pale;
  const airs = [
    air(
      past.color,
      (dark ? 0.16 : 0.3) * past.glow,
      (dark ? 0.08 : 0.16) * past.glow,
      along(then, thick[1]),
    ),
    air(
      color,
      thin * (dark ? 0.72 : 0.62),
      thin * (dark ? 0.46 : 0.42),
      along(now, thick[0]),
    ),
    air(color, thin * (dark ? 0.72 : 0.6), thin * (dark ? 0.36 : 0.4), (pen) =>
      pen.drawImage(signHot, signBox.x, signBox.y, signBox.w, signBox.h),
    ),
  ];
  const shade = sheet(stage.veil.width, stage.veil.height);
  const walls = lights(space, dark, stone, [
    past,
    { net: stage.tube.net, color },
    { net: stage.sign.net, color },
  ]).map(({ light, sun, place }, i): Picture => {
    const pen = sheet(stage.skin.width, stage.skin.height);
    pen.scale(stage.wallDensity, stage.wallDensity);
    pen.translate(-space.x, -space.y);
    shineOn(pen, stage.skin, light, place);
    // What hangs in front of the wall keeps the lamp from it, but not the light of the tubes.
    shade.setTransform(1, 0, 0, 1, 0, 0);
    shade.globalCompositeOperation = "copy";
    shade.drawImage(stage.veil, 0, 0);
    shade.globalCompositeOperation = "destination-in";
    shade.scale(shade.canvas.width / space.w, shade.canvas.height / space.h);
    shade.translate(-space.x, -space.y);
    shade.drawImage(sun, ...place);
    for (const picture of [shade.canvas, stage.text, ...airs.slice(0, i + 1)])
      pen.drawImage(picture, space.x, space.y, space.w, space.h);
    return { canvas: pen.canvas, ...space };
  });

  const spark = sheet(256, 256);
  const g = spark.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, a] of [
    [0, 0.62],
    [0.08, 0.44],
    [0.2, 0.22],
    [0.42, 0.07],
    [0.7, 0.015],
    [1, 0],
  ] as const)
    g.addColorStop(at, css(color, a));
  spark.fillStyle = g;
  spark.fillRect(0, 0, 256, 256);
  return {
    ...stage,
    ...{ walls, color, signHot, spark: spark.canvas },
    hot: { ...front, canvas: hot.canvas },
  };
}

/** One frame. `k` counts to 105 while the line is drawn, `time` are the frames since its start. */
export function draw(
  pen: CanvasRenderingContext2D,
  art: Art,
  k: number,
  time: number,
  after: number,
  rest: number,
  scale: number,
  dark: boolean,
) {
  const { plan, steps, buffer, walls } = art;
  const { vw, vh, box } = plan;
  const { width: W, height: H } = pen.canvas;
  const long = steps.length - 1;
  const at = (s: number) => steps[Math.round(clamp(s, 0, long))];
  const stop = steps.findIndex(
    (p) => p.x >= plan.x0 + (plan.x1 - plan.x0) * plan.turn,
  );
  const count = art.words.parts.length;
  const now = light(k, long, stop, plan.turn, count);
  const view = camera(
    k,
    plan,
    (t) => {
      const p = at(light(t, long, stop, plan.turn, count).reach);
      return [p.x, p.y];
    },
    after,
  );
  const zoom =
    scale *
    (1 + (view.zoom - 1)) *
    (view.zoom > 1 && rest < 1
      ? 1 + (rest - 1) * clamp((2 - view.zoom) / 1)
      : rest);
  const angle = (view.roll * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // The picture never reaches past the end of the wall.
  const within = (v: number, from: number, size: number, half: number) =>
    half * 2 > size ? v : clamp(v, from + half, from + size - half);
  const lean = Math.abs(sin);
  view.x = within(
    view.x,
    walls[0].x,
    walls[0].w,
    (W * cos + H * lean) / 2 / zoom + 2,
  );
  view.y = within(
    view.y,
    walls[0].y,
    walls[0].h,
    (H * cos + W * lean) / 2 / zoom + 2,
  );
  const look = (
    target: CanvasRenderingContext2D,
    z: number,
    x: number,
    y: number,
  ) =>
    target.setTransform(
      z * cos,
      z * sin,
      -z * sin,
      z * cos,
      W / 2 - z * (cos * x - sin * y),
      H / 2 - z * (sin * x + cos * y),
    );
  const wall = (target: CanvasRenderingContext2D) =>
    look(target, zoom, view.x, view.y);
  // In the last framing both layers meet exactly, so every value stands at its line.
  const front = (target: CanvasRenderingContext2D) => {
    look(
      target,
      zoom,
      view.x + (view.x - vw / 2) * DEPTH,
      view.y + (view.y - vh / 2) * DEPTH,
    );
  };
  const plain = (target: CanvasRenderingContext2D) =>
    target.setTransform(1, 0, 0, 1, 0, 0);
  const put = (target: CanvasRenderingContext2D, p: Picture) =>
    target.drawImage(p.canvas, p.x, p.y, p.w, p.h);
  if (buffer.canvas.width !== W || buffer.canvas.height !== H)
    [buffer.canvas.width, buffer.canvas.height] = [W, H];
  const clear = () => {
    plain(buffer);
    buffer.globalCompositeOperation = "copy";
    buffer.fillStyle = "#0000";
    buffer.fillRect(0, 0, W, H);
    buffer.globalCompositeOperation = "source-over";
  };
  const through = (mask: Spread, p: Picture) => {
    wall(buffer);
    buffer.globalCompositeOperation = "copy";
    put(buffer, p);
    buffer.globalCompositeOperation = "destination-in";
    buffer.drawImage(mask.canvas, mask.x, mask.y, mask.width, mask.height);
    buffer.globalCompositeOperation = "source-over";
    plain(pen);
    pen.drawImage(buffer.canvas, 0, 0);
  };

  pen.globalAlpha = 1;
  pen.globalCompositeOperation = "source-over";
  const whole = now.reach >= long && now.gain >= 1;
  const signed = now.sign.every((v) => v >= 1);
  wall(pen);
  put(pen, signed ? walls[2] : whole ? walls[1] : walls[0]);
  if (!whole && now.gain > 0.003) {
    art.tube.upTo((now.reach / long) * PARTS, now.gain);
    through(art.tube, walls[1]);
  }
  if (!signed && now.sign.some((v) => v > 0.003)) {
    art.sign.each(now.sign);
    through(art.sign, walls[2]);
  }
  // The hum of the mains, barely there.
  const hum = whole
    ? 0.012 *
      (1 + 0.6 * Math.sin(time * 1.31) + 0.4 * Math.sin(time * 2.17 + 1))
    : 0;
  if (hum > 0) {
    wall(pen);
    pen.globalAlpha = hum;
    put(pen, walls[0]);
    pen.globalAlpha = 1;
  }

  const close = 0.2 * smooth(1.25, 2.4, view.zoom);
  if (art.grain && close > 0.01) {
    look(pen, zoom / 2.6, view.x * 2.6, view.y * 2.6);
    pen.globalAlpha = close;
    pen.fillStyle = art.grain;
    const w = walls[0];
    pen.fillRect(w.x * 2.6, w.y * 2.6, w.w * 2.6, w.h * 2.6);
    pen.globalAlpha = 1;
  }

  front(pen);
  put(pen, art.cold);
  if (whole) {
    pen.globalAlpha = 1 - hum;
    put(pen, art.hot);
    pen.globalAlpha = 1;
  } else if (now.gain > 0.003 && now.reach > 1) {
    clear();
    front(buffer);
    buffer.lineWidth = plan.thick[0] * 2 + 9;
    buffer.lineJoin = "round";
    buffer.lineCap = "butt";
    const stretch = (from: number, to: number) => {
      const [a, b] = [at(from), at(to)];
      buffer.beginPath();
      buffer.moveTo(a.x, a.y);
      for (let s = Math.ceil(from) + 3; s < to; s += 3)
        buffer.lineTo(at(s).x, at(s).y);
      buffer.lineTo(b.x, b.y);
      buffer.stroke();
    };
    // The gas does not end at an edge: the light thins out over the last piece.
    const soft =
      Math.min(46, now.reach * 0.6) * smooth(long, long - 90, now.reach);
    const [tail, tip] = [at(now.reach - soft), at(now.reach)];
    buffer.strokeStyle = "#000";
    stretch(0, now.reach - soft + 2);
    if (soft > 1) {
      const fade = buffer.createLinearGradient(tail.x, tail.y, tip.x, tip.y);
      for (const [q, a] of [
        [0, 1],
        [0.3, 0.86],
        [0.6, 0.45],
        [0.85, 0.12],
        [1, 0],
      ] as const)
        fade.addColorStop(q, `rgba(0,0,0,${a})`);
      buffer.strokeStyle = fade;
      stretch(now.reach - soft, now.reach);
    }
    buffer.globalCompositeOperation = "source-in";
    put(buffer, art.hot);
    if (now.gain < 1) {
      // Starved of current the gas turns dark before it goes out.
      plain(buffer);
      buffer.globalCompositeOperation = "source-atop";
      buffer.fillStyle = css(
        art.color.map((v) => v * 0.42),
        0.8 * (1 - now.gain),
      );
      buffer.fillRect(0, 0, W, H);
    }
    buffer.globalCompositeOperation = "source-over";
    plain(pen);
    pen.globalAlpha = smooth(0, 0.36, now.gain);
    pen.drawImage(buffer.canvas, 0, 0);
    pen.globalAlpha = 1;
    front(pen);
    for (const c of plan.caps.slice(0, 2)) capOf(pen, c, dark);
  }
  if (now.gain > 0.003 && now.reach < long) {
    // The tip, where the gas catches.
    front(pen);
    const tip = at(now.reach);
    pen.globalCompositeOperation = dark ? "lighter" : "source-over";
    for (const [r, a] of [
      [130, 0.55],
      [44, 0.6],
    ] as const) {
      pen.globalAlpha =
        a * clamp(now.gain) * smooth(long, long - 60, now.reach);
      pen.drawImage(art.spark, tip.x - r, tip.y - r, r * 2, r * 2);
    }
    pen.globalAlpha = 1;
    pen.globalCompositeOperation = "source-over";
  }

  // The sign, character by character.
  front(pen);
  const { signBox, words } = art;
  words.parts.forEach((part, i) => {
    const v = now.sign[i];
    if (v <= 0.003 || part.to <= part.from) return;
    pen.globalAlpha = clamp(v) * (1 - hum);
    const w = part.to - part.from;
    pen.drawImage(
      art.signHot,
      ...[part.from * words.density, 0, w * words.density, art.signHot.height],
      ...([signBox.x + part.from, signBox.y, w, signBox.h] as const),
    );
  });
  pen.globalAlpha = 1;

  // The transformer, with its lamps and the light of the tube on its paint.
  pen.translate(0, now.jolt * 1.6);
  put(pen, art.box);
  const shine = smooth(0.12, 0.85, now.reach / long) * now.gain;
  if (shine > 0.01) {
    const g = pen.createRadialGradient(
      box.x + box.w * 1.04,
      box.y + box.h * 1.6,
      0,
      box.x + box.w * 1.04,
      box.y + box.h * 1.6,
      box.w * 0.7,
    );
    g.addColorStop(0, css(art.color, (dark ? 0.34 : 0.26) * shine));
    g.addColorStop(1, css(art.color, 0));
    pen.globalCompositeOperation = dark ? "lighter" : "multiply";
    if (!dark) pen.globalCompositeOperation = "source-over";
    pen.fillStyle = g;
    pen.beginPath();
    pen.roundRect(box.x, box.y, box.w, box.h, 15);
    pen.fill();
    pen.globalCompositeOperation = "source-over";
  }
  const lampY = box.nameY - box.nameSize * 0.35;
  for (const [x, on, c] of [
    [box.lamps[0], now.lamp ? 1 : 0, art.color],
    [box.lamps[1], art.past.glow, art.past.lamp],
  ] as const) {
    if (!on) continue;
    const lens = pen.createRadialGradient(x - 2, lampY - 3, 0, x, lampY, 14);
    lens.addColorStop(0, css(c.map((v) => v + (255 - v) * 0.86 * on)));
    lens.addColorStop(0.42, css(c.map((v) => v + (255 - v) * 0.3 * on)));
    lens.addColorStop(1, css(c.map((v) => v * 0.72)));
    pen.fillStyle = lens;
    pen.beginPath();
    pen.arc(x, lampY, 13.8, 0, 7);
    pen.fill();
    const glow = pen.createRadialGradient(x, lampY, 12, x, lampY, 62);
    for (const [q, a] of [
      [0, 0.44],
      [0.12, 0.27],
      [0.28, 0.13],
      [0.5, 0.045],
      [0.75, 0.01],
      [1, 0],
    ] as const)
      glow.addColorStop(q, css(c, a * on * (dark ? 1 : 0.8)));
    pen.globalCompositeOperation = dark ? "lighter" : "source-over";
    pen.fillStyle = glow;
    pen.fillRect(x - 62, lampY - 62, 124, 124);
    pen.globalCompositeOperation = "source-over";
  }
  return view;
}
