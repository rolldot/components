import { defineTimeline } from "@/lib/rolldot/timeline";

export type CodeMirrorCardId = "select" | "color" | "release";

export const codeMirrorCardTimeline = defineTimeline<
  CodeMirrorCardId,
  { duration?: number }
>(({ duration = 24 }) => {
  const length = Math.max(1, duration);
  return [
    {
      id: "select",
      lane: "Editor",
      label: "Select accent",
      start: 12,
      length: 12,
    },
    {
      id: "color",
      lane: "Preview",
      label: "Match artwork and code",
      start: 28,
      length,
      follows: "select",
    },
    {
      id: "release",
      lane: "Editor",
      label: "Clear selection",
      start: 34 + length,
      length: 14,
      follows: "color",
    },
  ];
});
