import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type MeetingSchedulerId = "enter" | "day" | "slot" | "book" | "hold";
export const meetingSchedulerTimeline = defineTimeline<
  MeetingSchedulerId,
  { timing?: Timing<MeetingSchedulerId> }
>(() => [
  { id: "enter", lane: "Meeting", label: "Calendar", start: 0, length: 37 },
  {
    id: "day",
    lane: "Meeting",
    label: "Select date",
    start: 37,
    length: 34,
    follows: "enter",
  },
  {
    id: "slot",
    lane: "Meeting",
    label: "Select time",
    start: 71,
    length: 26,
    follows: "day",
  },
  {
    id: "book",
    lane: "Meeting",
    label: "Book",
    start: 97,
    length: 29,
    follows: "slot",
  },
  {
    id: "hold",
    lane: "Meeting",
    label: "Confirmed",
    start: 126,
    length: 24,
    follows: "book",
  },
]);
