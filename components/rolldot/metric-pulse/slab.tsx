import {
  type CSSProperties,
  type ReactNode,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { useRemotionEnvironment } from "remotion";
import {
  motionClamp,
  motionEase,
  ProductStage,
  type useProductMotion,
} from "@/lib/rolldot/product-motion";
import type { ResolvedElement } from "@/lib/rolldot/timeline";
import {
  breakRock,
  type Color,
  drawRock,
  edgeAt,
  noise,
  stoneTile,
} from "./rock";

/** Dark and light: the slab, unless `background` brings another one. */
export const STONE = ["#2b2a2a", "#dcdad7"];

type Point = [x: number, y: number];
const path = (points: Point[]) =>
  points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");

/** Any CSS color as numbers. */
function toRgb(color: string): Color {
  const pen = document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  });
  if (!pen) return [255, 88, 52];
  pen.canvas.width = pen.canvas.height = 1;
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

/** The arrow as one outline, up to the right or down to the right. */
const arrow = (x: number, y: number, size: number, down: boolean) => {
  const w = 1.6;
  const k = w * Math.SQRT1_2;
  const points: Point[] = [
    [5, 3 - w],
    [15 + w, 3 - w],
    [15 + w, 13],
    [15 - w, 13],
    [15 - w, 3 + w + 2 * k],
    [3 + k, 15 + k],
    [3 - k, 15 - k],
    [15 - w - 2 * k, 3 + w],
    [5, 3 + w],
  ];
  return `M${path(points.map(([a, b]) => [x + a * size, y + (down ? 18 - b : b) * size]))}Z`;
};

