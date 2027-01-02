import { timesFor } from "./action";
import { tallyCounterSample } from "./sample";

export const NAME = "Tally Counter";
/** More signs than this never fit, so nobody has to measure them. */
const LONGEST = 60;

let cutter: Intl.Segmenter | null | undefined;
/** A text in the signs a reader counts: an emoji with a skin colour is one, and so is a letter with its accent. */
export const graphemes = (
  text: string,
  most = Number.POSITIVE_INFINITY,
): string[] => {
  // Some browsers and servers do not have it. They count such an emoji as several.
  if (cutter === undefined)
    cutter =
      typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter("en", { granularity: "grapheme" })
        : null;
  if (!cutter) return Array.from(text).slice(0, most);
  const found: string[] = [];
  for (const { segment } of cutter.segment(text)) {
    found.push(segment);
    if (found.length >= most) break;
  }
  return found;
};
/** One line, without the spaces nobody sees. */
export const clean = (text: string) =>
  text.normalize("NFC").replace(/\s+/gu, " ").trim();
export const LIMITS = {
  to: [10, 9_999_999],
  scale: [0.5, 1],
  speed: [0.25, 4],
} as const;

const isColour = (css: unknown) =>
  typeof css === "string" &&
  (typeof CSS === "undefined" ||
    (!css.includes("var(") && CSS.supports("color", css)));
const isLocale = (name: unknown) => {
  try {
    return (
      typeof name === "string" &&
      Intl.NumberFormat.supportedLocalesOf(name).length > 0
    );
  } catch {
    return false;
  }
};

export type Wanted = {
  from: number;
  to: number;
  label?: unknown;
  sublabel?: unknown;
  locale?: unknown;
  accent?: unknown;
  background?: unknown;
  theme?: unknown;
  scale?: number;
  speed?: number;
  delay?: number;
  samples?: number;
};
/** Says in one sentence what cannot be shown, or nothing. Whether a label fits is only known once it is set. */
export const troubleWith = (p: Wanted): string | undefined => {
  const {
    from,
    to,
    label = "",
    sublabel = "",
    locale = "en-US",
    accent = "#000",
    background = "#000",
    theme = "light",
    delay = 0,
    samples = 1,
  } = p;
  const [least, most] = LIMITS.to;
  if (!Number.isInteger(to) || to < least || to > most)
    return `to is ${to}. It is a whole number from ${least} to ${most.toLocaleString("en-US")}.`;
  if (!Number.isInteger(from) || from < 0 || from >= to)
    return `from is ${from}. It is a whole number from 0 on, and it has to be smaller than to, which is ${to}.`;
  for (const [name, text] of [
    ["label", label],
    ["sublabel", sublabel],
  ] as const)
    if (typeof text !== "string")
      return `${name} is not a text. Pass a word or two, or leave it out.`;
    else if (
      text.length > LONGEST * 20 ||
      graphemes(clean(text), LONGEST + 1).length > LONGEST
    )
      return `${name} is longer than ${LONGEST} characters. Keep it to about 50.`;
  if (!isLocale(locale))
    return `locale is ${JSON.stringify(locale)}, and this browser does not know it. Write it like "en-US" or "de-DE".`;
  for (const [name, colour] of [
    ["accent", accent],
    ["background", background],
  ] as const)
    if (!isColour(colour))
      return `${name} is ${JSON.stringify(colour)}, and that is not a color. Write it like "#FF5834" or "tomato".`;
  if (theme !== "light" && theme !== "dark")
    return `theme is ${JSON.stringify(theme)}, and there are "light" and "dark".`;
  for (const name of ["scale", "speed"] as const) {
    const [low, high] = LIMITS[name];
    const v = p[name] ?? 1;
    if (!(v >= low && v <= high))
      return `${name} is ${v}, and it goes from ${low} to ${high}.`;
  }
  if (!(delay >= 0 && delay < 1e6))
    return `delay is ${delay}. It is a number of frames, from 0 up.`;
  if (!Number.isInteger(samples) || samples < 1 || samples > 1024)
    return `samples is ${samples}. It is a whole number from 1 to 1024.`;
  return undefined;
};

/** Length of the film in seconds. Give it the same `from`, `to`, `speed` and `delay` as the component. */
export const tallyCounterSeconds = ({
  from = 0,
  to = tallyCounterSample.to,
  speed = 1,
  delay = 0,
}: {
  from?: number;
  to?: number;
  speed?: number;
  delay?: number;
} = {}): number => {
  const trouble = troubleWith({ from, to, speed, delay });
  if (trouble) throw new Error(`${NAME}: ${trouble}`);
  return delay / 30 + timesFor(from, to).end / speed;
};
