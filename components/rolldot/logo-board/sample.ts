import { SCENE_FPS } from "@/lib/rolldot/frame-rate";

/** Seconds the scene takes at speed 1. */
export const LOGO_BOARD_SECONDS = 4;

/** What you see without `logos`: made-up names, cut as word marks. Pass your own before you publish. */
export const logoBoardSample = {
  logos: [
    { name: "Tenure", note: "since 2021" },
    { name: "Kestrel Pay", note: "since 2022" },
    { name: "Orbit", note: "since 2020" },
    { name: "Rill", note: "since 2023" },
    { name: "Aster", note: "since 2022" },
    { name: "Vela", note: "since 2024" },
    { name: "Fold", note: "since 2023" },
    { name: "Monthra", note: "since 2021" },
  ],
  line: "Trusted by 2,400 teams",
  highlight: "2,400 teams",
  more: "+2,392 more teams",
} as const;

/** How long the scene needs, in seconds: `durationInFrames={Math.ceil(logoBoardSeconds(props) * fps)}`. */
export const logoBoardSeconds = ({
  delay = 0,
  speed = 1,
}: {
  delay?: number;
  speed?: number;
} = {}) => delay / SCENE_FPS + LOGO_BOARD_SECONDS / speed;
