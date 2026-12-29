import { SCENE_FPS } from "@/lib/rolldot/frame-rate";

/**
 * The numbers behind Metric Tape: how a figure is read and written, which divisions the tape gets,
 * and where the tape is at a given time.
 */

/** What you see without a `value`. Write your own before you publish. */
export const metricTapeSample = {
  value: "4.2",
  suffix: "×",
  label: "faster time to first reply",
  from: "1.0",
  note: "From 3 h 40 min to 52 min. Median of 1,204 teams, Q3 2026.",
} as const;

export type Figure = {
  number: number;
  /** Digits after the point, as typed. */
  decimals: number;
  /** What separates thousands, as typed. Empty for none. */
  group: string;
  /** The decimal mark, as typed. */
  point: string;
};

/**
 * Reads "1,204,551", "99.99", "1.204.551", "99,99" or a plain number.
 * A number has no typed form: it is written with commas between thousands.
 */
export const readFigure = (value: number | string): Figure => {
  if (typeof value === "number") {
    const text = String(Number.isFinite(value) ? value : 0);
    const decimals =
      text.includes(".") && !text.includes("e")
        ? text.length - text.indexOf(".") - 1
        : 0;
    return {
      number: Number.isFinite(value) ? value : 0,
      decimals,
      group: ",",
      point: ".",
    };
  }
  const text = value.trim().replace(/^\+/, "").replace("−", "-");
  const marks = [...text.matchAll(/[.,'\u2019\u00A0\u202F ]/g)].map(
    (m) => m[0],
  );
  const last = marks[marks.length - 1];
  const tail = last ? text.length - text.lastIndexOf(last) - 1 : 0;
  // A point or comma is the decimal mark when it stands once and not in front of exactly three digits,
  // or when another kind of mark stands before it.
  const kinds = new Set(marks);
  const decimal =
    last !== undefined &&
    (last === "." || last === ",") &&
    marks.filter((m) => m === last).length === 1 &&
    (kinds.size > 1 || tail !== 3 || (last === "." && tail === 3));
  const point = decimal ? (last as string) : ".";
  const group = marks.find((m) => !decimal || m !== last) ?? "";
  const plain = [...text]
    .filter((c) => /[\d-]/.test(c) || (decimal && c === point))
    .join("")
    .replace(point, ".");
  const number = Number(plain);
  return {
    number: Number.isFinite(number) ? number : 0,
    decimals: decimal ? tail : 0,
    group,
    point,
  };
};

/** Writes a number the way the figure was typed. */
export const write = (
  n: number,
  figure: Figure,
  decimals = figure.decimals,
) => {
  const fixed = Math.abs(n).toFixed(decimals);
  const [whole = "0", rest] = fixed.split(".");
  const grouped = figure.group
    ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, figure.group)
    : whole;
  const sign = n < 0 && Number(fixed) !== 0 ? "\u2212" : "";
  return `${sign}${grouped}${rest ? figure.point + rest : ""}`;
};

const decimalsOf = (step: number) =>
  Math.max(0, -Math.floor(Math.log10(step) + 1e-9));

export type Tape = {
  figure: Figure;
  /** Where the run begins and ends, in values. */
  start: number;
  end: number;
  /** Whether a "before" was given. */
  compared: boolean;
  /** Pixels of tape for one unit of the value. Negative when the values fall along the run. */
  perUnit: number;
  /** Named marks, and the small ones between them. */
  major: number;
  minor: number;
  majorDecimals: number;
  minorDecimals: number;
  /** What the reading head counts in. */
  reading: number;
};

/** Pixels of tape that pass the mark in one film. */
export const TRAVEL = 4300;

/** Lays out the scale from the value and, if there is one, the value before. */
export const makeTape = (
  value: number | string,
  from?: number | string,
): Tape => {
  const figure = readFigure(value);
  const unit = 10 ** -figure.decimals;
  const { number } = figure;
  const given = from === undefined || from === "" ? null : readFigure(from);
  const before = given
    ? Math.round(given.number / unit) * unit
    : number === 0
      ? 30 * unit
      : number - Math.sign(number) * Math.min(30 * unit, Math.abs(number));
  const compared = given !== null && before !== number;
  const start = compared || !given ? before : number - 30 * unit;
  const range = Math.abs(number - start) || unit;
  // About seven named marks pass on the way.
  const rough = range / 7;
  const power = 10 ** Math.floor(Math.log10(rough) + 1e-9);
  const major = [1, 2, 5, 10]
    .map((n) => n * power)
    .reduce((best, step) =>
      Math.abs(Math.log(step / rough)) < Math.abs(Math.log(best / rough))
        ? step
        : best,
    );
  const minor = major / 10;
  return {
    figure,
    start,
    end: number,
    compared,
    perUnit: (TRAVEL / range) * Math.sign(number - start || 1),
    major,
    minor,
    majorDecimals: decimalsOf(major),
    minorDecimals: decimalsOf(minor),
    reading: Math.max(unit, minor),
  };
};

/* ------------------------------------------------------------------- motion */

/** Seconds: the tape waits, runs, and has come to rest. */
export const RUN = { start: 0.25, brake: 3.3, rest: 4.0 };
/** Seconds the scene takes at speed 1, with less than a second of rest at the end. */
export const METRIC_TAPE_SECONDS = 4.4;

/** How long the scene needs, in seconds: `durationInFrames={Math.ceil(metricTapeSeconds(props) * fps)}`. */
export const metricTapeSeconds = ({
  delay = 0,
  speed = 1,
}: {
  delay?: number;
  speed?: number;
} = {}) => delay / SCENE_FPS + METRIC_TAPE_SECONDS / speed;

/** Pixels a second the tape still has when the value reaches the mark. Its mass carries it past. */
const CARRY = 700;
const SWING = { rate: 8.6, damping: 0.62 };

/**
 * Pixels of tape that have passed the mark at second t. It runs in, brakes for a long time, passes the value
 * by a little, and swings back once.
 */
export const passed = (t: number) => {
  const length = RUN.brake - RUN.start;
  if (t <= RUN.start) return 0;
  if (t < RUN.brake) {
    const k = (t - RUN.start) / length;
    // The share that keeps the tape moving at the end.
    const c = (CARRY * length) / (2 * TRAVEL);
    return TRAVEL * ((1 - c) * (1 - (1 - k ** 1.75) ** 2.5) + c * k * k);
  }
  const s = t - RUN.brake;
  const { rate, damping } = SWING;
  const real = rate * Math.sqrt(1 - damping * damping);
  const swing = (CARRY / real) * Math.exp(-damping * rate * s);
  // A swing of less than a fiftieth of a pixel is rest.
  return swing < 0.02 ? TRAVEL : TRAVEL + swing * Math.sin(real * s);
};

/** The value under the mark, and the one the head shows: the last division that has passed. */
export const readAt = (tape: Tape, t: number) => {
  const gone = passed(t);
  const sign = Math.sign(tape.end - tape.start) || 1;
  const under = tape.start + (sign * gone) / Math.abs(tape.perUnit);
  const steps = Math.floor(
    gone / (Math.abs(tape.perUnit) * tape.reading) + 0.3,
  );
  const counted = tape.start + sign * steps * tape.reading;
  const there = TRAVEL - gone < Math.abs(tape.perUnit) * tape.reading * 0.3;
  const shown = there || sign * (counted - tape.end) > 0 ? tape.end : counted;
  return {
    under,
    shown,
    /** Whether the tape is on its way: it has started and has not come to rest. */
    moving: gone !== 0 && gone !== TRAVEL,
  };
};
