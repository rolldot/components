"use client";

import {
  type CSSProperties,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AbsoluteFill,
  Freeze,
  Img,
  useDelayRender,
  useRemotionEnvironment,
} from "remotion";
import {
  SCENE_FPS,
  useCompositionFrames,
  useSceneConfig,
  useSceneFrame,
  useSceneFrameCount,
} from "@/lib/rolldot/frame-rate";
import { SCENE_FONT, useSceneFont } from "@/lib/rolldot/scene-font";
import {
  monoStack,
  SCENE_ACCENT,
  type SceneTheme,
  useSceneMono,
} from "@/lib/rolldot/scene-style";
import { CameraMove, type Shot } from "../camera-move";
import { follow, footprint, lampOver, type Pose } from "./camera";
import { type Box, type Piece, type Setting, set } from "./layout";
import { LOGO_BOARD_SECONDS, logoBoardSample } from "./sample";

export {
  LOGO_BOARD_SECONDS,
  logoBoardSample,
  logoBoardSeconds,
} from "./sample";

/**
 * The customers of a product, cut into one plate: a board of equal cells, fine lines between them,
 * and in every cell a logo as a recess with a pale floor.
 * A long lamp slides in along the top of the plate, from the left. Ahead of its end the light comes in flat
 * and every cut lies in the shadow of its own edge; as the lamp arrives, the light reaches the floors,
 * the left ones first, and in each cut wide strokes before fine ones. The camera starts low at the
 * first cut, travels with the light and ends inside the plate: the last picture is all plate and
 * logos, still at a slight angle, with the light coming across the cuts.
 */
export type LogoBoardLogo = {
  /** Cut as a word mark when there is no `src`, and when the file cannot be used. */
  name: string;
  /** An SVG or PNG with a transparent background. Its shape is cut, its colours are not kept. */
  src?: string;
  /** A small line in the corner of its cell, after the number of the cell: "since 2021". */
  note?: string;
};

export interface LogoBoardProps {
  /** Four to eight read best. */
  logos?: readonly LogoBoardLogo[];
  /** Printed above the logos: "Trusted by 2,400 teams". Nothing by default once you pass your own logos. */
  line?: string;
  /** The part of `line` that takes the accent colour. */
  highlight?: string;
  /** A closing remark, cut smaller in the cell after the last logo: "+2,392 more teams". */
  more?: string;
  /** Color of the `highlight` part of `line`. */
  accent?: string;
  /** Dark: pale floors in a dark plate. Light: dark floors in a white plate. */
  theme?: SceneTheme;
  /** Typeface of the line and the word marks. Load it yourself; Instrument Sans comes along. */
  fontFamily?: string;
  /** Weight of the word marks. Has to be one of the weights you load. */
  fontWeight?: number;
  /** Frames (at 30 fps) before anything happens. */
  delay?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** Pictures averaged into every rendered frame. More is smoother and slower. */
  samples?: number;
}

/* ------------------------------------------------------------------ numbers */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);
const px = (x: number) => Number(x.toFixed(2));

/**
 * How much larger the plate is than what the last picture shows of it. On its way there the camera
 * looks across it at a flatter angle and sees further: the plate reaches past that as well.
 */
const MARGIN = 1.3;
/** Pixels the plate has, whatever its format. */
const AREA = 2560 * 1440 * MARGIN * MARGIN;
const TRACKING = -0.02;
/** Depth of a cut, as a share of the height of a logo. */
const DEPTH = 0.085;
/** How high the lamp hangs over the plate, in heights of a logo. */
const LAMP = 1.6;
/** A fine stroke is cut less deep, as an engraver does it: this deep for its own width at most. */
const DEEP = 0.36;
/**
 * How far the lamp stays away at the end, in its own heights: to the side, and back where it came from.
 * The light then falls across a cut, and the two edges it comes over each keep a shadow on the floor.
 */
const LEAN = [1, 1] as const;

/* ------------------------------------------------------------ what is cut */

/** A word, measured on a line of text one pixel high. */
type Word = {
  kind: "word";
  text: string;
  weight: number;
  shape: number;
  /** How much of its outline it fills. */
  heavy: number;
  /** How wide its strokes are on average, as a share of its height. */
  stroke: number;
  /** Where it can be cut in pieces without a seam: the gaps between its parts, as shares of its width. */
  gaps: number[];
  left: number;
  ascent: number;
  high: number;
};
type Picture = {
  kind: "picture";
  src: string;
  shape: number;
  heavy: number;
  stroke: number;
  gaps: number[];
  /** How tall its parts are for the most part, as a share of its height: in a logo with a word in it, about the height of its small letters. */
  run: number;
  natural: readonly [number, number];
  /** Where the logo itself lies in the file, without the free space around it. */
  ink: Box;
};
type Mark = Word | Picture;

const familyOf = (name: string) =>
  /[,"']|^(system-ui|(ui-)?(sans-serif|serif|monospace))$/.test(name)
    ? name
    : JSON.stringify(name);

/** Whether the browser draws this text in this typeface by now, loaded or installed. */
const has = (family: string, weight: number, text: string) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return true;
  const first = family.split(",")[0];
  const [a, b] = ["monospace", "serif"].map((rest) => {
    c.font = `${weight} 100px ${first}, ${rest}`;
    return c.measureText(text).width;
  });
  return a === b;
};

/**
 * Whether any letter of this text is drawn in this typeface by now. It may hold nothing but figures, or another alphabet
 * than ours. A sign that is as wide in one stand-in as in the other tells nothing.
 */
const comes = (family: string, weight: number, text: string) => {
  const telling = [...new Set(text)].filter(
    (letter) => !has('"nobody has this"', weight, letter),
  );
  return (
    !telling.length || telling.some((letter) => has(family, weight, letter))
  );
};

const RULE = 200;

/**
 * How wide the strokes of a shape are on average, in pixels of the picture it is read from:
 * twice its area over the length of its outline.
 */
const strokeOf = (data: Uint8ClampedArray, cw: number, ch: number) => {
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= cw || y >= ch
      ? 0
      : (data[(y * cw + x) * 4 + 3] ?? 0);
  let [area, outline] = [0, 0];
  for (let y = 0; y <= ch; y++)
    for (let x = 0; x <= cw; x++) {
      const a = at(x, y);
      area += a;
      outline += Math.abs(a - at(x - 1, y)) + Math.abs(a - at(x, y - 1));
    }
  return outline > 0 ? (2 * area) / outline : 0;
};

/**
 * The columns between `from` and `to` that hold nothing of the shape, each run of them as one place,
 * as shares of that width. A logo that is cut in pieces is cut there, where no stroke crosses.
 */
