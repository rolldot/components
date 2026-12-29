import { defineTimeline, type TimelineElement } from "@/lib/rolldot/timeline";
export type ActionDropdownId = "open" | "select" | "close";

export const dropdownOptions = ["Development", "Preview", "Production"];
export interface DropdownLayout {
  options?: readonly string[];
  selected?: number;
  initial?: number;
  width?: number;
  placement?: "above" | "below";
}
/** Rough width of a text in its own font size, on the safe side. */
const textUnits = (text: string) =>
  Array.from(text).reduce(
    (sum, c) =>
      sum +
      (/[ .,:;'!|iljt]/.test(c)
        ? 0.33
        : /[mwMW@%]/.test(c)
          ? 0.92
          : /[\u2e80-\uffff]/.test(c) || c.length > 1
            ? 1.1
            : /[\p{Ll}\d]/u.test(c)
              ? 0.57
              : 0.72),
    0,
  );

// All coordinates are local to the trigger, before transforms.
export function dropdownTargets({
  options = dropdownOptions,
  selected = 2,
  initial = 1,
  width = 290,
  placement = "below",
}: DropdownLayout = {}) {
  const rows = options.length ? options.slice(0, 6) : dropdownOptions;
  const index = (n: number) =>
    Math.max(0, Math.min(rows.length - 1, Math.round(n)));
  const menuHeight = rows.length * 54 + 18;
  const top = placement === "below" ? 72 : -menuHeight - 10;
  // Bullet, check mark, gaps and padding take 112 pixels beside the text.
  const longest = Math.max(...rows.map(textUnits)) * 21 + 112;
  const w = Math.max(110, width, Math.min(longest, 560));
  return {
    rows,
    top,
    menuHeight,
    width: w,
    selected: index(selected),
    initial: index(initial),
    trigger: { x: w - 31, y: 31 },
    option: { x: w - 64, y: top + 36 + 54 * index(selected) },
  };
}

// Only a row actually under the pointer is hovered. The checkmark is independent.
export function dropdownRowAt(
  layout: ReturnType<typeof dropdownTargets>,
  tip: { x: number; y: number },
) {
  if (tip.x < 9 || tip.x >= layout.width - 9) return -1;
  const row = Math.floor((tip.y - layout.top - 9) / 54);
  return row >= 0 && row < layout.rows.length ? row : -1;
}

export const actionDropdownTimeline = defineTimeline<
  ActionDropdownId,
  { openAt?: number; selectAt?: number }
>((props) => {
  const events: TimelineElement<ActionDropdownId>[] = [];

  const open = Math.max(0, props.openAt ?? 30);
  const select = Math.max(open + 14, props.selectAt ?? 92);
  events.push(
    { id: "open", lane: "Menu", label: "Open", start: open, length: 13 },
    {
      id: "select",
      lane: "Menu",
      label: "Choose",
      start: select,
      length: 10,
      follows: "open",
    },
    {
      id: "close",
      lane: "Menu",
      label: "Close",
      start: select + 10,
      length: 11,
      follows: "select",
    },
  );

  return events;
});
