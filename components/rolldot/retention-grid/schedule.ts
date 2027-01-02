import { defineTimeline, resolve, type Timing } from "@/lib/rolldot/timeline";
import { type RetentionGridId, retentionGridTimeline } from "./timeline";

type Input = Parameters<typeof retentionGridTimeline>[0];

/** Inline or on a transparent background the grid is part of another picture: the bare card instead of the house. */
export const isBare = (props: { inline?: boolean; background?: string }) =>
  !!props.inline || props.background === "transparent";

/**
 * When the floors of the house light up. The first one takes its time, because the camera goes along with it and
 * rests there for a moment. The others follow once the camera is far enough back to show their names. Every lamp is
 * on by `duration`, as on the card.
 */
export const houseSchedule = defineTimeline<
  RetentionGridId,
  Input & { latestOnly?: boolean }
>((input, scene) => {
  const duration = Math.max(1, input.duration ?? 90);
  const first = duration * (input.latestOnly ? 0.16 : 0.3);
  const next = first + duration * 0.45;
  const length = duration * 0.12;
  return retentionGridTimeline(input, scene).map((row, index, rows) => ({
    ...row,
    start: index
      ? next +
        ((index - 1) / Math.max(1, rows.length - 2)) *
          (duration - length - next)
      : 0,
    length: index ? length : first,
  }));
});

/** Whole frames (at 30 fps) from the first picture to the end of the hold, before `delay` and `speed`. */
export function retentionGridFrames(
  props: Input & {
    latestOnly?: boolean;
    inline?: boolean;
    background?: string;
    timing?: Timing<RetentionGridId>;
  } = {},
) {
  const bare = isBare(props);
  const schedule = bare ? retentionGridTimeline : houseSchedule;
  const rows = resolve(schedule(props, { length: 0 }), props.timing).elements;
  const end = Math.max(...rows.map((row) => row.end));
  // The house goes on after its last lamp: somebody walks past, a lamp fails, and the cat turns around.
  return Math.ceil(bare ? end + 25 : Math.max(end, props.duration ?? 90) + 80);
}