const gapsOf = (
  data: Uint8ClampedArray,
  cw: number,
  ch: number,
  from: number,
  to: number,
) => {
  const gaps: number[] = [];
  let start = -1;
  for (let x = Math.max(0, Math.floor(from)); x <= Math.min(cw - 1, to); x++) {
    let free = true;
    for (let y = 0; y < ch && free; y++)
      free = (data[(y * cw + x) * 4 + 3] ?? 0) <= 40;
    if (free && start < 0) start = x;
    if (!free && start >= 0) {
      gaps.push(((start + x) / 2 - from) / (to - from));
      start = -1;
    }
  }
  return gaps.filter((g) => g > 0.02 && g < 0.98);
};

const wordOf = (text: string, family: string, weight: number): Word => {
  const c = document.createElement("canvas").getContext("2d");
  const fallback: Word = {
    kind: "word",
    text,
    weight,
    shape: Math.max(1, [...text].length * 0.56) / 0.72,
    heavy: 0.38,
    stroke: 0.16,
    gaps: [],
    left: 0,
    ascent: 0.72,
    high: 0.72,
  };
  if (!c) return fallback;
  c.font = `${weight} ${RULE}px ${family}`;
  if ("letterSpacing" in c) c.letterSpacing = `${TRACKING * RULE}px`;
  const m = c.measureText(text);
  const wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const high = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  if (!(wide > 0 && high > 0)) return fallback;
  // How heavy the word is: the share of its outline its letters fill.
  const [cw, ch] = [Math.ceil(wide) + 2, Math.ceil(high) + 2];
  const sheet = document.createElement("canvas");
  [sheet.width, sheet.height] = [cw, ch];
  const d = sheet.getContext("2d", { willReadFrequently: true });
  let heavy = fallback.heavy;
  let stroke = fallback.stroke;
  let gaps: number[] = [];
  if (d) {
    d.font = c.font;
    if ("letterSpacing" in d) d.letterSpacing = c.letterSpacing;
    d.fillText(
      text,
      m.actualBoundingBoxLeft + 1,
      m.actualBoundingBoxAscent + 1,
    );
    const data = d.getImageData(0, 0, cw, ch).data;
    let sum = 0;
    for (let i = 3; i < data.length; i += 4) sum += data[i] ?? 0;
    heavy = sum / 255 / (wide * high);
    stroke = strokeOf(data, cw, ch) / high || fallback.stroke;
    gaps = gapsOf(data, cw, ch, 1, 1 + wide);
  }
  return {
    kind: "word",
    text,
    weight,
    shape: wide / high,
    heavy,
    stroke,
    gaps,
    left: m.actualBoundingBoxLeft / RULE,
    ascent: m.actualBoundingBoxAscent / RULE,
    high: high / RULE,
  };
};

type Read =
  | {
      natural: readonly [number, number];
      ink: Box;
      share: number;
      stroke: number;
      gaps: number[];
      run: number;
    }
  | { wrong: "missing" | "opaque" | "empty" };

/** Looks at the file: where the logo lies in it, and whether there is anything around it to cut along. */
const readPicture = async (src: string): Promise<Read> => {
  const image = new Image();
  image.crossOrigin = "anonymous";
  const loaded = await new Promise<boolean>((done) => {
    image.onload = () => done(true);
    image.onerror = () => done(false);
    image.src = src;
  });
  const [nw, nh] = [image.naturalWidth, image.naturalHeight];
  if (!loaded || !(nw > 0 && nh > 0)) return { wrong: "missing" };
  const k = 384 / Math.max(nw, nh);
  const [cw, ch] = [
    Math.max(2, Math.round(nw * k)),
    Math.max(2, Math.round(nh * k)),
  ];
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c)
    return {
      natural: [nw, nh],
      ink: { x: 0, y: 0, w: nw, h: nh },
      share: 0.32,
      stroke: 0.16,
      gaps: [],
      run: 0.6,
    };
  let data: Uint8ClampedArray;
  try {
    c.drawImage(image, 0, 0, cw, ch);
    data = c.getImageData(0, 0, cw, ch).data;
  } catch {
    return { wrong: "missing" };
  }
  let [x0, y0, x1, y1] = [cw, ch, -1, -1];
  let [rim, solid, sum] = [0, 0, 0];
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      const a = data[(y * cw + x) * 4 + 3] ?? 0;
      if (x === 0 || y === 0 || x === cw - 1 || y === ch - 1) {
        rim++;
        if (a > 250) solid++;
      }
      sum += a;
      if (a > 40) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  if (x1 < 0) return { wrong: "empty" };
  // Column by column, from its first pixel to its last: the height most of them have.
  const spans: number[] = [];
  for (let x = x0; x <= x1; x++) {
    let [first, last] = [-1, -1];
    for (let y = y0; y <= y1; y++)
      if ((data[(y * cw + x) * 4 + 3] ?? 0) > 40) {
        if (first < 0) first = y;
        last = y;
      }
    if (first >= 0) spans.push(last - first + 1);
  }
  spans.sort((a, b) => a - b);
  const run = (spans[Math.floor(spans.length / 2)] ?? 0) / (y1 - y0 + 1);
  // A file that is solid along its whole edge has a background: cut along alpha, it would be a rectangle.
  if (solid / rim > 0.9) return { wrong: "opaque" };
  return {
    natural: [nw, nh],
    share: sum / 255 / ((x1 - x0 + 1) * (y1 - y0 + 1)),
    stroke: strokeOf(data, cw, ch) / (y1 - y0 + 1),
    gaps: gapsOf(data, cw, ch, x0, x1 + 1),
    run: run || 0.6,
    ink: {
      x: x0 / k,
      y: y0 / k,
      w: (x1 - x0 + 1) / k,
      h: (y1 - y0 + 1) / k,
    },
  };
};

const told = new Set<string>();
const tell = (key: string, text: string) => {
  if (told.has(key)) return;
  told.add(key);
  console.warn(text);
};

const WRONG = {
  missing: (name: string, src: string) =>
    `Logo Board: the logo of ${name} (${src}) could not be read, so its name is cut instead. Put the file in your public folder and pass src={staticFile("logo.svg")}.`,
  opaque: (name: string, src: string) =>
    `Logo Board: the logo of ${name} (${src}) has no transparent background. Cut along its edge it would be a plain rectangle, so its name is cut instead. Export it as SVG or PNG with a transparent background.`,
  empty: (name: string, src: string) =>
    `Logo Board: the logo of ${name} (${src}) is fully transparent, so its name is cut instead.`,
  block: (name: string, src: string) =>
    `Logo Board: the logo of ${name} (${src}) is one solid block, so it is cut as a block and what is drawn inside it is lost. If the mark sits on a tile, export the mark alone on a transparent background.`,
} as const;

