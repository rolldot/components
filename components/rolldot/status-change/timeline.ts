import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";
export type StatusChangeId = "pending" | "result";

export const statusChangeTimeline = defineTimeline<
  StatusChangeId,
  { changeAt?: number; settleAt?: number }
>((props) => {
  const events: TimelineElement<StatusChangeId>[] = [];

  const change = Math.max(0, props.changeAt ?? 30);
  const settle = Math.max(change + 1, props.settleAt ?? 87);
  events.push(
    { id: "pending", lane: "State", label: "Start", start: change, length: 12 },
    {
      id: "result",
      lane: "State",
      label: "Finish",
      start: settle,
      length: 16,
      follows: "pending",
    },
  );

  return events;
});
