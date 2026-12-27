import { defineTimeline } from "@/lib/rolldot/timeline";

export type StreamingResponseId = `word:${number}`;
export const defaultResponse = [
  "Hi **Maya**, can we review the **41% drop** in reports?",
  "Hi **Daniel**, need help filling **two open seats**?",
  "Hi **Priya**, any trouble **signing in**?",
].join("\n");

export function responseLines(text: string) {
  let index = 0;
  return text.split(/\r?\n/).map((line) => {
    const ranges: [number, number][] = [];
    let removed = 0;
    const plain = line.replace(
      /\*\*(.+?)\*\*/g,
      (_, content: string, offset: number) => {
        const start = offset - removed;
        ranges.push([start, start + content.length]);
        removed += 4;
        return content;
      },
    );
    return Array.from(plain.matchAll(/\S+/g), ({ 0: label, index: start }) => ({
      index: index++,
      label,
      bold: ranges.some(([a, b]) => start < b && start + label.length > a),
    }));
  });
}

export const streamingResponseTimeline = defineTimeline<
  StreamingResponseId,
  { text?: string; duration?: number }
>(({ text = defaultResponse, duration = 96 }) => {
  const words = responseLines(text).flat();
  const boundary = (index: number) =>
    (index * Math.max(1, duration)) / words.length;
  return words.map(({ label, index }) => ({
    id: `word:${index}` as const,
    lane: "Words",
    label,
    start: boundary(index),
    length: boundary(index + 1) - boundary(index),
    follows: index ? (`word:${index - 1}` as const) : undefined,
  }));
});
