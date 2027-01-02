import type { FlipWheelEntry } from "./history";
import { FALLS } from "./wheel";

let segmenter: Intl.Segmenter | undefined;
/** What a reader sees as one letter or sign: an emoji counts once, however it is put together. Stops after `most` + 1. */
export const graphemes = (
  text: string,
  most = Number.POSITIVE_INFINITY,
): string[] => {
  // Older browsers and some servers cannot tell. There a sign is at most two units long.
  if (typeof Intl.Segmenter !== "function")
    return Array.from(text.slice(0, 2 * (most + 1))).slice(0, most + 1);
  segmenter ??= new Intl.Segmenter("en", { granularity: "grapheme" });
  const found: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    found.push(segment);
    if (found.length > most) break;
  }
  return found;
};

/** What went wrong, in words. An error may come without any. */
export const reasonOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)) ||
  "the picture could not be drawn, and the browser does not say why.";

/** Far more than any leaf shows. Longer texts are turned away before anybody measures them. */
export const LETTERS = 200;

/** Says in one sentence what cannot be shown, or nothing. */
export const troubleWith = (texts: {
  value: string;
  from?: string;
  brand: string;
  date: string;
  history?: readonly (string | FlipWheelEntry)[];
}): string | undefined => {
  const long = (text?: string) =>
    graphemes(String(text ?? ""), LETTERS).length > LETTERS;
  for (const name of ["value", "from", "brand", "date"] as const)
    if (long(texts[name]))
      return `${name} has more than ${LETTERS} characters, and no leaf holds that many. Up to about seven read well.`;
  // Only the last leaves are ever seen.
  const seen = (texts.history ?? []).slice(-FALLS - 1);
  if (
    seen.some((e) =>
      typeof e === "string" ? long(e) : long(e.value) || long(e.date),
    )
  )
    return `an entry of history has more than ${LETTERS} characters, and no leaf holds that many. Up to about seven read well.`;
  return undefined;
};
