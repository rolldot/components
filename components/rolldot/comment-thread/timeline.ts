import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type CommentThreadId = "enter" | "type" | "send" | "resolve" | "hold";
export const commentThreadTimeline = defineTimeline<
  CommentThreadId,
  { timing?: Timing<CommentThreadId> }
>(() => [
  { id: "enter", lane: "Thread", label: "Review", start: 0, length: 26 },
  {
    id: "type",
    lane: "Thread",
    label: "Type reply",
    start: 26,
    length: 48,
    follows: "enter",
  },
  {
    id: "send",
    lane: "Thread",
    label: "Post reply",
    start: 74,
    length: 35,
    follows: "type",
  },
  {
    id: "resolve",
    lane: "Thread",
    label: "Resolve",
    start: 109,
    length: 22,
    follows: "send",
  },
  {
    id: "hold",
    lane: "Thread",
    label: "Hold",
    start: 131,
    length: 19,
    follows: "resolve",
  },
]);
