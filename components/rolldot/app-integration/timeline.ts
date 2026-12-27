import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";

export type AppIntegrationId =
  | "enter"
  | "connect"
  | "transfer"
  | "confirm"
  | "hold";
export const appIntegrationTimeline = defineTimeline<
  AppIntegrationId,
  { timing?: Timing<AppIntegrationId> }
>(() => [
  { id: "enter", lane: "Integration", label: "Approach", start: 0, length: 37 },
  {
    id: "connect",
    lane: "Integration",
    label: "Connect",
    start: 37,
    length: 28,
    follows: "enter",
  },
  {
    id: "transfer",
    lane: "Integration",
    label: "Sync",
    start: 65,
    length: 43,
    follows: "connect",
  },
  {
    id: "confirm",
    lane: "Integration",
    label: "Confirm",
    start: 108,
    length: 22,
    follows: "transfer",
  },
  {
    id: "hold",
    lane: "Integration",
    label: "Hold",
    start: 130,
    length: 20,
    follows: "confirm",
  },
]);
