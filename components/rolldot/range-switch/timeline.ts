import { defineTimeline } from "@/lib/rolldot/timeline";

export type RangeSwitchId = "slide" | "fade";
export const defaultLabels = ["Jan", "Feb", "Mar"];
export const defaultClickAt = 42;

/** Rough width of a text in its own font size, on the safe side. */
export const textUnits = (text: string) =>
  Array.from(text).reduce(
    (sum, c) =>
      sum +
      (/[ .,:;'!|iljt]/.test(c)
        ? 0.33
        : /[mwMW@%]/.test(c)
          ? 0.92
          : /[\u2e80-\uffff]/.test(c) || c.length > 1
            ? 1.1
            : /[\p{Ll}\d]/u.test(c)
              ? 0.57
              : 0.72),
    0,
  );

export const rangeSwitchTimeline = defineTimeline<
  RangeSwitchId,
  { clickAt?: number }
>(({ clickAt = defaultClickAt }) => {
  const start = Math.max(0, clickAt);
  return [
    {
      id: "slide",
      lane: "Selection",
      label: "Change range",
      start,
      length: 14,
    },
    {
      id: "fade",
      lane: "Pointer",
      label: "Fade out",
      start: start + 17,
      length: 8,
      follows: "slide",
    },
  ];
});