type Found = {
  key: string;
  marks: Mark[];
  more: Word | null;
  /** How wide the line above is, in ems. */
  head: number;
  /** How tall the small letters of the typeface are, in ems. */
  xh: number;
};

/** Height of the small letters of a typeface, as a share of its size. */
const smallOf = (family: string, weight: number) => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return 0.5;
  c.font = `${weight} ${RULE}px ${family}`;
  return c.measureText("x").actualBoundingBoxAscent / RULE || 0.5;
};

/** Reads the files and measures the words. No frame leaves before that. */
const useMarks = ({
  logos,
  more,
  line,
  family,
  weight,
}: {
  logos: readonly LogoBoardLogo[];
  more: string;
  line: string;
  family: string;
  weight: number;
}) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const [found, setFound] = useState<Found | null>(null);
  const waiting = useRef<number | null>(null);
  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);
  const key = JSON.stringify([logos, more, line, family, weight]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: key stands for the lists
  useLayoutEffect(() => {
    let live = true;
    waiting.current ??= delayRender("Logo Board is reading its logos");
    const sleep = (ms: number) => new Promise((next) => setTimeout(next, ms));
    const work = async () => {
      const read = await Promise.all(
        logos.map((logo) => (logo.src ? readPicture(logo.src) : null)),
      );
      const build = (): Found => ({
        key,
        marks: logos.map((logo, i) => {
          const picture = read[i];
          if (logo.src && picture && "ink" in picture) {
            // A mark on a tile is cut as the tile. It stays, but not without a word about it.
            if (picture.share > 0.9)
              tell(`block ${logo.src}`, WRONG.block(logo.name, logo.src));
            return {
              kind: "picture",
              src: logo.src,
              shape: picture.ink.w / picture.ink.h,
              heavy: picture.share,
              stroke: picture.stroke,
              gaps: picture.gaps,
              run: picture.run,
              natural: picture.natural,
              ink: picture.ink,
            };
          }
          if (logo.src && picture && "wrong" in picture)
            tell(
              `${picture.wrong} ${logo.src}`,
              WRONG[picture.wrong](logo.name, logo.src),
            );
          return wordOf(logo.name, family, weight);
        }),
        more: more ? wordOf(more, family, Math.min(700, weight + 100)) : null,
        head: line ? ((w) => w.shape * w.high)(wordOf(line, family, 500)) : 0,
        xh: smallOf(family, weight),
      });
      // Every weight that is drawn: the line, the names, the closing remark.
      const weights = [...new Set([500, weight, Math.min(700, weight + 100)])];
      const text = logos.map((logo) => logo.name).join("") + more + line;
      const start = Date.now();
      let shown = false;
      while (live) {
        await Promise.race([
          Promise.all(
            weights.map((w) =>
              document.fonts.load(`${w} 100px ${family}`, text).catch(() => []),
            ),
          ),
          sleep(1000),
        ]);
        if (!live) return;
        const late = Date.now() - start;
        if (weights.every((w) => comes(family, w, text))) {
          return setFound(build());
        }
        if (isRendering && late > 20_000)
          return cancelRender(
            new Error(
              `Logo Board: the typeface ${family} did not arrive. Load it before you use it and check how its name is written.`,
            ),
          );
        // The preview starts with whatever stands in for it and looks again.
        if (!isRendering && late > 1500 && !shown) {
          shown = true;
          setFound(build());
        }
        await sleep(shown ? 500 : 40);
      }
    };
    void work();
    return () => {
      live = false;
      release();
    };
    // eslint-disable-next-line -- `key` stands for everything the board is made of
  }, [key, isRendering, delayRender, release, cancelRender]);
  // The render goes on once the scene with the logos is in place. Any earlier, and it takes an empty frame.
  useLayoutEffect(() => {
    if (found?.key === key) release();
  }, [found, key, release]);
  return found?.key === key ? found : null;
};

/* ------------------------------------------------------------------- layout */

type Layout = {
  size: readonly [number, number];
  /** `unit` is the height of a logo of ordinary make: about that of a capital letter. */
  setting: Setting & { unit: number };
  /** The line above: size of its type and where it stands. 0 without one. */
  head: { type: number; x: number; y: number };
  /** Width of the lines between the cells, and size of the small print in their corners. */
  groove: number;
  label: number;
  /** What the last picture shows: its middle, and how many pixels of the plate lie across it. */
  view: { x: number; y: number; wide: number };
  /** The way the light travels: along the rows, or down them in an upright picture. */
  axis: "x" | "y";
  depth: number;
  /**
   * The lamp: a broad one that slides in over the plate, front edge first. How high it hangs, how far
   * it stays to the side of the plate and behind its own front edge, and where that edge comes to rest.
   */
  lamp: { high: number; lean: number; back: number; end: number };
};

/** How the camera stands at the end: nearly in front of the plate, but not quite. */
const END = { turn: -6, tilt: 11, roll: 0.5 } as const;

/**
 * What of the plate the last picture shows, and what of that is free for the logos. The picture ends
 * inside the plate. Seen at an angle it covers no rectangle of it: more at the far edge, less at the
 * near one. So the plate reaches a little past the widest of it, and the logos keep to the narrowest.
 */
