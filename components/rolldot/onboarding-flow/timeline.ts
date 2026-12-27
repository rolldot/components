import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type OnboardingFlowId =
  | "enter"
  | "select"
  | "submit"
  | "build"
  | "ready";
export const onboardingFlowTimeline = defineTimeline<
  OnboardingFlowId,
  { timing?: Timing<OnboardingFlowId> }
>(() => [
  { id: "enter", lane: "Workspace", label: "Reveal", start: 0, length: 38 },
  {
    id: "select",
    lane: "Workspace",
    label: "Select",
    start: 38,
    length: 32,
    follows: "enter",
  },
  {
    id: "submit",
    lane: "Workspace",
    label: "Create",
    start: 70,
    length: 14,
    follows: "select",
  },
  {
    id: "build",
    lane: "Workspace",
    label: "Assemble",
    start: 84,
    length: 28,
    follows: "submit",
  },
  {
    id: "ready",
    lane: "Workspace",
    label: "Welcome",
    start: 112,
    length: 38,
    follows: "build",
  },
]);
