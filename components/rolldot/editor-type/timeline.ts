import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

// Every line of the file typed in turn, and the highlight that lands at the end.
// Frames on the 30 fps scene timeline, after `delay` and `speed`.
// The ids are public: a saved `timing` prop refers to them.

export type EditorTypeElementId = `line:${number}` | "highlight";

export type EditorTokenKind =
  | "keyword"
  | "call"
  | "string"
  | "number"
  | "comment"
  | "punctuation"
  | "plain";

/** A piece of a line: plain text, or text with the kind that decides its grey. */
export type EditorToken = string | { text: string; kind?: EditorTokenKind };

/** The file: source text, or one list of tokens per line if you bring your own highlighting. */
export type EditorCode = string | readonly (readonly EditorToken[])[];

export interface EditorTypeTimingProps {
  code?: EditorCode;
  highlight?: number | readonly number[];
}

export const DEFAULT_CODE = `import { createClient } from "./client";

const client = createClient({ region: "eu" });

// Upload the build, then put it live
export async function publish(file: string) {
  const build = await client.upload(file);
  return client.deploy(build.id);
}`;

/** The line that matters in the sample, counted from 1 like the numbers in the margin. */
export const DEFAULT_HIGHLIGHT = 8;

/** The text of every line. Tabs become two spaces, so the columns hold. */
export const linesOf = (code: EditorCode = DEFAULT_CODE): string[] =>
  typeof code === "string"
    ? code
        .replace(/\r\n?/g, "\n")
        .replace(/\n$/, "")
        .replace(/\t/g, "  ")
        .split("\n")
    : code.map((line) =>
        line
          .map((token) => (typeof token === "string" ? token : token.text))
          .join("")
          .replace(/\t/g, "  "),
      );

/** The highlighted lines as indexes from 0, in order, without the ones the file does not have. */
export const highlightOf = (
  highlight: number | readonly number[] = DEFAULT_HIGHLIGHT,
  count: number,
): number[] =>
  [
    ...new Set(
      (typeof highlight === "number" ? [highlight] : highlight).map(
        (line) => Math.round(line) - 1,
      ),
    ),
  ]
    .filter((line) => line >= 0 && line < count)
    .sort((a, b) => a - b);

/** Spaces a line starts with. An editor sets them itself, they are not typed. */
export const indentOf = (line: string) => line.length - line.trimStart().length;

/** Frames the cursor blinks before the first key. */
const WAIT = 14;
/** Frames per key in the first line, which is seen from close up, and the most that line may take. */
const KEY_FIRST = 0.9;
const FIRST_MOST = 42;
/** Frames per key in every other line, and the least and the most a line takes. */
const KEY = 0.3;
const LINE_LEAST = 2;
const LINE_MOST = 16;
/** Frames between two lines. Nobody types evenly. */
const GAPS = [4, 7, 3, 6, 5, 8];
/** The most frames the typing of a whole file may take. A longer file is typed faster. */
const TYPING_MOST = 170;
/** Frames the finished file stands before the highlight, and how long that takes to land. */
const BEFORE_HIGHLIGHT = 6;
const LAND = 14;
/** Frames the highlight takes to take its colour. */
const SHOW = 5;
/** Frames the highlight is held back, so it lands shortly before the end. The typing takes them, as far as its pace allows. */
const LATER = 37;
/** The most a key may slow down for that, as a share of its own pace. What is left over waits before the first key. */
const SLOWER = 0.338;
/** Frames the finished picture stays. */
const HOLD = 23;

/** What every line takes at its own pace, and how much a long file is hurried. */
const planOf = (lines: readonly string[]) => {
  const plan = lines.map((line, i) => {
    const keys = [...line].length - indentOf(line);
    const typing =
      i === 0
        ? Math.min(keys * KEY_FIRST, FIRST_MOST)
        : Math.min(Math.max(keys * KEY, LINE_LEAST), LINE_MOST);
    return { typing, gap: i < lines.length - 1 ? GAPS[i % GAPS.length] : 0 };
  });
  const sum = plan.reduce((all, line) => all + line.typing + line.gap, 0);
  return { plan, sum, pace: sum > TYPING_MOST ? TYPING_MOST / sum : 1 };
};

export const editorTypeTimeline = defineTimeline(
  ({
    code = DEFAULT_CODE,
    highlight = DEFAULT_HIGHLIGHT,
  }: EditorTypeTimingProps): TimelineElement<EditorTypeElementId>[] => {
    const lines = linesOf(code);
    const { plan, sum, pace } = planOf(lines);
    // The first line keeps its pace, it is seen from close up. What follows shares the frames that hold the
    // highlight back, but no key gets slower than typing looks. A short file cannot take them all: the rest
    // goes before the first key, where the camera uses it to come closer.
    const rest = sum - (plan[0]?.typing ?? 0);
    const more = rest > 0 ? Math.min(LATER / rest, SLOWER) : 0;

    const elements: TimelineElement<EditorTypeElementId>[] = [];
    let at = WAIT + (LATER - more * rest);
    plan.forEach((line, i) => {
      const typing = line.typing * (pace + (i > 0 ? more : 0));
      const length = typing + line.gap * (pace + more);
      elements.push({
        id: `line:${i}`,
        lane: "code",
        label: `Line ${i + 1}`,
        start: at,
        length,
        ...(i > 0 ? { follows: `line:${i - 1}` as const } : {}),
        beats: { typing },
      });
      at += length;
    });
    if (highlightOf(highlight, lines.length).length > 0)
      elements.push({
        id: "highlight",
        lane: "highlight",
        label: "Highlight",
        start: at + BEFORE_HIGHLIGHT,
        length: LAND,
        ...(lines.length > 0
          ? { follows: `line:${lines.length - 1}` as const }
          : {}),
        beats: { show: SHOW },
      });
    return elements;
  },
);

/** Frames (at 30 fps) from the first picture to the end of the hold, before `delay` and `speed`. */
export function editorTypeFrames(props: EditorTypeTimingProps = {}) {
  const lines = linesOf(props.code);
  const { plan, pace } = planOf(lines);
  // Counted at the pace of the lines themselves: what holds the highlight back is taken from the hold, so a
  // file runs as long as it always did.
  let at = WAIT;
  for (const line of plan) at += line.typing * pace + line.gap * pace;
  const end =
    highlightOf(props.highlight, lines.length).length > 0
      ? at + BEFORE_HIGHLIGHT + LAND
      : at;
  return Math.ceil(end + (LATER + HOLD));
}
