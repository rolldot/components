import { SCENE_FPS } from "@/lib/rolldot/frame-rate";
import type { FilmStop, FilmStripProps } from "./index";
import { planFor } from "./plan";

/** The strip that is shown without stops of your own. */
export const filmStripSample: { stops: readonly FilmStop[]; now: number } = {
  stops: [
    { date: "JAN", text: "Private beta" },
    { date: "MAR", text: "1,000 teams" },
    { date: "APR", text: "Open API" },
    { date: "JUN", text: "Tenure 2.0" },
    { date: "SEP", text: "Mobile app" },
  ],
  now: 3,
};

/** The most stops that fit on a strip and can still be read. */
const MOST = 8;

/** The stops that are shown, and the place of today in them. -1: today is none of them. */
export const stripOf = ({
  stops,
  now,
}: Pick<FilmStripProps, "stops" | "now">) => {
  const own = stops !== undefined && stops.length > 0;
  const shown = (own ? stops : filmStripSample.stops).slice(0, MOST);
  const today = now ?? (own ? -1 : filmStripSample.now);
  return {
    stops: shown,
    now: today >= 0 ? Math.min(Math.round(today), shown.length - 1) : -1,
  };
};

/** How long the film runs, in seconds, for the props you give it. */
export const filmStripSeconds = (
  props: Pick<FilmStripProps, "stops" | "now" | "speed" | "delay"> = {},
): number => {
  const { stops, now } = stripOf(props);
  return (
    (props.delay ?? 0) / SCENE_FPS +
    planFor(stops.length, now).seconds / (props.speed || 1)
  );
};
