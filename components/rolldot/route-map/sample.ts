import { SCENE_FPS } from "@/lib/rolldot/frame-rate";
import type { RouteStop } from "./index";

/** What you see without `stops`. */
export const routeMapSample: readonly RouteStop[] = [
  { name: "Lisbon", lon: -9.14, lat: 38.72 },
  { name: "Barcelona", lon: 2.17, lat: 41.39 },
  { name: "Milan", lon: 9.19, lat: 45.46 },
  { name: "Hamburg", lon: 9.99, lat: 53.55 },
  { name: "Stockholm", lon: 18.07, lat: 59.33 },
];

/** Seconds before the cord leaves the first pin, and after it has reached the last one. */
export const WIND = 0.95;
const AFTER = 1.4;
/** Seconds the cord takes for all its legs. */
export const runOf = (legs: number) =>
  Math.min(6, Math.max(2.3, 1.5 + legs * 0.68));
export const secondsOf = (legs: number) => WIND + runOf(legs) + AFTER;

/** How long the scene needs, in seconds: `durationInFrames={Math.ceil(routeMapSeconds(props) * fps)}`. */
export const routeMapSeconds = ({
  stops = routeMapSample,
  speed = 1,
  delay = 0,
}: {
  stops?: readonly RouteStop[];
  speed?: number;
  delay?: number;
} = {}) =>
  delay / SCENE_FPS + secondsOf(Math.max(1, stops.length - 1)) / (speed || 1);
