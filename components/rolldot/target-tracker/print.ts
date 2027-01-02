import type { Plan } from "./action";
import type { Look, Page, V3 } from "./film";

const pen = (canvas: HTMLCanvasElement) => {
  const c = canvas.getContext("2d");
  if (!c) throw new Error("This browser has no canvas to print on.");
  return c;
};

/** Any opaque CSS color in linear light, or null where the browser does not know it. */
export function linear(color: string): V3 | null {
  const c = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  if (!c || !CSS.supports("color", color)) return null;
  c.canvas.width = c.canvas.height = 1;
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data;
  if (!a) return null;
  return [r, g, b].map((byte) => {
    const v = byte / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as V3;
}

const bright = ([r, g, b]: V3) => 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
const apart = (a: V3, b: V3) =>
  Math.max(bright(a), bright(b)) / Math.min(bright(a), bright(b));
const WHITE: V3 = [0.95, 0.95, 0.95];
const BLACK: V3 = [0.012, 0.011, 0.01];

/** The print keeps its color on the liquid as long as it can be read there. Else it turns dark or white. */
export function inkOn(ink: V3, liquid: V3): Look["inkWet"] {
  if (apart(ink, liquid) >= 2.3) return ink;
  return apart(WHITE, liquid) > apart(BLACK, liquid) ? WHITE : BLACK;
}

type Title = {
  /** What is measured, and the goal in full and short. */
  title: string;
  goals: [string, string];
};
type Reading = { percent: string; rest: string };

/** Breaks a title in two and ends it with dots where it still does not fit. */
function linesOf(
  text: string,
  width: number,
  most: number,
  measure: (t: string) => number,
) {
  const lines: string[] = [];
  let left = text.trim();
  while (left && lines.length < most) {
    if (measure(left) <= width) {
      lines.push(left);
      return lines;
    }
    const letters = Array.from(left);
    const last = lines.length === most - 1;
    let n = letters.length;
    while (
      n > 1 &&
      measure(letters.slice(0, n).join("") + (last ? "…" : "")) > width
    )
      n--;
    let cut = letters.slice(0, n).join("");
    if (last) lines.push(`${cut.trimEnd()}…`);
    else {
      const space = cut.lastIndexOf(" ");
      if (space > 0) cut = cut.slice(0, space);
      lines.push(cut.trimEnd());
      left = left.slice(cut.length).trim();
    }
  }
  return lines;
}

/** What stands above the line: the title on the left, the goal on the right. */
export function labelPage(
  plan: Plan,
  words: Title,
  family: string,
  density: number,
): Page {
  const canvas = document.createElement("canvas");
  const [low, high] = [plan.line, plan.top];
  canvas.width = Math.ceil(2 * plan.arc * density);
  canvas.height = Math.ceil((high - low) * density);
  const c = pen(canvas);
  c.fillStyle = "#fff";
  const set = (size: number) => {
    c.font = `600 ${size * density}px ${family}`;
    c.letterSpacing = `${-0.018 * size * density}px`;
  };
  const wide = (text: string, size: number) => {
    set(size);
    return c.measureText(text).width / density;
  };
  const room = 2 * plan.arc;
  const [foot, { small }] = [0.062, plan];
  const goal =
    wide(words.goals[0], small) < room * 0.52 ? words.goals[0] : words.goals[1];
  const goalSize = Math.min(small, (small * room * 0.6) / wide(goal, small));
  const write = (text: string, x: number, y: number) =>
    c.fillText(text, x * density, canvas.height - y * density);
  set(goalSize);
  c.textAlign = "right";
  write(goal, room, foot);
  const free = room - wide(goal, goalSize) - 0.12;
  let size = small;
  const one = wide(words.title, small);
  if (one > free) size = Math.max(small * 0.78, (small * free) / one);
  let lines = [words.title];
  if (wide(words.title, size) > free) {
    size = small * 0.72;
    lines = linesOf(words.title, free, 2, (t) => wide(t, size));
  }
  set(size);
  c.textAlign = "left";
  lines.forEach((text, i) => {
    write(
      text,
      0,
      foot -
        (lines.length > 1 ? 0.022 : 0) +
        (lines.length - 1 - i) * size * 1.04,
    );
  });
  return { canvas, low, high, density };
}

/** A line up to its last digit, and the words after it. */
const split = (text: string) => {
  const head = text.match(/^.*\d[KMBT]?/)?.[0] ?? "";
  return [head, text.slice(head.length)];
};

/** What stands below the line: the percentage, and what is left. */
export function numberPage(
  plan: Plan,
  words: Reading,
  /** The widest percentage and rest of the whole scene, so that the size never jumps. */
  widest: Reading,
  /** What it says in the end. While the amount runs, the words after it already stand where they stay. */
  last: Reading,
  family: string,
  density: number,
): Page {
  const canvas = document.createElement("canvas");
  const low = plan.base - plan.rest * 1.75;
  const high = plan.base + plan.big * 0.86;
  canvas.width = Math.ceil(2 * plan.arc * density);
  canvas.height = Math.ceil((high - low) * density);
  const c = pen(canvas);
  c.fillStyle = "#fff";
  const put = (
    text: string,
    wide: string,
    end: string,
    size: number,
    weight: number,
    tight: number,
    y: number,
  ) => {
    const set = (s: number) => {
      c.font = `${weight} ${s * density}px ${family}`;
      c.letterSpacing = `${-tight * s * density}px`;
    };
    set(size);
    const room = canvas.width * 0.985;
    let s = size * Math.min(1, room / Math.max(1, c.measureText(wide).width));
    set(s);
    // Some typefaces let their figures hang below the line. They move up, and get smaller if they stand too tall.
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } =
      c.measureText("0123456789");
    const fits = Math.min(1, (0.77 * size * density) / (up + down));
    const lift = Math.max(0, down - 0.04 * s * density) * fits;
    s *= fits;
    set(s);
    const long = (t: string) => c.measureText(t).width;
    const centered = (t: string) =>
      (canvas.width - long(t) - tight * s * density) / 2;
    const [[head, tail], [endHead, endTail]] = [split(text), split(end)];
    const x =
      tail === endTail
        ? centered(end) + long(endHead) - long(head)
        : centered(text);
    c.fillText(
      text,
      Math.max(x, (canvas.width - room) / 2),
      canvas.height - (y - low) * density - lift,
    );
  };
  put(
    words.percent,
    widest.percent,
    last.percent,
    plan.big,
    700,
    0.035,
    plan.base,
  );
  put(
    words.rest,
    widest.rest,
    last.rest,
    plan.rest,
    600,
    0.022,
    plan.base - plan.rest * 1.3,
  );
  return { canvas, low, high, density };
}
