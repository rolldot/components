import { actFor } from "./action";
import { clamp } from "./math";
import { planFor } from "./plan";

/** What an error has to say, and something even if it says nothing. */
export const wordsOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error ?? "")).trim() ||
  "the picture could not be drawn. Check the graphics driver, and render with --gl=angle.";

/** What the picture has room for. */
export const LIMITS = {
  from: [0, 90],
  to: [20, 100],
  scale: [0.5, 1],
  speed: [0.25, 4],
} as const;
/** More signs than this get too small to be painted around. */
export const LONGEST = 14;
/** The title stands in two lines at most. */
const LONGEST_TITLE = 60;

/** A flag, or a sign with everything that hangs on it: accents, skin tones, and what a joiner ties to it. */
const SIGN = /\p{RI}{2}|.(?:[\p{M}\p{EMod}\u{E0020}-\u{E007F}]|\u200D.)*/gu;
let segmenter: Intl.Segmenter | undefined;
/** The signs of a text as a reader counts them. Stops soon after `limit`. */
export const graphemes = (text: string, limit = Infinity) => {
  const signs: string[] = [];
  // Not every browser and server has a segmenter. Both have to count alike, or the page and its preview disagree.
  if (typeof Intl.Segmenter !== "function") {
    for (const [sign] of text.matchAll(SIGN)) {
      signs.push(sign);
      if (signs.length > limit) break;
    }
    return signs;
  }
  segmenter ??= new Intl.Segmenter("en", { granularity: "grapheme" });
  for (const { segment } of segmenter.segment(text)) {
    signs.push(segment);
    if (signs.length > limit) break;
  }
  return signs;
};
export const clean = (text: string) =>
  String(text ?? "")
    .trim()
    .normalize("NFC")
    .replace(/\s+/gu, " ");

export type Wanted = {
  title: string;
  text: string;
  from: number;
  to: number;
  scale: number;
  speed: number;
  delay: number;
  samples: number;
};

/** Says in one sentence what cannot be shown, or nothing. */
export const troubleWith = (p: Wanted): string | undefined => {
  for (const name of ["from", "to", "scale", "speed"] as const) {
    const [least, most] = LIMITS[name];
    if (!(p[name] >= least && p[name] <= most))
      return `${name} is ${p[name]}, and it goes from ${least} to ${most}.`;
  }
  // 20.4 - 10.4 is a little less than 10 for a computer.
  if (p.to - p.from < 10 - 1e-6)
    return `the roller needs some way to go: from is ${p.from} and to is ${p.to}. Leave at least 10 between them.`;
  if (!Number.isFinite(p.delay) || p.delay < 0)
    return "delay is a number of frames, zero or more.";
  if (!Number.isInteger(p.samples) || p.samples < 1 || p.samples > 1024)
    return "samples is a whole number from 1 to 1024.";
  if (!p.text)
    return "text is empty. Pass what the paint should leave free, or leave it out to see the percentage.";
  if (graphemes(p.text, LONGEST).length > LONGEST)
    return `text has more than ${LONGEST} characters, and there is no room for them. A figure or one short word works best.`;
  if (graphemes(p.title, LONGEST_TITLE).length > LONGEST_TITLE)
    return `title has more than ${LONGEST_TITLE} characters, and that no longer fits on two lines.`;
  return undefined;
};

/** Length of the film in seconds. Give it the same `from`, `to`, `stall`, `speed` and `delay` as the component, and the width divided by the height if the picture is not 16:9. */
export const paintRollerSeconds = ({
  from = 0,
  to = 100,
  stall = true,
  speed = 1,
  delay = 0,
  aspect = 16 / 9,
}: {
  from?: number;
  to?: number;
  stall?: boolean;
  speed?: number;
  delay?: number;
  aspect?: number;
} = {}): number =>
  Math.max(0, delay) / 30 +
  actFor(planFor(aspect), { from, to, stall }).times.end /
    clamp(speed || 1, ...LIMITS.speed);
