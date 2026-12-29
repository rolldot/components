"use client";

import {
  motionClamp,
  motionClip,
  motionEase,
  motionSpring,
  type PointerWaypoint,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type ActionDropdownId,
  actionDropdownTimeline,
  dropdownRowAt,
  dropdownTargets,
} from "./timeline";
export interface ActionDropdownProps extends ProductMotionProps {
  /** Draws only the field and its menu, without stage or pointer, to place it in your own layout. */
  inline?: boolean;
  /** Same local pixel waypoints as MotionCursor. */
  pointerPath?: readonly PointerWaypoint[];
  /** Row labels of the menu, up to six. An empty list shows the example rows. */
  options?: readonly string[];
  /** Row shown in the field before the choice, counted from 0. Kept within the list. */
  initial?: number;
  /** Row that gets chosen, counted from 0. Kept within the list. */
  selected?: number;
  /** Opens the menu above or below the field. */
  placement?: "above" | "below";
  /** Smallest width of the field and menu in pixels. Both grow with the longest row, up to 560 pixels. */
  width?: number;
  /** Time when the menu opens, in frames at 30 fps. */
  openAt?: number;
  /** Time of the choice, in frames at 30 fps, at least 14 after openAt. The menu closes 10 frames later. */
  selectAt?: number;

  /** Moves, trims or stretches single parts: "open", "select", "close". */
  timing?: Timing<ActionDropdownId>;
}
export function ActionDropdown(props: ActionDropdownProps) {
  const scene = useProductMotion(props);
  const { frame, length } = scene;
  const tl = useTimeline(actionDropdownTimeline, props, length, props.timing);

  const { inline = false, placement = "below" } = props;
  const targets = dropdownTargets(props);
  const { rows, top, menuHeight, width, selected, initial } = targets;
  const open = tl.get("open"),
    select = tl.get("select"),
    close = tl.get("close");
  const rise = motionSpring(open.progress(frame));
  const fall = motionEase(close.progress(frame));
  const visible = motionClamp(open.progress(frame) * 2.5) * (1 - fall);
  const gap = select.start - open.start;
  const path = props.pointerPath?.length
    ? [...props.pointerPath].sort((a, b) => a.frame - b.frame)
    : [
        {
          frame: open.start - 25,
          x: targets.trigger.x + 118,
          y: targets.trigger.y + 74,
        },
        { frame: open.start - 5, ...targets.trigger },
        { frame: open.start, ...targets.trigger, click: true },
        { frame: open.start + Math.min(13, gap * 0.38), ...targets.trigger },
        { frame: select.start - Math.min(6, gap * 0.2), ...targets.option },
        { frame: select.start, ...targets.option, click: true },
        { frame: close.start, ...targets.option },
        {
          frame: close.start + 20,
          x: targets.option.x + 109,
          y: targets.option.y + 36,
        },
      ];
  const tip = samplePointer(path, frame);
  const hovered =
    frame >= select.start
      ? selected
      : inline && !props.pointerPath?.length
        ? -1
        : dropdownRowAt(targets, tip);
  const index = frame < select.start ? initial : selected;
  const { dark, panel, muted, edge } = scene;
  const accent = props.accent ?? (dark ? scene.accent : "#5865cd");
  const bullet = (i: number) => (
    <span
      style={{
        width: 12,
        height: 12,
        borderRadius: 20,
        flexShrink: 0,
        background: [
          accent,
          "#ffb24c",
          "#32c987",
          "#bf83fd",
          "#ff7b96",
          "#6bd6f9",
        ][i],
        boxShadow: `0 0 0 4px ${edge}`,
      }}
    />
  );
  const control = (
    <div
      style={{
        position: "relative",
        width,
        height: 62,
        zIndex: 10,
        fontSize: 21,
      }}
    >
      <div
        style={{
          ...panel,
          position: "relative",
          width,
          height: 62,
          display: "flex",
          alignItems: "center",
          gap: 15,
          padding: "0 20px",
          borderRadius: 15,
          borderColor: visible > 0.2 ? accent : edge,
          boxShadow: inline ? "none" : panel.boxShadow,
        }}
      >
        {bullet(index)}
        <span style={{ ...motionClip, flex: 1 }}>{rows[index]}</span>
        <svg
          width="20"
          height="22"
          viewBox="0 0 20 22"
          fill="none"
          stroke={muted}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 8l5-5 5 5M5 14l5 5 5-5" />
        </svg>
      </div>
      {visible > 0 && (
        <div
          style={{
            ...panel,
            position: "absolute",
            width,
            height: menuHeight,
            left: 0,
            top,
            padding: 8,
            opacity: visible,
            transformOrigin:
              placement === "below" ? "top center" : "bottom center",
            transform: `scale(${0.91 + 0.09 * rise - 0.06 * fall}) translateY(${(placement === "below" ? -1 : 1) * 12 * (1 - rise + fall)}px)${scene.glide(visible < 1)}`,
          }}
        >
          {hovered >= 0 && (
            <div
              style={{
                position: "absolute",
                left: 8,
                right: 8,
                height: 54,
                top: 8 + 54 * hovered,
                background: accent,
                opacity:
                  0.14 + 0.1 * Math.sin(select.progress(frame) * Math.PI),
                borderRadius: 11,
              }}
            />
          )}
          {rows.map((row, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                height: 54,
                padding: "0 14px",
                alignItems: "center",
                gap: 15,
                position: "relative",
                color: i === index ? scene.color : muted,
              }}
            >
              {bullet(i)}
              <span style={{ ...motionClip, flex: 1 }}>{row}</span>
              {index === i && (
                <svg
                  width="23"
                  height="23"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={accent}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12l5 5L20 7" />
                </svg>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
  if (inline)
    return (
      <ProductStage inline scene={scene}>
        {control}
      </ProductStage>
    );
  const approach = motionEase((frame - open.start + 25) / 14);
  const exit = motionEase((frame - close.start) / 20);
  return (
    <ProductStage
      scene={scene}
      zoom={Math.min(1.7, 580 / (menuHeight + 72), 920 / width)}
    >
      <div style={{ position: "relative", height: menuHeight + 72, width }}>
        <div
          style={{
            position: "absolute",
            top: placement === "above" ? menuHeight + 10 : 0,
          }}
        >
          {control}
          <ProductPointer
            x={tip.x}
            y={tip.y}
            age={tip.age}
            size={35}
            accent={accent}
            opacity={approach * (1 - exit)}
          />
        </div>
      </div>
    </ProductStage>
  );
}
