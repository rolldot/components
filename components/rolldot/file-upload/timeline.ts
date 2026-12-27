import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type FileUploadId = "enter" | "drag" | "drop" | "upload" | "done";
export const fileUploadTimeline = defineTimeline<
  FileUploadId,
  { timing?: Timing<FileUploadId> }
>(() => [
  { id: "enter", lane: "File", label: "Reveal", start: 0, length: 16 },
  {
    id: "drag",
    lane: "File",
    label: "Drag",
    start: 16,
    length: 35,
    follows: "enter",
  },
  {
    id: "drop",
    lane: "File",
    label: "Drop",
    start: 51,
    length: 22,
    follows: "drag",
  },
  {
    id: "upload",
    lane: "File",
    label: "Transfer",
    start: 73,
    length: 43,
    follows: "drop",
  },
  {
    id: "done",
    lane: "File",
    label: "Complete",
    start: 116,
    length: 34,
    follows: "upload",
  },
]);
