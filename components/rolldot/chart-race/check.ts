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
