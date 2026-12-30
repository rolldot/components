/** How wide a text is at a type size of 1. */
export type Ruler = (text: string) => number;

/** A number that a word follows: "14", "$31,200" or "71%", but not the "31,200." a sentence ends with. */
const NUMBER = /\d%?$/;
/** These carry the sentence on and are not what the number counts: "Build 412 is live". */
const GOES_ON =
  /^(is|was|are|were|has|had|will|can|and|or|in|on|at|for|to|of|by|with|from)$/i;

/** What it costs to end a line with one word and to start the next with the other. */
const seam = (last: string, next: string) => {
  if (NUMBER.test(last) && !GOES_ON.test(next)) return 1;
  if (/[.!?:…]["'”’)]*$/.test(last)) return -0.5;
  if (/[,;]$/.test(last)) return -0.1;
  return /^\p{Lu}/u.test(last) && /^\d/.test(next) ? 0.2 : 0;
};

/**
 * As few lines as fit, at most `most`, and those as even as they can be. A line rather ends where a sentence does,
 * and a number stays with what it counts. Null when it does not fit.
 */
export const wrap = (
  text: string,
  width: number,
  wide: Ruler,
  most: number,
): string[] | null => {
  const words = text.split(/\s+/).filter(Boolean);
  const row = (from: number, to: number) => words.slice(from, to).join(" ");
  let count = 0;
  for (let at = 0; at < words.length; count++) {
    if (count === most || wide(row(at, at + 1)) > width) return null;
    at++;
    let to = at;
    while (to < words.length && wide(row(at - 1, to + 1)) <= width) to++;
    at = to;
  }
  if (count < 2) return count ? [row(0, words.length)] : [];
  let best: string[] = [];
  let least = Number.POSITIVE_INFINITY;
  const set = (from: number, lines: string[], cost: number) => {
    if (lines.length === count - 1) {
      const all = [...lines, row(from, words.length)];
      const widths = all.map(wide);
      const widest = Math.max(...widths);
      const total = cost + 1 - Math.min(...widths) / widest;
      if (widest <= width && total < least) [best, least] = [all, total];
      return;
    }
    for (let to = from + 1; to < words.length; to++) {
      const line = row(from, to);
      if (wide(line) > width) return;
      set(
        to,
        [...lines, line],
        cost + seam(words[to - 1] ?? "", words[to] ?? ""),
      );
    }
  };
  set(0, [], 0);
  return best;
};
