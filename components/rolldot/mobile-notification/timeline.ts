import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type MobileNotificationId = "enter" | "notify" | "expand" | "exit";
export const mobileNotificationTimeline = defineTimeline<
  MobileNotificationId,
  { timing?: Timing<MobileNotificationId> }
>(() => [
  {
    id: "enter",
    label: "Enter",
    start: 0,
    length: 26,
    lane: "Mobile Notification",
  },
  {
    id: "notify",
    label: "Notify",
    start: 26,
    length: 23,
    lane: "Mobile Notification",
    follows: "enter",
  },
  {
    id: "expand",
    label: "Expand",
    start: 49,
    length: 52,
    lane: "Mobile Notification",
    follows: "notify",
  },
  {
    id: "exit",
    label: "Exit",
    start: 101,
    length: 19,
    lane: "Mobile Notification",
    follows: "expand",
  },
]);
