import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";
export type SignInId = "prompt" | "scan" | "verify" | "hold";
export const signInTimeline = defineTimeline<
  SignInId,
  { timing?: Timing<SignInId> }
>(() => [
  { id: "prompt", lane: "Sign in", label: "Passkey", start: 0, length: 38 },
  {
    id: "scan",
    lane: "Sign in",
    label: "Read print",
    start: 38,
    length: 53,
    follows: "prompt",
  },
  {
    id: "verify",
    lane: "Sign in",
    label: "Confirm",
    start: 91,
    length: 27,
    follows: "scan",
  },
  {
    id: "hold",
    lane: "Sign in",
    label: "Hold",
    start: 118,
    length: 32,
    follows: "verify",
  },
]);