/** The size of a text in units of its type size, close enough to fit it. */
const units = (text: string) => {
  let sum = 0;
  for (const c of text)
    sum += /[.,:;'!|ilIj ]/.test(c)
      ? 0.3
      : /[mwMW%@]/.test(c)
        ? 0.86
        : /[\u2e80-\uffef]|\p{Extended_Pictographic}/u.test(c)
          ? 1.05
          : 0.64;
  return sum;
};

export function Slab({
  scene,
  label,
  number,
  widest,
  percent,
  finalPercent,
  change,
  samples,
  previous,
  draw,
}: {
  scene: ReturnType<typeof useProductMotion>;
  label: string;
  number: string;
  /** The longest number the count can show. */
  widest: string;
  percent?: string;
  /** Where the percentage ends. It keeps this place, so the arrow stands still. */
  finalPercent?: string;
  /** How far the slab gives way: 0 stays shut, 1 opens all the way, below 0 the lower half falls. */
  change: number;
  samples: number[];
  previous?: number[];
  draw: ResolvedElement;
}) {
  const id = `mp${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { frame, dark, color, accent, width, height, background } = scene;
  const { isRendering } = useRemotionEnvironment();
  const rockCanvas = useRef<HTMLCanvasElement>(null);
  const faces = useRef<(HTMLCanvasElement | null)[]>([]);
  const chips = useRef<(HTMLCanvasElement | null)[]>([]);

  const aspect = width / height;
  const tall = aspect < 1.2;
  const square = tall && aspect >= 0.8;
  // `scale` sets the type larger or smaller, the slab fills the picture either way.
  const fit = Math.min(1.25, Math.max(0.5, scene.scale));
  const unit =
    fit *
    (tall
      ? Math.min(width / 900, height / (square ? 1000 : 1500))
      : Math.min(width / 1600, height / 900));
  const [vw, vh] = [width / unit, height / unit];
  const edging = Math.max(1, 1 / fit);
  const fall = change < 0;
  const opens = change !== 0;
  const gap =
    (square ? 112 : tall ? 140 : 108) *
    (0.42 + 0.58 * Math.min(1, Math.abs(change)));

  const layout = useMemo(() => {
    const margin = (tall ? 62 : 84) * edging;
    const badgeSize = tall ? 104 : 96;
    const rise = gap * (fall ? 0.3 : opens ? 1.28 : 0.5);
    const ceiling =
      -vh / 2 + (square ? 44 * edging : tall ? vh * 0.09 : 34 * edging) + rise;
    const last = samples.length - 1;
    const min = Math.min(...samples);
    const span = Math.max(...samples) - min;
    const share = samples.map((v) => (span ? (v - min) / span : 0.3));
    const [x0, x1] = [-vw / 2, vw / 2];
    // The percentage stands where the line leaves more room below it.
    const third = Math.ceil(samples.length / 3);
    const lows = [share.slice(0, third), share.slice(-third)].map((part) =>
      Math.min(...part),
    );
    const badgeLeft = lows[0] > lows[1];
    const base = square ? 200 : tall ? vh * 0.29 : 96;
    const floor =
      vh / 2 -
      (Math.max(...lows) < 0.2 ? Math.max(base, 200) : base) -
      (fall ? gap * 0.6 : 0);
    const along = (x: number) => {
      const at = Math.max(0, Math.min(last, ((x - x0) / (x1 - x0)) * last));
      const i = Math.min(last - 1, Math.floor(at));
      return share[i] + (share[i + 1] - share[i]) * (at - i);
    };
    const full = Math.min(tall ? 236 : 272, (vw - 2 * margin) / units(widest));
    const plan = (size: number, right: boolean) => {
      const wide = units(widest) * size;
      const room = Math.max(wide, vw * (tall ? 0.86 : 0.5));
      // A long title takes a second line, and only then smaller letters.
      const normal = tall ? 50 : 48;
      const lines = units(label) * normal > room ? 2 : 1;
      const titleSize = Math.max(
        normal * 0.6,
        Math.min(normal, (room * lines * 0.88) / units(label)),
      );
      const top = ceiling + titleSize * 1.12 * lines + size * 0.13;
      const bottom = top + size * 0.93;
      // The line may climb as far as it stays clear of the number.
      let reach = Math.min(vh * 0.56, vw * (tall ? 0.52 : 0.4));
      for (let k = 0; k <= 80; k++) {
        const x = x0 + ((x1 - x0) * k) / 80;
        const over = right
          ? x > vw / 2 - margin - wide - 50
          : x < -vw / 2 + margin + wide + 50;
        if (over && along(x) > 0.01)
          reach = Math.min(reach, (floor - bottom - 30) / along(x));
      }
      return {
        size,
        right,
        room,
        lines,
        titleSize,
        top,
        reach: Math.max(reach, vh * 0.2),
      };
    };
    // A long number gets smaller before the line gets flatter.
    let best = plan(full, false);
    for (const share of [1, 0.9, 0.8, 0.7, 0.6]) {
      const [a, b] = [plan(full * share, false), plan(full * share, !tall)];
      best = b.reach > a.reach * 1.1 ? b : a;
      if (best.reach >= vh * (tall ? 0.26 : 0.36)) break;
    }
    const line = (x: number) => floor - best.reach * along(x);
    return { ...best, margin, badgeSize, badgeLeft, floor, line };
  }, [vw, vh, tall, square, edging, gap, fall, opens, samples, widest, label]);
  const { line, floor, reach, margin, right } = layout;

  // The slab reaches past the picture, because it leans and the camera moves.
  const [X, Y] = [Math.ceil(vw * 0.58), Math.ceil(vh * 0.6)];
  const eye: Point = [vw * 0.03, floor - reach * 0.5 - vh * 0.2];
  const start = draw.start;
  const long = draw.end - draw.start;
  const p = draw.progress(frame);
  const run = motionEase(p / 0.68);
  // The line is through, for a moment nothing moves, and then the slab gives way.
  const hit = start + long * 0.77;
  const t = frame - hit;
  const split = opens && t > 0;
  // Every movement dies down to nothing, so the last frames are one and the same picture.
  const still = 1 - motionEase((t - 14) / 18);
  const swing = split ? 1 - still * Math.exp(-t / 4) * Math.cos(t * 0.62) : 0;
  // In steps too small to see: the browser skips even smaller ones, and then an edge keeps the pixels of a frame before.
  const open = split ? Math.max(1.5, Math.round(gap * swing * 16) / 16) : 0;
  const [lift, drop] = fall ? [0, open] : [open, 0];
  // The break is painted anew only while it still moves by more than a hair.
  const seen = Math.round(open * 4) / 4;

  const density = Math.min(
    2.6,
    unit *
      (isRendering && typeof window !== "undefined"
        ? window.devicePixelRatio
        : 1),
  );
  const rock = useMemo(() => {
    const columns = Math.ceil(2 * X * density);
    const step = 1 / density;
    const y = Array.from({ length: columns }, (_, i) =>
      edgeAt(line, -X + i * step),
    );
    const top = Math.floor(Math.min(...y) - gap * 1.3 - 24);
    const rows = Math.ceil((Math.max(...y) + gap * 1.3 + 24 - top) * density);
    return {
      columns,
      step,
      top,
      rows,
      body: breakRock(
        line,
        -X,
        step,
        columns,
        eye[0],
        [top - eye[1], top + rows * step - eye[1]],
        dark ? 46 : 150,
      ),
    };
  }, [line, X, density, gap, eye[0], eye[1], dark]);

  const edge = useMemo(() => {
    const points: Point[] = [];
    for (let x = -X; x <= X; x += 3) points.push([x, edgeAt(line, x)]);
    return points;
  }, [line, X]);

  // The surface is painted once. After that the halves only move.
  useLayoutEffect(() => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 512;
    tile
      .getContext("2d")
      ?.putImageData(stoneTile(512, dark ? 1 : 0.62, dark ? 1 : 0.22), 0, 0);
    for (const canvas of faces.current) {
      const pen = canvas?.getContext("2d");
      if (!canvas || !pen) continue;
      canvas.width = Math.ceil(2 * X * density);
      canvas.height = Math.ceil(2 * Y * density);
      pen.setTransform(density, 0, 0, density, 0, 0);
      const stains = pen.createPattern(tile, "repeat");
      if (!stains) continue;
      stains.setTransform(new DOMMatrix([5.3, 0, 0, 4.1, 0, 0]));
      pen.fillStyle = stains;
      pen.globalAlpha = 0.3;
      pen.fillRect(0, 0, 2 * X, 2 * Y);
      stains.setTransform(new DOMMatrix([0.62, 0, 0, 0.62, 0, 0]));
      pen.globalAlpha = 1;
      pen.fillRect(0, 0, 2 * X, 2 * Y);
      // One lamp from the upper left, as wide as the picture and as high.
      pen.scale(X, Y);
      const lamp = pen.createRadialGradient(0.58, 0.16, 0, 0.72, 0.5, 1.55);
      for (const [at, tone] of dark
        ? ([
            [0, "#ffffff40"],
            [0.35, "#ffffff17"],
            [0.6, "#0000001f"],
            [1, "#0000009c"],
          ] as const)
        : ([
            [0, "#ffffffc0"],
            [0.4, "#ffffff40"],
            [0.7, "#0000000a"],
            [1, "#00000038"],
          ] as const))
        lamp.addColorStop(at, tone);
      pen.fillStyle = lamp;
      pen.fillRect(0, 0, 2, 2);
    }
  }, [X, Y, density, dark]);

  // Along the break the surface has come off in chips, and the light from below just reaches it.
  useLayoutEffect(() => {
    const [r, g, b] = toRgb(accent);
    chips.current.forEach((canvas, upper) => {
      const pen = canvas?.getContext("2d");
      if (!canvas || !pen) return;
      const { columns, rows, top, step } = rock;
      canvas.width = columns;
      canvas.height = rows;
      const image = pen.createImageData(columns, rows);
      const way = upper ? -1 : 1;
      for (let c = 0; c < columns; c++) {
        const x = -X + c * step;
        const from = edgeAt(line, x);
        const scar = noise(x / 31, 40 + upper * 9);
        const flake =
          3 +
          5 * Math.max(0, noise(x / 12, 50 + upper * 7)) +
          17 * Math.max(0, scar - 0.12) +
          1.6 * noise(x / 3, 60 + upper);
        const first = Math.floor((from - top) * density) - way;
        for (let k = 0; k < 38 * density; k++) {
          const row = first + way * k;
          if (row < 0 || row >= rows) continue;
          const deep = k / density;
          const at = (row * columns + c) * 4;
          const crumb =
            noise(x / 2.1, row / density / 2.1) > 0.56 &&
            deep < flake + 9 * noise(x / 9, 77 + upper);
          if (deep < flake || crumb) {
            const face =
              0.5 +
              0.5 * noise(x / 6, deep / 3.4 + upper * 20) +
              0.35 * noise(x / 2.2, deep / 1.7);
            const lean = upper ? 0.62 : 1;
            const tone =
              (dark ? 74 : 188) +
              lean *
                (dark ? 78 : 74) *
                face *
                (0.45 + 0.55 * (deep / Math.max(3, flake)));
            const warm = Math.exp(-deep / 2.6) * 0.42;
            image.data[at] = tone * (1 - warm) + r * warm;
            image.data[at + 1] = tone * (1 - warm) + g * warm;
            image.data[at + 2] = tone * (1 - warm) + b * warm;
            image.data[at + 3] = 255;
          } else {
            // A thin shadow under the chip, and on dark stone a breath of the light.
            const seam = 0.5 * Math.exp(-(deep - flake) / 1.3);
            const warm = dark ? 0.1 * Math.exp(-(deep - flake) / 4) : 0;
            const share = warm / (warm + seam + 0.001);
            image.data[at] = r * share;
            image.data[at + 1] = g * share;
            image.data[at + 2] = b * share;
            image.data[at + 3] = 255 * (warm + seam);
          }
        }
      }
      pen.putImageData(image, 0, 0);
    });
  }, [rock, line, X, density, dark, accent]);

  const paint = useMemo(
    () =>
      typeof document === "undefined"
        ? null
        : {
            accent: toRgb(accent),
            stone: (dark ? [66, 62, 60] : [196, 190, 184]) as Color,
          },
    [accent, dark],
  );
  const image = useRef<ImageData | null>(null);
  const flare = 1 + Math.round(30 * Math.exp(-Math.max(0, t) / 5)) / 100;
  useLayoutEffect(() => {
    const pen = rockCanvas.current?.getContext("2d");
    if (!pen || !paint) return;
    const { columns, rows, top, body } = rock;
    if (image.current?.width !== columns || image.current.height !== rows) {
      pen.canvas.width = columns;
      pen.canvas.height = rows;
      image.current = pen.createImageData(columns, rows);
    }
    drawRock(image.current.data, body, {
      ...{
        rows,
        top,
        density,
        eyeY: eye[1],
        lift: fall ? 0 : seen,
        drop: fall ? seen : 0,
      },
      ...paint,
      power: flare,
    });
    pen.putImageData(image.current, 0, 0);
  }, [rock, density, eye[1], fall, seen, paint, flare]);

  const headX = -vw / 2 - 30 + (vw + 60) * run;
  const cracked = edge.filter(([x]) => x < headX);
  if (run > 0) cracked.push([headX, edgeAt(line, headX)]);
  const thick = cracked.filter(([x]) => x < headX - 90);
  const hold = motionEase(
    (frame - start - long * 0.6) / Math.max(1, long * 0.08),
  );
  // The light draws breath before the slab gives way.
  const ember = 0.8 + 0.2 * hold - 0.42 * motionEase((frame - hit + 6) / 5);
  const hot = `color-mix(in srgb, ${accent}, #fff 38%)`;

  const branches = useMemo(
    () =>
      Array.from({ length: 13 }, (_, i) => {
        const x = -vw / 2 + (vw * (i + 0.5 + 0.38 * noise(i * 3.1, 8.5))) / 13;
        const up = i % 2 ? -1 : 1;
        const reach =
          up < 0 ? 26 + 12 * noise(i, 2.5) : 62 + 46 * noise(i * 1.7, 4.5);
        const lean = 0.9 * noise(i * 2.3, 6.5);
        const points: Point[] = Array.from({ length: 7 }, (_, k) => [
          x + lean * reach * (k / 6) + (k ? 6 * noise(i * 5 + k, 12.5) : 0),
          edgeAt(line, x) + up * reach * (k / 6),
        ]);
        return { x, up, points };
      }),
    [line, vw],
  );
  const twigs = (up: number) => {
    // All in one path: the browser would keep small ones as stamps, and those depend on the frame it drew first.
    const d = branches
      .map(({ x, up: way, points }) => {
        const grown = motionClamp((headX - x) / 170);
        return (up && way !== up) || !grown
          ? ""
          : `M${path(points.slice(0, 1 + Math.ceil(6 * grown)))}`;
      })
      .join("");
    return (
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path
          d={d}
          stroke={dark ? "#ffffff30" : "#ffffffd0"}
          strokeWidth="1.6"
          transform="translate(.9 1.4)"
        />
        <path
          d={d}
          stroke={dark ? "#000000d0" : "#0000008c"}
          strokeWidth="1.9"
        />
      </g>
    );
  };

  const svg = (children: ReactNode, style?: CSSProperties) => (
    <svg
      aria-hidden="true"
      viewBox={`${-X} ${-Y} ${2 * X} ${2 * Y}`}
      style={{
        position: "absolute",
        left: -X,
        top: -Y,
        width: 2 * X,
        height: 2 * Y,
        ...style,
      }}
    >
      {children}
    </svg>
  );
  /**
   * Letters milled into the stone. The floor is the letter itself, exactly as the font draws it, and the wall lies
   * around it: dark where it turns away from the lamp, lit where it faces it. Small letters get by with outlines.
   */
  const mill = (name: string, d: number, children: ReactNode, deep = false) => {
    const outline = (stroke: string, wide: number, dx: number, dy: number) => (
      <use
        href={`#${id}${name}`}
        stroke={stroke}
        strokeWidth={wide * d}
        strokeLinejoin="round"
        transform={`translate(${dx * d} ${dy * d})`}
      />
    );
    const [rim, shade, lit] = dark
      ? ["#ffffff4d", "#070606", "#7f7a76"]
      : ["#fffffff2", "#8b8680", "#ffffff"];
    const steps = Array.from({ length: Math.ceil(d * 1.4) }, (_, i) => i + 1);
    // A wall runs slantwise from the rim to the floor, so it is laid out in steps.
    const wall = (to: string, dx: number, dy: number, tone: string) => (
      <>
        {steps.map((k) => (
          <feOffset
            key={k}
            in="out"
            dx={(dx * k) / steps.length}
            dy={(dy * k) / steps.length}
            result={`${to}${k}`}
          />
        ))}
        <feMerge result={`${to}all`}>
          {steps.map((k) => (
            <feMergeNode key={k} in={`${to}${k}`} />
          ))}
        </feMerge>
        <feFlood floodColor={tone} />
        <feComposite in2={`${to}all`} operator="in" result={to} />
      </>
    );
    return (
      <>
        {outline(rim, 2, 0, 0)}
        {deep ? (
          <>
            <filter
              id={`${id}${name}w`}
              x="-5%"
              y="-6%"
              width="110%"
              height="112%"
              colorInterpolationFilters="sRGB"
            >
              <feComponentTransfer in="SourceAlpha" result="out">
                <feFuncA type="table" tableValues="1 0" />
              </feComponentTransfer>
              <feFlood
                floodColor={dark ? "#383533" : "#bcb7b1"}
                result="side"
              />
              {wall("lit", -d * 0.9, -d * 1.3, lit)}
              {wall("dim", d * 1.1, d * 1.6, shade)}
              <feMerge result="walls">
                <feMergeNode in="side" />
                <feMergeNode in="lit" />
                <feMergeNode in="dim" />
              </feMerge>
              <feComposite in="walls" in2="SourceAlpha" operator="in" />
            </filter>
            <g filter={`url(#${id}${name}w)`}>
              {outline("#000", 2, -0.2, -0.3)}
            </g>
          </>
        ) : (
          <>
            {outline(shade, 1.8, -0.25, -0.35)}
            {outline(lit, 1, 0.3, 0.24)}
          </>
        )}
        <g id={`${id}${name}`} textRendering="geometricPrecision">
          {children}
        </g>
      </>
    );
  };
  const small = (size: number) => 0.35 + size * 0.0098;
  const words = useMemo(() => {
    const fits = layout.room / layout.titleSize;
    const cut = (text: string) => {
      let short = text.trimEnd();
      if (units(short) <= fits * 1.08) return short;
      while (short && units(`${short}…`) > fits) short = short.slice(0, -1);
      return `${short.trimEnd()}…`;
    };
    if (layout.lines < 2) return [label];
    const all = label.split(/(?<=\s)/);
    let first = all.shift() ?? "";
    while (all.length && units(first + all[0]) <= fits) first += all.shift();
    return [first, all.join("")].filter(Boolean).map(cut);
  }, [label, layout]);
  const x = right ? vw / 2 - margin : -vw / 2 + margin;
  const anchor = right ? "end" : "start";
  const texts = svg(
    <g textAnchor={anchor}>
      {mill(
        "t",
        small(layout.titleSize),
        <g
          fill={dark ? "#d9d5d0" : "#3c3a37"}
          fontSize={layout.titleSize}
          fontWeight={600}
          letterSpacing="0"
        >
          {words.map((word, i) => (
            <text
              key={i}
              x={x}
              y={
                layout.top -
                layout.size * 0.13 -
                layout.titleSize * (0.24 + 1.12 * (words.length - 1 - i))
              }
            >
              {word}
            </text>
          ))}
        </g>,
      )}
      {mill(
        "n",
        0.8 + layout.size * 0.015,
        <text
          x={x - (right ? 0 : layout.size * 0.03)}
          y={layout.top + layout.size * 0.76}
          fill={color}
          fontSize={layout.size}
          fontWeight={660}
          letterSpacing=".034em"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {number}
        </text>,
        true,
      )}
    </g>,
  );
  const badgeWide =
    (units(`${finalPercent}%`) + (opens ? 1 : 0)) * layout.badgeSize;
  const badgeX = layout.badgeLeft
    ? -vw / 2 + margin + layout.badgeSize * 0.05
    : vw / 2 - margin - (tall ? 0 : 26) - badgeWide;
  const badgeY =
    vh / 2 - (tall ? vh * 0.1 : 62 * edging) - (fall ? gap * 1.28 : 0);
  const badge =
    percent &&
    svg(
      <>
        {mill(
          "b",
          small(layout.badgeSize),
          <text
            x={
              badgeX +
              // The sign brings its own air, a bare zero does not.
              (opens ? (percent === "0" ? 1.12 : 1) * layout.badgeSize : 0)
            }
            y={badgeY}
            fill={color}
            fontSize={layout.badgeSize}
            fontWeight={650}
            letterSpacing="0"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {percent}%
          </text>,
        )}
        {opens &&
          mill(
            "a",
            small(layout.badgeSize),
            <path
              d={arrow(
                badgeX,
                badgeY - layout.badgeSize * 0.74,
                layout.badgeSize * 0.044,
                fall,
              )}
              fill={accent}
            />,
          )}
      </>,
    );

  const etched = useMemo(() => {
    const old = previous?.filter(Number.isFinite);
    if (!old || old.length < 2) return null;
    const min = Math.min(...old);
    const span = Math.max(...old) - min || 1;
    return `M${path(old.map((v, i): Point => [-vw / 2 + (vw * i) / (old.length - 1), floor + 26 - ((v - min) / span) * reach * 0.8]))}`;
  }, [previous, vw, floor, reach]);
  const scratch = etched && (
    <g
      fill="none"
      strokeLinejoin="round"
      opacity={1 - motionEase((p - 0.3) / 0.4)}
    >
      <path
        d={etched}
        stroke={dark ? "#ffffff59" : "#ffffff"}
        strokeWidth="2"
        transform="translate(0 2.4)"
      />
      <path d={etched} stroke={dark ? "#0c0b0b" : "#77736e"} strokeWidth="4" />
    </g>
  );

  /** What breaks off is thrown out a little and falls. */
  const debris = useMemo(
    () =>
      Array.from({ length: 170 }, (_, i) => {
        const [a, b, c] = [
          noise(i * 3.7, 1.5),
          noise(i * 9.1, 4.5),
          noise(i * 5.3, 9.5),
        ];
        const big = i < 44;
        const x = -vw / 2 + vw * (i * 0.618) - vw * Math.floor(i * 0.618);
        const size = big
          ? 5 + 21 * Math.abs(c) ** 1.6
          : 1.4 + 2.6 * Math.abs(c);
        const corners = Array.from({ length: big ? 5 : 3 }, (_, k): Point => {
          const angle =
            (k * 2 * Math.PI) / (big ? 5 : 3) + 0.5 * noise(i, k * 2.3);
          return [Math.cos(angle) * size, Math.sin(angle) * size * 0.74];
        });
        return { x, y: edgeAt(line, x), corners, size, big, a, b, c };
      }),
    [line, vw],
  );
  const falling =
    split && t < 34
      ? debris.flatMap(({ x, y, corners, size, big, a, b, c }, i) => {
          const late = Math.max(0, t - Math.abs(a) * 3);
          const down =
            y +
            (big ? -5 : -2.5) * (0.6 + Math.abs(b)) * late +
            1.15 * late * late;
          if (!late || down > Y) return [];
          const turn = c * 26 * late + i * 40;
          const peak: Point = [size * 0.3 * a, size * 0.25 * b];
          return [
            <g
              key={i}
              transform={`translate(${(x + a * (big ? 7 : 5) * late).toFixed(1)} ${down.toFixed(1)}) rotate(${turn.toFixed(0)})`}
            >
              {big ? (
                corners.map((from, k) => (
                  <path
                    key={k}
                    d={`M${path([from, corners[(k + 1) % 5], peak])}Z`}
                    fill={
                      (dark
                        ? [
                            "#918c87",
                            "#635f5b",
                            "#3d3a38",
                            "#242221",
                            "#787370",
                          ]
                        : [
                            "#f1efec",
                            "#cfcbc6",
                            "#a8a39d",
                            "#8a857f",
                            "#dedad5",
                          ])[(k + i) % 5]
                    }
                  />
                ))
              ) : (
                <path
                  d={`M${path(corners)}Z`}
                  fill={dark ? "#928d88" : "#a5a09a"}
                />
              )}
            </g>,
          ];
        })
      : null;

  // The dust sinks slower than the stones and thins out on its way.
  const dust =
    split && t < 30
      ? debris
          .slice(50, 74)
          .map(({ x, y, a, b, c }, i) => (
            <ellipse
              key={i}
              cx={x + a * 3 * t}
              cy={y + 8 + (0.9 + 0.5 * b) * t + 0.11 * t * t}
              rx={(70 + 46 * c) * (1 + t / 22)}
              ry={(26 + 14 * a) * (1 + t / 12)}
              fill={`url(#${id}d)`}
              opacity={0.27 * Math.min(1, t / 2) * Math.exp(-t / 9)}
            />
          ))
      : null;

  const kick = split ? still * Math.exp(-t / 6) * Math.cos(t * 0.5) : 1;
  const push =
    1.02 + 0.03 * motionEase((frame - start) / Math.max(1, long * 0.77)) * kick;
  const clip = (upper: boolean) =>
    split
      ? `path("M${path(edge.map(([a, b]) => [a + X, b + Y]))}L${2 * X} ${upper ? 0 : 2 * Y}L0 ${upper ? 0 : 2 * Y}Z")`
      : undefined;
  const fill: CSSProperties = {
    position: "absolute",
    left: -X,
    top: -Y,
    width: 2 * X,
    height: 2 * Y,
  };
  const band: CSSProperties = {
    position: "absolute",
    left: -X,
    top: rock.top,
    width: 2 * X,
    height: rock.rows / density,
  };
  const half = (upper: number) => (
    <div
      style={{
        position: "absolute",
        transform: `translateY(${upper ? -lift : drop}px)`,
        visibility: upper && !split ? "hidden" : undefined,
      }}
    >
      <div style={{ ...fill, clipPath: clip(!!upper), background }}>
        <canvas
          ref={(node) => {
            faces.current[upper] = node;
          }}
          style={{ width: "100%", height: "100%", display: "block" }}
        />
        {scratch && !upper && svg(scratch, { left: 0, top: 0 })}
        <canvas
          ref={(node) => {
            chips.current[upper] = node;
          }}
          style={{
            ...band,
            left: 0,
            top: rock.top + Y,
            visibility: split ? undefined : "hidden",
          }}
        />
      </div>
      {split && svg(twigs(upper ? -1 : 1))}
      {upper || !split ? texts : null}
      {!upper && badge}
    </div>
  );
  return (
    <ProductStage
      scene={scene}
      designWidth={vw}
      designHeight={vh}
      zoom={1 / fit}
    >
      <div
        style={{
          position: "relative",
          width: vw,
          height: vh,
          perspective: Math.max(vw, vh) * 1.6,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: `rotateX(${tall ? 2 : 3}deg) rotateY(${(right ? 1 : -1) * (tall ? 3 : 6)}deg) rotateZ(-.5deg) scale(${push})`,
          }}
        >
          <canvas
            ref={rockCanvas}
            style={{ ...band, visibility: split ? undefined : "hidden" }}
          />
          {half(0)}
          {half(1)}
          {!split &&
            run > 0 &&
            svg(
              <>
                {twigs(0)}
                <g fill="none" strokeLinejoin="round" strokeLinecap="round">
                  <path
                    d={`M${path(cracked)}`}
                    stroke={accent}
                    strokeWidth="17"
                    strokeOpacity={0.13 * ember}
                  />
                  <path
                    d={`M${path(cracked)}`}
                    stroke={dark ? "#ffffff4d" : "#fff"}
                    strokeWidth="3"
                    transform="translate(1 3.4)"
                  />
                  {thick.length > 1 && (
                    <path
                      d={`M${path(thick)}`}
                      stroke={dark ? "#050404" : "#3a3431"}
                      strokeWidth="7.4"
                    />
                  )}
                  <path
                    d={`M${path(cracked)}`}
                    stroke={dark ? "#050404" : "#3a3431"}
                    strokeWidth="4.2"
                  />
                  <path
                    d={`M${path(cracked)}`}
                    stroke={accent}
                    strokeWidth="3.2"
                    strokeOpacity={ember}
                  />
                  <path
                    d={`M${path(cracked)}`}
                    stroke={hot}
                    strokeWidth="1.5"
                    strokeOpacity={ember}
                  />
                </g>
                {run < 1 && (
                  <>
                    <defs>
                      <radialGradient id={`${id}h`}>
                        <stop stopColor={hot} />
                        <stop
                          offset=".18"
                          stopColor={accent}
                          stopOpacity=".6"
                        />
                        <stop offset="1" stopColor={accent} stopOpacity="0" />
                      </radialGradient>
                    </defs>
                    <circle
                      cx={headX}
                      cy={edgeAt(line, headX)}
                      r="46"
                      fill={`url(#${id}h)`}
                    />
                  </>
                )}
              </>,
            )}
          {dust &&
            svg(
              <>
                <defs>
                  <radialGradient id={`${id}d`}>
                    <stop stopColor={dark ? "#8f8a85" : "#fff"} />
                    <stop
                      offset="1"
                      stopColor={dark ? "#8f8a85" : "#fff"}
                      stopOpacity="0"
                    />
                  </radialGradient>
                </defs>
                {dust}
                {falling}
              </>,
            )}
        </div>
      </div>
    </ProductStage>
  );
}
