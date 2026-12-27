import { useMemo } from "react";

/** One timed thing in a component's schedule. All numbers are scene frames. */
export interface TimelineElement<Id extends string = string> {
  /** Stable public name, e.g. "entry:0". This is what a `timing` prop addresses. */
  id: Id;
  /** Row this element sits on in a timeline view. */
  lane: string;
  /** Human-readable name. */
  label: string;
  /** First frame. */
  start: number;
  /** Number of frames it runs. */
  length: number;
  /** Element this one comes after. */
  follows?: Id;
  /** Named frame counts, measured from `start`. */
  beats?: Record<string, number>;
}

/** What a caller may change about one element from outside. */
export interface TimingOverride {
  start?: number;
  length?: number;
  stretch?: number;
  detach?: boolean;
}

export type Timing<Id extends string = string> = Partial<
  Record<Id, TimingOverride>
>;

export type Schedule<Id extends string, Props> = (
  props: Props,
  scene: { length: number },
) => TimelineElement<Id>[];

export interface ResolvedElement<Id extends string = string>
  extends TimelineElement<Id> {
  /** `start + length`. */
  end: number;
  /** Always present, already stretched. */
  beats: Record<string, number>;
  beat(name: string): number;
  progress(frame: number, beat?: string): number;
}

export interface ResolvedTimeline<Id extends string = string> {
  elements: ResolvedElement<Id>[];
  get(id: Id): ResolvedElement<Id>;
  lane(name: string): ResolvedElement<Id>[];
}

/**
 * Does nothing at runtime. Wrapping a schedule in it lets TypeScript work out
 * the id union and the props type from the function body, so components do
 * not have to spell both out by hand.
 */
export function defineTimeline<Id extends string, Props>(
  schedule: Schedule<Id, Props>,
): Schedule<Id, Props> {
  return schedule;
}

/**
 * Applies a `timing` prop to a schedule and returns elements that can answer
 * questions about themselves (where a beat lands, how far along a frame is).
 */
export function resolve<Id extends string>(
  elements: TimelineElement<Id>[],
  timing: Timing<Id> = {},
): ResolvedTimeline<Id> {
  // When a schedule repeats an id, the first element owns it: it is the one
  // `follows` points at and the one `get` returns. Later ones still resolve
  // and stay in the list.
  const byId = new Map<Id, TimelineElement<Id>>();
  for (const element of elements) {
    if (!byId.has(element.id)) byId.set(element.id, element);
  }

  const settled = new Map<TimelineElement<Id>, ResolvedElement<Id>>();
  // Elements whose leader chain is being walked right now. Meeting one of
  // them again means the chain has come back round to it.
  const pending = new Set<TimelineElement<Id>>();

  const overrideFor = (id: Id): TimingOverride => {
    // The type check keeps ids that collide with names every object
    // inherits (such as "constructor") from being read as overrides.
    const found: TimingOverride | undefined = timing[id];
    return typeof found === "object" && found !== null ? found : {};
  };

  const settle = (element: TimelineElement<Id>): ResolvedElement<Id> => {
    const known = settled.get(element);
    if (known) return known;
    if (pending.has(element)) {
      throw new Error(`timeline: "${element.id}" follows itself`);
    }

    const override = overrideFor(element.id);

    // The leader is settled even when this element ends up not using it
    // (detached, or pinned by its own start). A loop is a mistake in the
    // schedule, and it should not appear and disappear with the timing
    // prop a caller happens to pass.
    const leader =
      element.follows === undefined ? undefined : byId.get(element.follows);
    pending.add(element);
    const resolvedLeader = leader ? settle(leader) : undefined;
    pending.delete(element);

    const stretch = override.stretch ?? 1;

    const beats: Record<string, number> = {};
    for (const [name, frames] of Object.entries(element.beats ?? {})) {
      beats[name] = frames * stretch;
    }

    let start = element.start;
    if (leader && resolvedLeader && !override.detach) {
      // Only the change in where the leader ends is passed on, so the
      // gap the schedule put between the two stays as it was.
      start += resolvedLeader.end - (leader.start + leader.length);
    }
    if (override.start !== undefined) start = override.start;

    const length = override.length ?? element.length * stretch;

    const beat = (name: string): number => {
      const frames = beats[name];
      if (typeof frames !== "number") {
        throw new Error(`timeline: "${element.id}" has no beat "${name}"`);
      }
      return frames;
    };

    const progress = (frame: number, beatName?: string): number => {
      const span = beatName === undefined ? length : beat(beatName);
      // Nothing to divide by: treat it as a switch that flips at the start.
      if (!(span > 0)) return frame >= start ? 1 : 0;
      return Math.min(1, Math.max(0, (frame - start) / span));
    };

    // `beat` and `progress` close over their values rather than using
    // `this`, so they keep working when pulled off the element.
    const resolved: ResolvedElement<Id> = {
      ...element,
      start,
      length,
      end: start + length,
      beats,
      beat,
      progress,
    };
    settled.set(element, resolved);
    return resolved;
  };

  const resolvedElements = elements.map(settle);

  return {
    elements: resolvedElements,
    get(id) {
      const source = byId.get(id);
      const found = source ? settled.get(source) : undefined;
      if (!found) throw new Error(`timeline: no element "${id}"`);
      return found;
    },
    lane(name) {
      return resolvedElements.filter((element) => element.lane === name);
    },
  };
}

/**
 * Runs a schedule and resolves it, redoing the work only when one of the four
 * arguments is a different value than on the previous render.
 *
 * `timing` is passed through as given, without a default here: a fresh `{}`
 * on every render would count as a change each time.
 */
export function useTimeline<Id extends string, Props>(
  schedule: Schedule<Id, Props>,
  props: Props,
  length: number,
  timing?: Timing<Id>,
): ResolvedTimeline<Id> {
  return useMemo(
    () => resolve(schedule(props, { length }), timing),
    [schedule, props, length, timing],
  );
}
