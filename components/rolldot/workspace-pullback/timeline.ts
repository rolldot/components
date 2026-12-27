import { defineTimeline } from "@/lib/rolldot/timeline";

export type WorkspacePullbackId = "art" | "camera" | "windows" | "dock";

export const workspacePullbackTimeline = defineTimeline<
  WorkspacePullbackId,
  unknown
>(() => [
  {
    id: "art",
    lane: "Canvas",
    label: "Rotate sculpture",
    start: 0,
    length: 54,
  },
  { id: "camera", lane: "Camera", label: "Pull back", start: 14, length: 68 },
  {
    id: "windows",
    lane: "Workspace",
    label: "Arrange windows",
    start: 30,
    length: 56,
    follows: "camera",
  },
  {
    id: "dock",
    lane: "Dock",
    label: "Reveal tools",
    start: 56,
    length: 36,
    follows: "camera",
  },
]);
