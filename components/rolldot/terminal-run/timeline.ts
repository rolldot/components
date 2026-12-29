import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

// The command typed letter by letter, each line of output, and the result.
// Frames on the 30 fps scene timeline, after `delay` and `speed`.
// The ids are public: a saved `timing` prop refers to them.

export type TerminalRunElementId = "command" | `line:${number}` | "result";

export type TerminalTone = "muted" | "success" | "error";

/** A line of output: plain text, or text with a tone. */
export type TerminalLine = string | { text: string; tone?: TerminalTone };

export interface TerminalRunTimingProps {
  command?: string;
  lines?: readonly TerminalLine[];
  result?: TerminalLine;
}

export const DEFAULT_COMMAND = "deploy --prod";

export const DEFAULT_LINES: readonly TerminalLine[] = [
  { text: "Reading project settings", tone: "muted" },
  "Building       142 modules in 6.4 s",
  "Running tests  212 passed",
  "Uploading      36 files, 1.2 MB",
  "Health check   3 of 3 regions ok",
];

export const DEFAULT_RESULT = "Live in 38 s";

export const textOf = (line: TerminalLine) =>
  typeof line === "string" ? line : line.text;

/** Frames the cursor blinks before the first key: once on, once off. */
const WAIT = 24;
/** Frames per key, and the most a whole command may take. */
const KEY = 2.2;
const TYPING_MOST = 70;
/** Frames between the last key and the first line: the moment before Enter. */
const ENTER = 12;
/** Frames from one line to the next. Real work does not answer evenly. */
const GAPS = [9, 13, 8, 15, 10, 12];
/** Frames a line takes to appear. */
const SHOW = 3;
/** Frames the last line stands before the result, and how long the result takes to land. */
const BEFORE_RESULT = 7;
const LAND = 14;
/** Frames the finished picture stays. */
const HOLD = 66;

export const terminalRunTimeline = defineTimeline(
  ({
    command = DEFAULT_COMMAND,
    lines = DEFAULT_LINES,
    result = DEFAULT_RESULT,
  }: TerminalRunTimingProps): TimelineElement<TerminalRunElementId>[] => {
    const keys = [...command].length;
    const typing = Math.min(keys * KEY, TYPING_MOST);
    const elements: TimelineElement<TerminalRunElementId>[] = [
      {
        id: "command",
        lane: "command",
        label: "Command",
        start: WAIT,
        length: typing + ENTER,
        beats: { typing },
      },
    ];
    let at = WAIT + typing + ENTER;
    let last: TerminalRunElementId = "command";
    lines.forEach((_, i) => {
      const gap = GAPS[i % GAPS.length];
      elements.push({
        id: `line:${i}`,
        lane: "output",
        label: `Line ${i + 1}`,
        start: at,
        length: gap,
        follows: last,
        beats: { show: SHOW },
      });
      last = `line:${i}`;
      at += gap;
    });
    if (textOf(result))
      elements.push({
        id: "result",
        lane: "result",
        label: "Result",
        start: at + BEFORE_RESULT,
        length: LAND,
        follows: last,
        beats: { show: SHOW },
      });
    return elements;
  },
);

/** Frames (at 30 fps) from the first picture to the end of the hold, before `delay` and `speed`. */
export function terminalRunFrames(props: TerminalRunTimingProps = {}) {
  const elements = terminalRunTimeline(props, { length: 0 });
  const end = elements[elements.length - 1];
  return Math.ceil(end.start + end.length + HOLD);
}
