import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type NotificationCenterId = "enter" | "open" | "read" | "clear" | "hold";
export const notificationCenterTimeline = defineTimeline<
  NotificationCenterId,
  { timing?: Timing<NotificationCenterId> }
>(() => [
  { id: "enter", lane: "Inbox", label: "Approach bell", start: 0, length: 24 },
  {
    id: "open",
    lane: "Inbox",
    label: "Open inbox",
    start: 24,
    length: 42,
    follows: "enter",
  },
  {
    id: "read",
    lane: "Inbox",
    label: "Read update",
    start: 66,
    length: 40,
    follows: "open",
  },
  {
    id: "clear",
    lane: "Inbox",
    label: "Mark all read",
    start: 106,
    length: 21,
    follows: "read",
  },
  {
    id: "hold",
    lane: "Inbox",
    label: "Hold",
    start: 127,
    length: 23,
    follows: "clear",
  },
]);
