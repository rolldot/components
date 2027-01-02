export const NAME = "Channel Mix";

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
/** One line, without the spaces nobody sees. A link may bring a number where a name belongs. */
export const clean = (text: unknown) =>
  String(text).normalize("NFC").replace(/\s+/gu, " ").trim();
