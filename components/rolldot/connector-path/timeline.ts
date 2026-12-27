import { defineTimeline } from "@/lib/rolldot/timeline";

export type ConnectorPathId =
  | "browse"
  | "select"
  | "approve"
  | "connected"
  | "fade";

export const connectorPathTimeline = defineTimeline<
  ConnectorPathId,
  { reviewFrames?: number }
>(({ reviewFrames = 10 }) => {
  const approve = 94 + Math.max(0, reviewFrames);
  return [
    {
      id: "browse",
      lane: "Menu",
      label: "Open connectors",
      start: 24,
      length: 18,
    },
    {
      id: "select",
      lane: "Menu",
      label: "Select a connector",
      start: 66,
      length: 14,
      follows: "browse",
    },
    {
      id: "approve",
      lane: "Access",
      label: "Allow access",
      start: approve,
      length: 12,
      follows: "select",
    },
    {
      id: "connected",
      lane: "Access",
      label: "Confirm connection",
      start: approve + 12,
      length: 12,
      follows: "approve",
    },
    {
      id: "fade",
      lane: "Cursor",
      label: "Hide pointer",
      start: approve + 24,
      length: 10,
      follows: "connected",
    },
  ];
});
