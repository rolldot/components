import { defineTimeline } from "@/lib/rolldot/timeline";

export type RetentionGridId = `row:${number}`;
export const defaultCohorts = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

export const retentionGridTimeline = defineTimeline<
  RetentionGridId,
  { cohorts?: string[]; data?: number[][] | string; duration?: number }
>(({ cohorts, data, duration = 90 }) => {
  const count =
    typeof data === "string" ? data.split("/").length : data?.length;
  const labels = cohorts?.length
    ? cohorts.slice(0, 6)
    : defaultCohorts.slice(0, count || 6);
  const boundary = (i: number) => (Math.max(1, duration) * i) / labels.length;
  return labels.map((label, index) => ({
    id: `row:${index}` as const,
    lane: "Cohorts",
    label,
    start: boundary(index),
    length: boundary(index + 1) - boundary(index),
    follows: index ? (`row:${index - 1}` as const) : undefined,
  }));
});
