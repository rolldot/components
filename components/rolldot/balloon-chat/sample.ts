import { clamp } from "./math";
import { timingOf } from "./motion";
import type { BalloonMessage } from "./plan";

export const balloonChatSample: BalloonMessage[] = [
  { from: "Sales", text: "Good news. Tallowby wrote to say thank you." },
  { from: "Tenure", text: "What exactly did they write?" },
  { from: "Sales", text: "“We loved working with you.”" },
  { from: "Tenure", text: "Past tense." },
];

/** How long the conversation takes, in seconds: `durationInFrames={Math.ceil(balloonChatSeconds(props) * fps)}`. */
export const balloonChatSeconds = ({
  messages = balloonChatSample,
  delay = 0,
  speed = 1,
}: {
  messages?: readonly BalloonMessage[];
  delay?: number;
  speed?: number;
} = {}) => delay / 30 + timingOf(clamp(messages.length, 2, 8)).end / speed;