const frame = (W: number, H: number, aspect: number) => {
  const both = [END.roll, -END.roll].flatMap((roll) => {
    const [tl, tr, br, bl] = footprint({ ...END, roll, aspect, wide: 1 });
    return tl && tr && br && bl ? [{ tl, tr, br, bl }] : [];
  });
  const xs = both.flatMap((q) => [q.tl[0], q.tr[0], q.br[0], q.bl[0]]);
  const ys = both.flatMap((q) => [q.tl[1], q.tr[1], q.br[1], q.bl[1]]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  // The camera rolls out a little after it has arrived: the plate leaves room for that as well.
  const rim = 0.025 * Math.sqrt(W * H);
  const wide =
    Math.min((W - rim * 2) / (x1 - x0), (H - rim * 2) / (y1 - y0)) / MARGIN;
  const [x, y] = [
    W / 2 - (wide * (x0 + x1)) / 2,
    H / 2 - (wide * (y0 + y1)) / 2,
  ];
  const left = Math.max(...both.flatMap((q) => [q.tl[0], q.bl[0]]));
  const right = Math.min(...both.flatMap((q) => [q.tr[0], q.br[0]]));
  const top = Math.max(...both.flatMap((q) => [q.tl[1], q.tr[1]]));
  const bottom = Math.min(...both.flatMap((q) => [q.bl[1], q.br[1]]));
  return {
    view: { x, y, wide },
    free: {
      x: x + wide * left,
      y: y + wide * top,
      w: wide * (right - left),
      h: wide * (bottom - top),
    },
  };
};

/** Height of a capital letter, in ems. */
const CAP = 0.74;

/**
 * How large a logo stands, in ems. Word marks are all set in one size. A picture gets the height at
 * which its parts are as tall as the small letters of those words: a logo with a word in it then
 * speaks as loudly as a word mark, and a sign alone is not smaller than a capital.
 */
const pieceOf = (mark: Mark, xh: number): Piece => {
  if (mark.kind === "word")
    return {
      wide: mark.shape * mark.high,
      rise: mark.ascent,
      drop: mark.high - mark.ascent,
    };
  const h = clamp(xh / mark.run, 0.8, 1.35);
  return { wide: mark.shape * h, rise: (h + xh) / 2, drop: (h - xh) / 2 };
};

const arrange = ({
  found,
  aspect,
}: {
  found: Found;
  aspect: number;
}): Layout => {
  const W = Math.round(Math.sqrt(AREA * aspect) / 2) * 2;
  const H = Math.round(W / aspect / 2) * 2;
  const { view, free } = frame(W, H, aspect);
  const mean = Math.sqrt(free.w * free.h);
  const pad = Math.round(0.035 * mean);
  const inner = free.w - pad * 2;
  // The line has a band of its own above the board: as large as it can be in every format, and no
  // larger than it is in a wide one.
  const type = found.head ? Math.min(mean * 0.036, inner / found.head) : 0;
  const band = Math.round(type * 2);
  const setting = set({
    pieces: [...found.marks, ...(found.more ? [found.more] : [])].map((mark) =>
      pieceOf(mark, found.xh),
    ),
    field: {
      x: free.x + pad,
      y: free.y + pad + band,
      w: inner,
      h: free.h - pad * 2 - band,
    },
    aspect,
    small: found.xh,
  });
  const unit = setting.em * CAP;
  const { block, cells } = setting;
  const cell = cells[0] ?? block;
  const axis = aspect < 0.8 ? "y" : "x";
  // The lamp hangs low, so that its front edge is a place on the plate and not a mood: ahead of it the
  // light comes in flat and a stem stays in the shadow of its own edge, under it the light comes from above.
  const last = axis === "x" ? block.x + block.w : block.y + block.h;
  const high = unit * LAMP;
  return {
    size: [W, H],
    setting: { ...setting, unit },
    head: { type, x: block.x, y: block.y - band + (band - type * 1.2) * 0.4 },
    groove: Math.max(3, Math.round(Math.min(cell.w, cell.h) * 0.012)),
    label: Math.min(cell.h, cell.w * 0.6) * 0.05,
    view,
    axis,
    depth: unit * DEPTH,
    // It runs on past the last cell, until the light is as even there as at the first. It never stands
    // right over a cut: the shadow of two of its edges stays on the floor.
    lamp: {
      high,
      lean: high * LEAN[0],
      back: high * LEAN[1],
      end: last + high * 1.6,
    },
  };
};

/* ----------------------------------------------------------------- schedule */

/** Seconds on the scene's own clock. */
const CUE = {
  /** The camera has travelled with the light and starts to stand back. */
  along: 2.1,
  /** All logos are in the picture, and all of them sharp. */
  all: 3.5,
  /** The lamp has passed the last logo. */
  lit: 3.75,
};

/** Where the camera stands at the first cut: degrees to the left of it, and degrees the plate leans back. */
const START = [-19, 33] as const;

type PointShot = Shot & {
  on: readonly [number, number];
  wide: number;
  hold: number;
};

const direct = (layout: Layout, aspect: number): Omit<PointShot, "at">[] => {
  const {
    setting: { boxes, cells, block, unit },
    axis,
    view,
  } = layout;
  const first = boxes[0] ?? block;
  const row = cells[0] ?? block;
  const all = view.wide;
  const close = Math.min(Math.max(2.3 * unit * aspect, 3.2 * unit), all * 0.5);
  const half = mix(close, all, 0.46);
  const on = (x: number, y: number) => [x, y] as const;
  const lit = lampOver({
    size: layout.size,
    aspect,
    wide: all,
    at: [block.x + block.w / 2, block.y + block.h / 2],
  });
  return [
    // Low and close at the first cut, from the side the light comes from: its far wall is in view.
    {
      on: on(
        first.x + Math.min(first.w * 0.3, unit * 1.05),
        first.y + first.h * 0.5,
      ),
      wide: close,
      turn: START[0],
      tilt: START[1],
      roll: 2,
      sharp: 0.84,
      blur: 0.42,
      hold: 0.2,
    },
    // It travels with the light, along the first row or down the first logos, and rises.
    {
      on:
        axis === "x"
          ? on(
              Math.min(block.x + block.w * 0.62, view.x + all / 2 - half * 0.4),
              Math.min(
                row.y + row.h * 0.5 + half * 0.1,
                block.y + block.h * 0.5,
              ),
            )
          : on(block.x + block.w * 0.5, block.y + block.h * 0.42),
      wide: half,
      turn: -14,
      tilt: 25,
      roll: 1.1,
      sharp: 0.8,
      blur: 0.7,
      hold: 0,
    },
    // All of them, and nothing but the plate: the picture ends inside it, still at a slight angle,
    // and with the sharp plane laid flat on the plate.
    // Camera Move hangs its lamp up and to the left of what a shot is on. So this one is on the place
    // that puts the lamp over the middle of the board, and looks at the middle of the picture all the
    // same: no row of the board is duller than another.
    {
      on: lit,
      shift: [lit[0] - view.x, lit[1] - view.y],
      wide: all,
      ...END,
      sharp: 1,
      blur: 0,
      hold: 0,
    },
  ];
};

/**
 * How far the front edge of the lamp has come at second `t` of the scene. While the camera travels, the
 * lamp travels with it, a little behind the place the camera looks at: on that side of the picture the
 * cuts are full of light, in the middle they are filling, ahead they are dark. Then the lamp runs on
 * and comes to rest past the last logo.
 */
const tipAt = (t: number, looks: (s: number) => number, { lamp }: Layout) => {
  const along = (s: number) =>
    looks(s) - lamp.high * mix(2.1, 0.9, smooth(clamp(s / 0.9)));
  if (t <= CUE.along) return Math.min(along(Math.max(0, t)), lamp.end);
  const from = Math.min(along(CUE.along), lamp.end);
  const span = CUE.lit - CUE.along;
  const way = lamp.end - from;
  // It leaves at the pace it had, as far as that does not carry it past its end.
  const pace = clamp(
    (from - along(CUE.along - 0.1)) / 0.1,
    0,
    (2.5 * way) / span,
  );
  const u = clamp((t - CUE.along) / span);
  const [u2, u3] = [u * u, u * u * u];
  return from + (u3 - 2 * u2 + u) * pace * span + (-2 * u3 + 3 * u2) * way;
};

/* --------------------------------------------------------------------- look */

const LOOK = {
  dark: {
    room: "#030303",
    plate: "#191817",
    floor: "#F6F3EC",
    // The floor of a cut is pale. Ahead of the lamp, the shadow of its edge on it is deep. Under the
    // lamp, which is broad, that shadow is half filled: a band of that tone along two sides of every
    // stroke, far paler than the plate, is what tells a cut from a print when the picture is small.
    pit: ["#4d4943", "#857f74"],
    wall: ["#33302c", "#cfc9be"],
    // The edge of the plate that faces the lamp, on the far side of a cut, catches the light.
    edge: [1, [255, 246, 232, 0.42]],
    ink: "#96918a",
    quiet: "#6a6761",
    line: "rgba(250,248,243,.08)",
    grain: [255, 0.06],
    dim: 0.14,
    light: 1,
  },
  light: {
    room: "#B3B2B0",
    plate: "#F4F3F0",
    floor: "#6b6862",
    pit: ["#0c0c0b", "#0c0c0b"],
    wall: ["#3a3835", "#ffffff"],
    // On a pale plate it is the other edge that shows, the one that turns away.
    edge: [-1, [0, 0, 0, 0.3]],
    ink: "#4f4c47",
    quiet: "#8C8982",
    line: "rgba(20,19,18,.11)",
    grain: [0, 0.05],
    dim: 0.3,
    light: 1,
  },
} as const;

type Look = (typeof LOOK)[SceneTheme];

const hex = (c: string) =>
  [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
const blend = (a: string, b: string, k: number) => {
  const [x, y] = [hex(a), hex(b)];
  return `rgb(${x.map((v, i) => Math.round(mix(v, y[i] ?? v, k))).join(",")})`;
};

/** Brushed metal: fine streaks along the plate. The same picture every time. */
const brushed = (tone: number, strength: number) => {
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [768, 256];
  const c = canvas.getContext("2d");
  if (!c) return "";
  let seed = 7;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let v = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
  for (let y = 0; y < canvas.height; y++) {
    let x = -random() * 300;
    while (x < canvas.width) {
      const length = 50 + random() * 330;
      // Not every line carries a streak, and some are two lines thick: lines of one pixel, one under
      // the other, read as a screen and not as metal.
      const thick = random() < 0.35 ? 2 : 1;
      const there = random() < 0.62;
      c.fillStyle = `rgba(${tone},${tone},${tone},${((random() ** 2 * strength) / (thick === 2 ? 1.5 : 1)).toFixed(4)})`;
      if (there) c.fillRect(x, y, length, thick);
      x += length;
    }
  }
  return canvas.toDataURL("image/png");
};

/* -------------------------------------------------------------------- light */

type Rig = {
  /** How far the end of the lamp has come. */
  tip: number;
  pose: Pose;
  layout: Layout;
};

/** What the light and the lens do at one point of the plate. */
const lightAt = (
  x: number,
  y: number,
  { tip, pose, layout }: Rig,
  depth = layout.depth,
) => {
  const { lamp, axis, setting } = layout;
  const along = axis === "x" ? x : y;
  // What lights this point most steeply is the front edge of the lamp, as long as that has not come
  // this far. Once it has, the light still does not fall straight down: it comes from the side and
  // from where the lamp came, and a cut keeps a short shadow under the two edges it comes over.
  const ahead = Math.max(lamp.back, along - tip);
  const beside = lamp.lean;
  const k = depth / lamp.high;
  let reach = axis === "x" ? [ahead * k, beside * k] : [beside * k, ahead * k];
  const most = setting.unit * 0.4;
  const long = Math.hypot(reach[0] ?? 0, reach[1] ?? 0);
  if (long > most) reach = reach.map((v) => (v * most) / long);
  // The floor of a cut lies deeper than the plate: seen from the lens it is shifted towards the lens.
  const [ex, ey, ez] = pose.eye;
  let shift = [
    ((ex - x) * depth) / (ez + depth),
    ((ey - y) * depth) / (ez + depth),
  ];
  const far = Math.hypot(shift[0] ?? 0, shift[1] ?? 0);
  if (far > depth * 2.4) shift = shift.map((v) => (v * depth * 2.4) / far);
  // The wall in view is the one across from the lens. It is lit when it faces the lamp.
  const ray = Math.hypot(ahead, beside, lamp.high) || 1;
  const from = axis === "x" ? [ahead, beside] : [beside, ahead];
  const facing = (side: number, part: number) =>
    clamp((Math.sign(side) * -part * 1.5) / ray);
  // How much of the lamp hangs over this point: all of it far behind its front edge, half under it.
  const over = (tip - along) / lamp.high;
  return {
    fill: 0.5 * (1 + over / Math.sqrt(1 + over * over)),
    reach: reach as [number, number],
    shift: shift as [number, number],
    walls: [
      facing(shift[0] ?? 0, from[0] ?? 0),
      facing(shift[1] ?? 0, from[1] ?? 0),
    ] as const,
  };
};

type Lit = ReturnType<typeof lightAt>;

/** Paints whatever is there in one colour. */
const Tint = ({
  from,
  to,
  colour,
}: {
  from: string;
  to: string;
  colour: string | readonly number[];
}) => {
  const [r = 0, g = 0, b = 0, a = 1] =
    typeof colour === "string"
      ? colour.startsWith("#")
        ? hex(colour)
        : (colour.match(/[\d.]+/g) ?? []).map(Number)
      : colour;
  return (
    <feColorMatrix
      in={from}
      result={to}
      type="matrix"
      values={`0 0 0 0 ${px(r / 255)} 0 0 0 0 ${px(g / 255)} 0 0 0 0 ${px(b / 255)} 0 0 0 ${a} 0`}
    />
  );
};

/**
 * One cut, as a filter on whatever shape it is given. The shape is the opening in the plate.
 * Its floor is the same shape, seen a little shifted; what the shift uncovers is wall.
 * A point of the floor is lit when the whole way from it to the lamp runs inside the opening.
 * Every step costs the preview time, so there are as few as it takes: while it plays, the wall at the
 * side has the tone of the one at the top, and the line along the edge is left out.
 */
const Cut = ({
  id,
  area,
  lit,
  look,
  unit,
  depth,
  fine,
}: {
  id: string;
  area: Box;
  lit: Lit;
  look: Look;
  unit: number;
  depth: number;
  fine: boolean;
}) => {
  const [rx, ry] = lit.reach;
  const [vx, vy] = lit.shift;
  const long = Math.hypot(rx, ry);
  const [side, line] = look.edge;
  const edge = unit * 0.0105 * clamp(long / (unit * 0.035)) * side;
  const [ux, uy] = long > 0.01 ? [rx / long, ry / long] : [0, 0];
  // The lamp is broad, so the shadow of an edge has no hard end: it thins out over the floor, along the
  // way the light falls. The light is pushed that far past the other end of the cut, where it ends
  // at the wall and not in a haze.
  const soft = unit * 0.004 + Math.min(long, depth) * 0.16;
  const push = Math.min(long, soft * 1.5);
  const [tx, ty] = [rx - ux * push, ry - uy * push];
  const aside = fine && Math.abs(vx) > 0.3;
  const edged = fine && Math.abs(edge) > 0.3;
  return (
    <filter
      id={id}
      filterUnits="userSpaceOnUse"
      x={px(area.x)}
      y={px(area.y)}
      width={px(area.w)}
      height={px(area.h)}
      colorInterpolationFilters="sRGB"
    >
      {/* A logo in two tones is one shape: whatever is more than faintly there is cut. */}
      <feComponentTransfer in="SourceAlpha" result="open">
        <feFuncA type="linear" slope="4" intercept="-0.8" />
      </feComponentTransfer>
      {/* Lit is what has the opening all the way back to where the light comes over the edge. */}
      <feMorphology
        in="open"
        operator="erode"
        radius={`${px(Math.abs(tx) / 2)} ${px(Math.abs(ty) / 2)}`}
        result="thin"
      />
      {/* The floor lies where the lens sees it, and the light on it with it. */}
      <feOffset
        in="thin"
        dx={px(rx - tx / 2 + vx)}
        dy={px(ry - ty / 2 + vy)}
        result="clear"
      />
      <feGaussianBlur
        in="clear"
        stdDeviation={`${px(soft * Math.abs(ux) + 0.4)} ${px(soft * Math.abs(uy) + 0.4)}`}
        result="soft"
      />
      <feOffset in="open" dx={px(vx)} dy={px(vy)} result="deep" />
      <feComposite in="deep" in2="open" operator="in" result="floor" />
      <feComposite in="soft" in2="floor" operator="in" result="bright" />
      <Tint
        from="open"
        to="wallY"
        colour={blend(look.wall[0], look.wall[1], lit.walls[1])}
      />
      <Tint
        from="floor"
        to="pit"
        colour={blend(look.pit[0], look.pit[1], lit.fill)}
      />
      <Tint from="bright" to="lit" colour={look.floor} />
      {aside ? (
        <>
          <feOffset in="open" dx={px(vx)} dy="0" result="moved" />
          <feComposite in="open" in2="moved" operator="out" result="bare" />
          <Tint
            from="bare"
            to="wallX"
            colour={blend(look.wall[0], look.wall[1], lit.walls[0])}
          />
        </>
      ) : null}
      {edged ? (
        <>
          <feOffset
            in="open"
            dx={px(ux * edge)}
            dy={px(uy * edge)}
            result="past"
          />
          <feComposite in="past" in2="open" operator="out" result="brim" />
          <Tint from="brim" to="edge" colour={line} />
        </>
      ) : null}
      <feMerge>
        {edged ? <feMergeNode in="edge" /> : null}
        <feMergeNode in="wallY" />
        <feMergeNode in="pit" />
        <feMergeNode in="lit" />
        {aside ? <feMergeNode in="wallX" /> : null}
      </feMerge>
    </filter>
  );
};

/** Room around a logo for the edges of its cut. */
const ROOM = 8;

const Shape = ({
  mark,
  box,
  family,
}: {
  mark: Mark;
  box: Box;
  family: string;
}) => {
  if (mark.kind === "word") {
    const type = box.h / mark.high;
    return (
      <svg
        aria-hidden
        width={px(box.w)}
        height={px(box.h)}
        style={{ display: "block", overflow: "visible" }}
      >
        <text
          x={px(mark.left * type)}
          y={px(mark.ascent * type)}
          fill="#fff"
          style={{
            fontFamily: family,
            fontWeight: mark.weight,
            fontSize: px(type),
            letterSpacing: `${px(TRACKING * type)}px`,
            fontKerning: "normal",
          }}
        >
          {mark.text}
        </text>
      </svg>
    );
  }
  const k = box.w / mark.ink.w;
  return (
    <div
      style={{
        position: "relative",
        width: px(box.w),
        height: px(box.h),
        overflow: "hidden",
      }}
    >
      <Img
        src={mark.src}
        crossOrigin="anonymous"
        alt=""
        style={{
          position: "absolute",
          left: px(-mark.ink.x * k),
          top: px(-mark.ink.y * k),
          width: px(mark.natural[0] * k),
          height: px(mark.natural[1] * k),
          maxWidth: "none",
        }}
      />
    </div>
  );
};

/** One logo, cut. A wide one is cut in pieces side by side, so the light can be further along at its left end than at its right. */
const Logo = ({
  id,
  mark,
  box,
  rig,
  look,
  family,
  fine,
}: {
  id: string;
  mark: Mark;
  box: Box;
  rig: Rig;
  look: Look;
  family: string;
  fine: boolean;
}) => {
  const { unit } = rig.layout.setting;
  const depth = Math.min(rig.layout.depth, box.h * mark.stroke * DEEP);
  // Every piece is a filter of its own, and those are what the preview pays for: while it plays,
  // a logo is one piece, in a render and in a paused preview a wide one is up to four.
  // It is cut where nothing of it lies, between its letters or its parts: a cut through a stroke would
  // show, as the light is a step further on one side of it.
  const wanted = fine ? clamp(Math.round(box.w / (unit * 1.7)), 1, 4) : 1;
  const cuts = Array.from({ length: wanted - 1 }, (_, i) => {
    const ideal = (i + 1) / wanted;
    const near = mark.gaps.reduce(
      (best, g) => (Math.abs(g - ideal) < Math.abs(best - ideal) ? g : best),
      -1,
    );
    return Math.abs(near - ideal) < 0.4 / wanted ? near : -1;
  }).filter((g, i, all) => g >= 0 && all.indexOf(g) === i);
  const count = cuts.length + 1;
  const [W, H] = [box.w + ROOM * 2, box.h + ROOM * 2];
  const pieces = Array.from({ length: count }, (_, i) => {
    const from = i === 0 ? 0 : ROOM + box.w * (cuts[i - 1] ?? 0);
    const to = i === count - 1 ? W : ROOM + box.w * (cuts[i] ?? 1);
    const lit = lightAt(
      box.x - ROOM + (from + to) / 2,
      box.y + box.h / 2,
      rig,
      depth,
    );
    // The filter needs what lies towards the lamp and towards the lens of this piece.
    const more = Math.max(Math.abs(lit.reach[0]), Math.abs(lit.shift[0])) + 6;
    const left = Math.max(0, from - more);
    return {
      key: `${id}-${i}`,
      from,
      to,
      lit,
      area: { x: left, y: 0, w: Math.min(W, to + more) - left, h: H },
    };
  });
  return (
    <div
      style={{
        position: "absolute",
        left: px(box.x - ROOM),
        top: px(box.y - ROOM),
        width: px(W),
        height: px(H),
      }}
    >
      <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          {pieces.map((piece) => (
            <Cut
              key={piece.key}
              id={piece.key}
              area={piece.area}
              lit={piece.lit}
              look={look}
              unit={unit}
              depth={depth}
              fine={fine}
            />
          ))}
        </defs>
      </svg>
      {pieces.map((piece) => (
        <div
          key={piece.key}
          style={{
            position: "absolute",
            inset: 0,
            clipPath: `inset(0px ${px(W - piece.to)}px 0px ${px(piece.from)}px)`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              filter: `url(#${piece.key})`,
            }}
          >
            <div style={{ position: "absolute", left: ROOM, top: ROOM }}>
              <Shape mark={mark} box={box} family={family} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

const stops = (f: (k: number) => number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps;
    return `rgba(0,0,0,${clamp(1 - f(k)).toFixed(4)}) ${(k * 100).toFixed(2)}%`;
  }).join(", ");

/**
 * How bright the plate is: the light of a long lamp that ends at `tip`. Past its end the light falls off,
 * the further the flatter. Across, it is even: no row is duller than another. One dark veil over
 * everything on the plate, the print as well as the cuts.
 */
const shade = ({ tip, layout }: Rig, look: Look): CSSProperties => {
  const {
    size: [W, H],
    lamp,
    axis,
  } = layout;
  const long = axis === "x" ? W : H;
  // What a broad lamp gives a point of the plate: all of it under the lamp, half of it under its front
  // edge, and less and less ahead of that.
  const along = (k: number) => {
    const z = (tip - k * long) / lamp.high;
    const part = 0.5 * (1 + z / Math.sqrt(1 + z * z));
    return (look.dim + (1 - look.dim) * part) ** 0.42;
  };
  const a = axis === "x" ? "right" : "bottom";
  return {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    background: `linear-gradient(to ${a}, ${stops(along, 48)})`,
  };
};

/* ------------------------------------------------------------------- pieces */

const Line = ({
  line,
  highlight,
  accent,
}: {
  line: string;
  highlight: string;
  accent: string;
}) => {
  const at = highlight
    ? line.toLowerCase().indexOf(highlight.toLowerCase())
    : -1;
  if (at < 0) return <>{line}</>;
  return (
    <>
      {line.slice(0, at)}
      <span style={{ color: accent }}>
        {line.slice(at, at + highlight.length)}
      </span>
      {line.slice(at + highlight.length)}
    </>
  );
};

/**
 * A line between two cells: the same cut as a logo, as deep as it is wide, so narrow that the light
 * of the lamp does not reach its floor. What shows is the shadow in it and the wall across from the lens.
 */
const groove = (lit: Lit, across: 0 | 1, wide: number, look: Look) => {
  const wall = Math.min(wide, Math.abs(lit.shift[across]));
  const bright = clamp(wide - wall - Math.abs(lit.reach[across]), 0, wide);
  const tones = {
    wall: blend(look.wall[0], look.wall[1], lit.walls[across]),
    floor: blend(look.pit[0], look.pit[1], lit.fill),
    bright: look.floor,
  };
  // From the near edge to the far one: the wall where the floor has moved away from it, the floor in
  // shadow, and the floor in the light at the end the light falls towards.
  const floor: [keyof typeof tones, number][] =
    lit.reach[across] >= 0
      ? [
          ["floor", wide - wall - bright],
          ["bright", bright],
        ]
      : [
          ["bright", bright],
          ["floor", wide - wall - bright],
        ];
  const parts: [keyof typeof tones, number][] =
    lit.shift[across] >= 0
      ? [["wall", wall], ...floor]
      : [...floor, ["wall", wall]];
  let at = 0;
  const stops = parts
    .filter(([, size]) => size > 0.01)
    .map(([tone, size]) => {
      const from = at;
      at += size;
      return `${tones[tone]} ${px(from)}px ${px(at)}px`;
    });
  return `linear-gradient(to ${across ? "bottom" : "right"}, ${stops.join(", ")})`;
};

/** The lines of the board, one piece along every edge of every cell: the light is further on at one than at the next. */
const Board = ({
  layout,
  rig,
  look,
}: {
  layout: Layout;
  rig: Rig;
  look: Look;
}) => {
  const {
    setting: { cols, rows, block },
    groove: wide,
  } = layout;
  const [w, h] = [block.w / cols, block.h / rows];
  const half = wide / 2;
  const lines: { key: string; across: 0 | 1; box: Box }[] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c < cols; c++)
      lines.push({
        key: `h${r}-${c}`,
        across: 1,
        box: {
          x: block.x + c * w - half,
          y: block.y + r * h - half,
          w: w + wide,
          h: wide,
        },
      });
  for (let c = 0; c <= cols; c++)
    for (let r = 0; r < rows; r++)
      lines.push({
        key: `v${c}-${r}`,
        across: 0,
        box: {
          x: block.x + c * w - half,
          y: block.y + r * h + half,
          w: wide,
          h: h - wide,
        },
      });
  return (
    <>
      {lines.map(({ key, across, box }) => (
        <div
          key={key}
          style={{
            position: "absolute",
            left: px(box.x),
            top: px(box.y),
            width: px(box.w),
            height: px(box.h),
            // A line is quieter than a logo.
            opacity: 0.7,
            background: groove(
              lightAt(box.x + box.w / 2, box.y + box.h / 2, rig, wide),
              across,
              wide,
              look,
            ),
          }}
        />
      ))}
    </>
  );
};

const Plate = ({
  layout,
  found,
  logos,
  line,
  highlight,
  accent,
  look,
  rig,
  family,
  grain,
  id,
  fine,
}: {
  layout: Layout;
  found: Found;
  logos: readonly LogoBoardLogo[];
  line: string;
  highlight: string;
  accent: string;
  look: Look;
  rig: Rig;
  family: string;
  grain: string;
  id: string;
  fine: boolean;
}) => {
  const {
    size: [W, H],
    setting: { boxes, cells },
    head,
    label,
  } = layout;
  const notes = logos.some((logo) => logo.note);
  const marks: Mark[] = [...found.marks, ...(found.more ? [found.more] : [])];
  return (
    <div
      style={{
        position: "relative",
        width: W,
        height: H,
        overflow: "hidden",
        background: look.plate,
        fontFamily: family,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: grain ? `url(${grain})` : undefined,
          backgroundSize: "1536px 256px",
        }}
      />
      {/* Printed on the plate, not cut into it. */}
      {line ? (
        <div
          style={{
            position: "absolute",
            left: px(head.x),
            top: px(head.y),
            fontSize: px(head.type),
            lineHeight: 1.2,
            fontWeight: 500,
            letterSpacing: `${TRACKING}em`,
            color: look.ink,
            whiteSpace: "nowrap",
          }}
        >
          <Line line={line} highlight={highlight} accent={accent} />
        </div>
      ) : null}
      <Board layout={layout} rig={rig} look={look} />
      {notes
        ? logos.map((logo, i) => {
            const cell = cells[i];
            if (!cell) return null;
            return (
              <div
                key={`${i}-${logo.name}`}
                style={{
                  position: "absolute",
                  left: px(cell.x + label * 1.5),
                  top: px(cell.y + label * 1.5),
                  display: "flex",
                  gap: px(label * 1.2),
                  fontFamily: monoStack(),
                  fontSize: px(label),
                  lineHeight: 1,
                  letterSpacing: ".02em",
                  color: look.quiet,
                  whiteSpace: "nowrap",
                }}
              >
                <span>{String(i + 1).padStart(2, "0")}</span>
                {logo.note ? <span>{logo.note}</span> : null}
              </div>
            );
          })
        : null}
      {marks.map((mark, i) => {
        const box = boxes[i];
        return box ? (
          <Logo
            key={i}
            id={`${id}-${i}`}
            mark={mark}
            box={box}
            rig={rig}
            look={look}
            family={family}
            fine={fine}
          />
        ) : null;
      })}
      <div style={shade(rig, look)} />
    </div>
  );
};

/* ---------------------------------------------------------------- the scene */

export function LogoBoard({
  logos: given,
  line: givenLine,
  highlight: givenHighlight,
  more: givenMore,
  accent = SCENE_ACCENT,
  theme = "dark",
  fontFamily,
  fontWeight = 600,
  delay = 0,
  speed = 1,
  samples = 128,
}: LogoBoardProps) {
  const { width, height } = useSceneConfig();
  const { isRendering } = useRemotionEnvironment();
  const toFrames = useCompositionFrames();
  // The scene has a length. Held longer than that, its last picture stands.
  const held = Math.min(
    toFrames(useSceneFrame()),
    toFrames(delay + (LOGO_BOARD_SECONDS * SCENE_FPS) / speed),
  );
  const frame = useSceneFrameCount()(held);
  // The sample speaks for the sample only: your logos never stand under its line or its figure.
  const sample = given === undefined;
  const logos = given ?? logoBoardSample.logos;
  const line = givenLine ?? (sample ? logoBoardSample.line : "");
  const highlight = givenHighlight ?? (sample ? logoBoardSample.highlight : "");
  const more = givenMore ?? (sample ? logoBoardSample.more : "");
  const own = fontFamily || SCENE_FONT;
  useSceneFont(own);
  useSceneMono();
  const family = familyOf(own);
  const look = LOOK[theme === "light" ? "light" : "dark"];
  const id = `cut${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const found = useMarks({ logos, more, line, family, weight: fontWeight });
  const aspect = width / height;
  const layout = useMemo(
    () => (found ? arrange({ found, aspect }) : null),
    [found, aspect],
  );
  const film = useMemo(() => {
    if (!layout) return null;
    const when = (s: number) => delay / SCENE_FPS + s / speed;
    const [start, along, all] = direct(layout, aspect);
    if (!start || !along || !all) return null;
    const shots: PointShot[] = [
      ...(delay > 0 ? [{ ...start, at: 0 }] : []),
      { ...start, at: when(0) },
      { ...along, at: when(CUE.along) },
      { ...all, at: when(CUE.all) },
      // Camera Move rolls out after its last shot. With the same shot once more, long after the scene
      // is over, it does not start to within the scene, and past its end the scene stands anyway.
      { ...all, at: when(CUE.all) + 12 },
    ];
    const pose = follow({ size: layout.size, aspect, shots });
    const axis = layout.axis === "x" ? 0 : 1;
    // Where the camera looks at a second of the scene's own clock.
    const looks = (s: number) => pose(when(s)).aim[axis];
    return { shots, pose, looks };
  }, [layout, aspect, delay, speed]);
  const grain = useMemo(
    () => brushed(look.grain[0], look.grain[1]),
    [look.grain],
  );
  // A paused preview has time: it shows the cuts the way the render will, as Camera Move does with its own detail.
  const [paused, setPaused] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new frame starts the clock again
  useEffect(() => {
    setPaused(false);
    if (isRendering) return;
    const timer = setTimeout(() => setPaused(true), 250);
    return () => clearTimeout(timer);
  }, [frame, isRendering]);

  if (!found || !layout || !film)
    return <AbsoluteFill style={{ background: look.room }} />;

  const t = (Math.max(0, frame - delay) * speed) / SCENE_FPS;
  const pose = film.pose(frame / SCENE_FPS);
  const rig: Rig = { tip: tipAt(t, film.looks, layout), pose, layout };
  return (
    <AbsoluteFill style={{ background: look.room }}>
      <Freeze frame={held}>
        <CameraMove
          size={layout.size}
          radius={26}
          room={look.room}
          lightsOn={0}
          // The first cut passes close to the lens. A shorter shutter keeps its edges readable.
          shutter={0.35}
          samples={isRendering ? samples : undefined}
          shots={film.shots.map((shot) => ({ ...shot, light: look.light }))}
        >
          <Plate
            layout={layout}
            found={found}
            logos={logos}
            line={line}
            highlight={highlight}
            accent={accent}
            look={look}
            rig={rig}
            family={family}
            grain={grain}
            id={id}
            fine={isRendering || paused}
          />
        </CameraMove>
      </Freeze>
    </AbsoluteFill>
  );
}
