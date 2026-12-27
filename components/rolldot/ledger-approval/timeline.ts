import { defineTimeline, type Timing } from "@/lib/rolldot/timeline";

export type LedgerApprovalId =
  | "open"
  | "debit"
  | "credit"
  | "balance"
  | "approve"
  | "posted"
  | "stamp";

export const ledgerApprovalTimeline = defineTimeline<
  LedgerApprovalId,
  { timing?: Timing<LedgerApprovalId> }
>(() => [
  {
    id: "open",
    lane: "Invoice",
    label: "Reveal journal",
    start: 10,
    length: 30,
  },
  {
    id: "debit",
    lane: "Journal",
    label: "Enter debit",
    start: 32,
    length: 17,
    follows: "open",
  },
  {
    id: "credit",
    lane: "Journal",
    label: "Enter credit",
    start: 43,
    length: 17,
    follows: "debit",
  },
  {
    id: "balance",
    lane: "Review",
    label: "Check balance",
    start: 57,
    length: 16,
    follows: "credit",
  },
  {
    id: "approve",
    lane: "Review",
    label: "Click to approve",
    start: 86,
    length: 27,
    follows: "balance",
  },
  {
    id: "posted",
    lane: "Review",
    label: "Confirm posting",
    start: 119,
    length: 16,
    follows: "approve",
  },
  {
    id: "stamp",
    lane: "Invoice",
    label: "Stamp approved",
    start: 125,
    length: 12,
    follows: "posted",
  },
]);
