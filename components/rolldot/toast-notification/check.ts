import { timesFor } from "./action";
import { clamp } from "./math";
import { MOST } from "./plan";
import { toastNotificationSample } from "./sample";

/** What the picture has room for. */
export const LIMITS = {
  messages: MOST,
  scale: [0.5, 1],
  speed: [0.25, 4],
} as const;

export type Wanted = {
  notifications: readonly { title: string }[];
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
