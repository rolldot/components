import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

// Every removed line struck in turn, every added line typed in turn, and the lift at the end.
// Frames on the 30 fps scene timeline, after `delay` and `speed`.
// The ids are public: a saved `timing` prop refers to them.

export type DiffReviewElementId = `remove:${number}` | `add:${number}` | "lift";

export type DiffLineKind = "context" | "removed" | "added";

/** A line of the change. A plain string is a line that stays as it is. */
export type DiffLine = string | { text: string; kind?: DiffLineKind };

export interface DiffRow {
  text: string;
  kind: DiffLineKind;
}

export interface DiffReviewTimingProps {
  lines?: readonly DiffLine[];
  before?: string;
  after?: string;
}

export const DEFAULT_LINES: readonly DiffLine[] = [
  'import { open } from "./socket";',
  'import { settings } from "./settings";',
  "",
  "export function connect(url: string) {",
  { text: "  return open(url, { timeout: 3000 });", kind: "removed" },
  {
    text: "  const { timeout, retries } = settings.network;",
    kind: "added",
  },
  { text: "  return open(url, { timeout, retries });", kind: "added" },
  "}",
];

const split = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/\n$/, "")
    .replace(/\t/g, "  ")
    .split("\n");

/** The change between two texts, line by line. Where a line was rewritten, the old one comes first. */
export const diffLines = (before: string, after: string): DiffRow[] => {
  const a = split(before);
  const b = split(after);
  // common[i][j]: how many lines the rest of both texts share, in order.
  const common = a.map(() => new Array<number>(b.length + 1).fill(0));
  common.push(new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i][j] =
        a[i] === b[j]
          ? common[i + 1][j + 1] + 1
          : Math.max(common[i + 1][j], common[i][j + 1]);
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      rows.push({ text: a[i], kind: "context" });
      i++;
      j++;
    } else if (
      i < a.length &&
      (j >= b.length || common[i + 1][j] >= common[i][j + 1])
    )
      rows.push({ text: a[i++], kind: "removed" });
    else rows.push({ text: b[j++], kind: "added" });
  }
  return rows;
};

/** The rows of the window: `lines` as given, or the change between `before` and `after`. */
export const rowsOf = ({
  lines,
  before,
  after,
}: DiffReviewTimingProps = {}): DiffRow[] => {
  if (!lines && typeof before === "string" && typeof after === "string")
    return diffLines(before, after);
  return (lines ?? DEFAULT_LINES).map((line) =>
    typeof line === "string"
      ? { text: line.replace(/\t/g, "  "), kind: "context" as const }
      : {
          text: line.text.replace(/\t/g, "  "),
          kind:
            line.kind === "removed" || line.kind === "added"
              ? line.kind
              : ("context" as const),
        },
  );
};

/** Spaces a line starts with. An editor sets them itself, they are not typed. */
export const indentOf = (line: string) => line.length - line.trimStart().length;

/** Frames the old code stands before anything happens. */
const WAIT = 26;
/** Frames a removed line takes to go quiet and be struck, and the pause after it. */
const STRIKE = 16;
const STRIKE_GAP = 5;
/** Frames between the last struck line and the first new key. */
const BEFORE_ADD = 6;
/** Frames per key in a new line, and the least and the most a line takes. */
const KEY = 0.7;
const LINE_LEAST = 6;
const LINE_MOST = 34;
/** Frames between two new lines. */
const LINE_GAP = 7;
/** The most frames the whole change may take. A longer one runs faster. */
const CHANGE_MOST = 170;
/** Frames the finished change stands before the new lines lift, and how long the lift takes. */
const BEFORE_LIFT = 8;
const LAND = 14;
/** Frames the new lines take to take their colour. */
const SHOW = 5;
/** Frames the lift is held back, so it comes shortly before the end. The change takes them, as far as its pace allows. */
const LATER = 43;
/** The most a stroke or a key may slow down for that, as a share of its own pace. What is left over waits before the change begins. */
const SLOWER = 0.486;
/** Frames the finished picture stays. */
const HOLD = 23;

interface Step {
  kind: "removed" | "added";
  motion: number;
  gap: number;
}

/** What every changed row takes at its own pace, and how much a long change is hurried. */
const planOf = (rows: readonly DiffRow[]) => {
  const plan = rows.flatMap((row, i): Step[] => {
    if (row.kind === "context") return [];
    const next = rows.slice(i + 1).find((r) => r.kind !== "context");
    if (row.kind === "removed")
      return [
        {
          kind: row.kind,
          motion: STRIKE,
          gap: next ? (next.kind === "added" ? BEFORE_ADD : STRIKE_GAP) : 0,
        },
      ];
    const keys = [...row.text].length - indentOf(row.text);
    return [
      {
        kind: row.kind,
        motion: Math.min(Math.max(keys * KEY, LINE_LEAST), LINE_MOST),
        gap: next ? LINE_GAP : 0,
      },
    ];
  });
  const sum = plan.reduce((all, step) => all + step.motion + step.gap, 0);
  return { plan, sum, pace: sum > CHANGE_MOST ? CHANGE_MOST / sum : 1 };
};

export const diffReviewTimeline = defineTimeline(
  (props: DiffReviewTimingProps): TimelineElement<DiffReviewElementId>[] => {
    const { plan, sum, pace } = planOf(rowsOf(props));
    // Every stroke, line and pause takes its share of the frames that hold the lift back, but none gets slower
    // than a hand looks. A short change cannot take them all: the rest goes before the first stroke, where the
    // camera uses it to come closer.
    const more = sum > 0 ? Math.min(LATER / sum, SLOWER) : 0;
    const rate = pace + more;
    const lead = sum > 0 ? LATER - more * sum : 0;

    const elements: TimelineElement<DiffReviewElementId>[] = [];
    const count = { removed: 0, added: 0 };
    let at = WAIT + lead;
    let previous: DiffReviewElementId | undefined;
    for (const step of plan) {
      const removed = step.kind === "removed";
      const n = removed ? count.removed++ : count.added++;
      const id: DiffReviewElementId = removed ? `remove:${n}` : `add:${n}`;
      const motion = step.motion * rate;
      const length = motion + step.gap * rate;
      elements.push({
        id,
        lane: removed ? "removed" : "added",
        label: removed ? `Removed line ${n + 1}` : `Added line ${n + 1}`,
        start: at,
        length,
        ...(previous ? { follows: previous } : {}),
        beats: removed ? { strike: motion } : { typing: motion },
      });
      previous = id;
      at += length;
    }
    if (count.added > 0)
      elements.push({
        id: "lift",
        lane: "lift",
        label: "Lift",
        start: at + BEFORE_LIFT,
        length: LAND,
        ...(previous ? { follows: previous } : {}),
        beats: { show: SHOW },
      });
    return elements;
  },
);

/** Frames (at 30 fps) from the first picture to the end of the hold, before `delay` and `speed`. */
export function diffReviewFrames(props: DiffReviewTimingProps = {}) {
  const { plan, pace } = planOf(rowsOf(props));
  // Counted at the pace of the rows themselves: what holds the lift back is taken from the hold, so a change
  // runs as long as it always did.
  let at = WAIT;
  for (const step of plan) at += step.motion * pace + step.gap * pace;
  const lifts = plan.some((step) => step.kind === "added");
  const end = lifts ? at + BEFORE_LIFT + LAND : at;
  return Math.ceil(end + (LATER + HOLD));
}
