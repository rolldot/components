import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";

export type TeamInviteId =
  | "enter"
  | "type"
  | "menu"
  | "select"
  | "send"
  | "sent";

export const teamInviteTimeline = defineTimeline<
  TeamInviteId,
  { timing?: Timing<TeamInviteId> }
>(() => [
  { id: "enter", lane: "Invite", label: "Reveal", start: 0, length: 14 },
  {
    id: "type",
    lane: "Invite",
    label: "Enter email",
    start: 14,
    length: 35,
    follows: "enter",
  },
  {
    id: "menu",
    lane: "Invite",
    label: "Open roles",
    start: 49,
    length: 24,
    follows: "type",
  },
  {
    id: "select",
    lane: "Invite",
    label: "Choose role",
    start: 73,
    length: 21,
    follows: "menu",
  },
  {
    id: "send",
    lane: "Invite",
    label: "Seal envelope",
    start: 94,
    length: 29,
    follows: "select",
  },
  {
    id: "sent",
    lane: "Invite",
    label: "Confirm",
    start: 123,
    length: 27,
    follows: "send",
  },
]);
