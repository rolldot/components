import { timesFor } from "./action";
import { clamp } from "./math";
import { MOST } from "./plan";
import { toastNotificationSample } from "./sample";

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

/** What the picture has room for. */
export const LIMITS = {
  messages: MOST,
  /** Far more than any card holds. Longer texts are turned away before anybody measures them. */
  letters: 300,
  scale: [0.5, 1],
  speed: [0.25, 4],
} as const;

export type Wanted = {
  notifications: readonly {
    title: string;
    app?: string;
    line?: string;
    time?: string;
  }[];
  highlight: number;
  scale: number;
  speed: number;
};

/** Says in one sentence what cannot be shown, or nothing. Whether a text fits is only known once it is set. */
export const troubleWith = (p: Wanted): string | undefined => {
  const n = p.notifications.length;
  if (!n)
    return "there is no message. Pass at least one, or leave notifications out to see the sample.";
  if (n > MOST)
    return `there is room for ${MOST} messages, and there are ${n}. Pass the ones that count.`;
  const bare = p.notifications.findIndex((m) => !String(m.title ?? "").trim());
  if (bare >= 0)
    return `message ${bare + 1} has no title. Every message needs one.`;
  for (const [k, m] of p.notifications.entries())
    for (const name of ["app", "title", "line", "time"] as const)
      if (
        graphemes(String(m[name] ?? ""), LIMITS.letters).length > LIMITS.letters
      )
        return `the ${name === "app" ? "name" : name} of message ${k + 1} has more than ${LIMITS.letters} letters, and no card holds that many. A title reads well up to about 40.`;
  if (!Number.isInteger(p.highlight) || p.highlight < 0 || p.highlight >= n)
    return n > 1
      ? `highlight is ${p.highlight}, and the ${n} messages are counted from 0 to ${n - 1}.`
      : `highlight is ${p.highlight}, and the only message is number 0.`;
  for (const name of ["scale", "speed"] as const) {
    const [least, most] = LIMITS[name];
    if (!(p[name] >= least && p[name] <= most))
      return `${name} is ${p[name]}, and it goes from ${least} to ${most}.`;
  }
  return undefined;
};

/** Length of the film in seconds. Give it the same `notifications`, `speed` and `delay` as the component. */
export const toastNotificationSeconds = ({
  notifications = toastNotificationSample.notifications,
  speed = 1,
  delay = 0,
}: {
  notifications?: readonly unknown[];
  speed?: number;
  delay?: number;
} = {}): number =>
  Math.max(0, delay) / 30 +
  timesFor(clamp(notifications.length, 1, MOST)).end /
    clamp(speed || 1, ...LIMITS.speed);

/** The highlighted message first, then the others from the latest to the oldest: the order they stand in from the front. */
export const inOrder = <T>(list: readonly T[], highlight: number): T[] => {
  const rest = list.filter((_, k) => k !== highlight).reverse();
  return [list[highlight] as T, ...rest];
};
