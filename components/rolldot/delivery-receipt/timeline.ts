import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";

export const deliveryReceiptDefaults = ["Lina Park", "Alex Cruz", "Sam Ellis"];
export type DeliveryReceiptId = "receipt" | `sent:${number}`;

export const deliveryReceiptTimeline = defineTimeline<
  DeliveryReceiptId,
  { recipients?: string[] }
>(({ recipients = deliveryReceiptDefaults }) => {
  const n = Math.max(1, Math.min(6, recipients.length));
  const events: TimelineElement<DeliveryReceiptId>[] = [];
  events.push({
    id: "receipt",
    lane: "Message",
    label: "Slide in",
    start: 0,
    length: 23,
  });
  for (let i = 0; i < n; i++)
    events.push({
      id: `sent:${i}`,
      lane: "Delivery",
      label: recipients[i] || "Recipient",
      start: 24 + i * 10,
      length: 14,
    });
  return events;
});
