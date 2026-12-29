import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

// Several pointers on one screen. They act one after another: each travels to
// its target and stays, the next one sets off a little before that stay ends.
// Then the camera pulls back to the whole screen.
// Frames on the 30 fps scene timeline, after `delay` and `speed`.
// The ids are public: a saved `timing` prop refers to them.

export type TeamCursorsElementId = `visit:${number}` | "whole";

/** A data-shot name in your interface, or a point [x, y] in its pixels. */
export type CursorTarget = string | readonly [x: number, y: number];

export interface CursorVisit {
  /** Where the pointer goes. */
  on: CursorTarget;
  /** The pointer clicks when it is there. */
  click?: boolean;
  /** Seconds it stays before the next pointer is on. Default about 0.7, with a click 1. */
  stay?: number;
}

export interface TeamCursor {
  /** Shown in the pill next to the arrow. */
  name: string;
  /** The targets this pointer visits, in order. A plain name is a visit without a click. */
  visits: readonly (CursorTarget | CursorVisit)[];
}

export interface TeamCursorsTimingProps {
  cursors?: readonly TeamCursor[];
}

/** Three people on the sample board. */
export const SAMPLE_CURSORS: readonly TeamCursor[] = [
  { name: "Ines", visits: [{ on: "pricing", click: true }] },
  { name: "Tom", visits: ["post"] },
  { name: "Ruth", visits: [{ on: "docs", click: true }] },
];

/** Pointers a scene can hold. */
export const MOST_CURSORS = 4;

const FPS = 30;
/** Frames a pointer takes to its target. The very first one is already on its way. */
const TRAVEL = 34;
const FIRST_TRAVEL = 20;
/** Frames a pointer stays, without and with a click. */
const STAY = 20;
const STAY_CLICK = 30;
const STAY_LEAST = 6;
const STAY_MOST = 600;
/** Frames the next pointer sets off before the one before it is done. */
const OVERLAP = 8;
/** Frames the camera takes to pull back to the whole screen, and frames the whole screen stays. */
const PULL = 54;
const REST = 44;

export interface Act {
  /** Which pointer. */
  cursor: number;
  on: CursorTarget;
  click: boolean;
  travel: number;
  stay: number;
}

const isTarget = (value: unknown): value is CursorTarget =>
  typeof value === "string" ||
  (Array.isArray(value) &&
    value.length === 2 &&
    value.every((v) => Number.isFinite(v)));

/** The pointers that have a name and at least one visit, four at most. */
export const cursorsOf = ({ cursors }: TeamCursorsTimingProps = {}) =>
  (cursors ?? SAMPLE_CURSORS)
    .filter(
      (cursor) =>
        cursor &&
        Array.isArray(cursor.visits) &&
        cursor.visits.some(
          (visit) => isTarget(visit) || isTarget((visit as CursorVisit)?.on),
        ),
    )
    .slice(0, MOST_CURSORS);

/** Every visit in the order it happens: the first of each pointer, then the second of each, and so on. */
export const actsOf = (props: TeamCursorsTimingProps = {}): Act[] => {
  const lists = cursorsOf(props).map((cursor) =>
    cursor.visits
      .map((visit): CursorVisit | null =>
        isTarget(visit)
          ? { on: visit }
          : isTarget((visit as CursorVisit)?.on)
            ? (visit as CursorVisit)
            : null,
      )
      .filter((visit): visit is CursorVisit => visit !== null),
  );
  const acts: Act[] = [];
  const rounds = Math.max(0, ...lists.map((list) => list.length));
  for (let round = 0; round < rounds; round++)
    lists.forEach((list, cursor) => {
      const visit = list[round];
      if (!visit) return;
      const click = visit.click === true;
      const stay =
        typeof visit.stay === "number" && Number.isFinite(visit.stay)
          ? Math.min(Math.max(visit.stay * FPS, STAY_LEAST), STAY_MOST)
          : click
            ? STAY_CLICK
            : STAY;
      acts.push({
        cursor,
        on: visit.on,
        click,
        travel: acts.length === 0 ? FIRST_TRAVEL : TRAVEL,
        stay,
      });
    });
  return acts;
};

export const teamCursorsTimeline = defineTimeline(
  (props: TeamCursorsTimingProps): TimelineElement<TeamCursorsElementId>[] => {
    const names = cursorsOf(props).map((cursor) => cursor.name);
    const elements: TimelineElement<TeamCursorsElementId>[] = [];
    let at = 0;
    let end = 0;
    actsOf(props).forEach((act, i) => {
      elements.push({
        id: `visit:${i}`,
        lane: "pointers",
        label: `${names[act.cursor] || `Pointer ${act.cursor + 1}`} ${act.click ? "clicks" : "arrives"}`,
        start: at,
        length: act.travel + act.stay,
        beats: { travel: act.travel },
      });
      end = at + act.travel + act.stay;
      at = end - OVERLAP;
    });
    elements.push({
      id: "whole",
      lane: "whole",
      label: "Whole screen",
      start: end,
      length: PULL,
    });
    return elements;
  },
);

/** Frames (at 30 fps) from the first picture to the end of the rest on the whole screen, before `delay` and `speed`. */
export function teamCursorsFrames(props: TeamCursorsTimingProps = {}) {
  const elements = teamCursorsTimeline(props, { length: 0 });
  const end = elements[elements.length - 1];
  return Math.ceil(end.start + end.length + REST);
}
