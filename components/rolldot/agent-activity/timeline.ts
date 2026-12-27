import { defineTimeline } from "@/lib/rolldot/timeline";

export type AgentActivityId = `step:${number}`;

export const defaultSteps = [
  "Checking usage",
  "Reviewing conversations",
  "Identifying churn risk",
];

export const agentActivityTimeline = defineTimeline<
  AgentActivityId,
  { steps?: string[]; duration?: number }
>(({ steps, duration = 110 }) => {
  const tasks = steps?.length ? steps : defaultSteps;
  const span = Math.max(1, duration);
  const boundary = (index: number) => (index * span) / tasks.length;
  return tasks.map((label, index) => ({
    id: `step:${index}` as const,
    lane: "Tasks",
    label,
    start: boundary(index),
    length: boundary(index + 1) - boundary(index),
    follows: index ? (`step:${index - 1}` as const) : undefined,
  }));
});
