"use client";

import type { ProductMotionProps } from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { RetentionGridCard, rowsOf, useGridScene } from "./card";
import { House } from "./house";
import { houseSchedule, isBare } from "./schedule";
import type { RetentionGridId } from "./timeline";

export { retentionGridFrames } from "./schedule";

export interface RetentionGridProps extends ProductMotionProps {
  /** Draws only the flat card, without the house, to place it in your own layout. */
  inline?: boolean;
  /** Animates only the newest month of each row. The earlier months are visible from the start. */
  latestOnly?: boolean;
  /** Heading. In the scene it is the sign on the roof. */
  title?: string;
  /** Row names from top to bottom, up to six. If empty, month names from Oct are used, one per row of data. */
  cohorts?: string[];
  /** Percent per row and month, up to 6 by 6, clamped to 0 to 100. As text: commas split months, "/" splits rows. */
  data?: number[][] | string;
  /** Length of the reveal in frames at 30 fps. The rows fill one after another within this time. */
  duration?: number;
  /** Moves, trims or stretches single rows: "row:0", "row:1" and so on up to "row:5". */
  timing?: Timing<RetentionGridId>;
}

/** One row as whole percentages from 0 to 100. What is missing stays missing. */
function wholePercent(row: number[]) {
  return Array.from({ length: Math.min(6, row.length) }, (_, i) =>
    Number.isFinite(row[i])
      ? Math.max(0, Math.min(100, Math.round(row[i])))
      : undefined,
  );
}

/** The scene of its own: a house at night with a floor per cohort. */
const Alone = (props: RetentionGridProps) => {
  const scene = useGridScene(props);
  const data = rowsOf(props.data);
  const { elements } = useTimeline(
    houseSchedule,
    props,
    scene.length,
    props.timing,
  );
  return (
    <House
      scene={scene}
      title={props.title ?? "Customer retention"}
      labels={elements.map((row) => row.label)}
      cells={elements.map((_, i) => wholePercent(data[i] ?? []))}
      rows={elements}
      pace={Math.max(1, props.duration ?? 90)}
      latestOnly={!!props.latestOnly}
      fontFamily={props.fontFamily}
    />
  );
};

export function RetentionGrid(props: RetentionGridProps) {
  return isBare(props) ? (
    <RetentionGridCard {...props} />
  ) : (
    <Alone {...props} />
  );
}
