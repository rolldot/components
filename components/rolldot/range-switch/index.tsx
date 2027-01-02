"use client";

import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { Loupe, ROOM } from "./loupe";
import {
  defaultLabels,
  type RangeSwitchId,
  rangeSwitchTimeline,
  textUnits,
} from "./timeline";

export interface RangeSwitchProps extends ProductMotionProps {
  /** Draws only the switch and pointer, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Texts of the segments, all as wide as the longest. An empty list shows the example months. */
  labels?: string[];
  /** Segment highlighted before the click, counted from 0. Kept within the list. */
  initial?: number;
  /** Segment the highlight slides to, counted from 0. Kept within the list. */
  selected?: number;
  /** Time of the click, in frames at 30 fps, when the highlight starts to slide. */
  clickAt?: number;
  /** Shows the mouse pointer that clicks the new segment. */
  pointer?: boolean;
  /** Moves, trims or stretches single parts: "slide", "fade" (the pointer fading out). */
  timing?: Timing<RangeSwitchId>;
}

export function RangeSwitch(props: RangeSwitchProps) {
  const { inline = false, pointer = true, accent = "#ff5834" } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#fafafa" : "#191919"),
    background: props.background ?? (inline ? undefined : ROOM[dark ? 0 : 1]),
  });
  const { frame, length, color } = scene;
  const tl = useTimeline(rangeSwitchTimeline, props, length, props.timing);
  const slide = tl.get("slide");
  const fade = tl.get("fade");
  const labels = props.labels?.length ? props.labels : defaultLabels;
  const index = (n: number) =>
    Math.min(labels.length - 1, Math.max(0, Math.round(n)));
  const initial = index(props.initial ?? 1);
  const selected = index(props.selected ?? 2);
  // Alone in its frame the switch is a slider with a glass thumb, seen up close. Inline or on a transparent background
  // it is part of another picture: the bare control, flat and still.
  if (!inline && props.background !== "transparent")
    return (
      <Loupe
        scene={scene}
        labels={labels}
        initial={initial}
        selected={selected}
        slide={slide}
        fade={fade}
        pointer={pointer}
      />
    );
  const position =
    initial + (selected - initial) * motionEase(slide.progress(frame));
  const muted = dark ? "#99999f" : "#68686e";

  // The pointer is placed from its target in the new segment.
  const share = (selected + 0.76) / labels.length;
  const target = { x: 0, y: 33 };
  const direction = share > 0.5 ? 1 : -1;
  const tip = samplePointer(
    [
      { frame: slide.start - 27, x: -direction * 68, y: 108 },
      { frame: slide.start - 3, ...target, bend: direction * 0.13 },
      { frame: slide.start, ...target, click: true },
    ],
    frame,
  );
  const opacity =
    motionEase((frame - slide.start + 27) / 7) *
    (1 - motionEase(fade.progress(frame)));

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      // Steps back when long texts make the switch wider than its stage.
      designWidth={Math.max(
        396,
        labels.length * (Math.max(...labels.map(textUnits)) * 18 + 20) + 100,
      )}
      designHeight={224}
    >
      <div
        style={{
          ...scene.panel,
          position: "relative",
          display: "grid",
          gridAutoFlow: "column",
          gridAutoColumns: "1fr",
          width: "max-content",
          minWidth: 276,
          height: 48,
          padding: 4,
          borderRadius: 14,
          borderColor: dark ? "#ffffff18" : "#1919191c",
          background: dark ? "#191919" : "#f7f7f8",
          boxShadow: inline
            ? "none"
            : dark
              ? "0 12px 30px #0005"
              : "0 12px 30px #19191912",
          fontSize: 18,
          letterSpacing: "-.015em",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: "4px auto 4px 4px",
            width: `calc((100% - 8px) / ${labels.length})`,
            transform: `translateX(${100 * position}%)`,
            borderRadius: 10,
            background: dark ? "#303030" : "#fff",
            boxShadow: dark
              ? "inset 0 1px #ffffff12, 0 1px 3px #0003"
              : "0 1px 4px #19191920",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "50%",
              bottom: 3,
              width: 12,
              height: 2,
              transform: "translateX(-50%)",
              borderRadius: 2,
              background: accent,
            }}
          />
        </div>
        {labels.map((label, i) => {
          const weight = Math.max(0, 1 - Math.abs(position - i));
          return (
            <span
              key={i}
              style={{
                ...motionClip,
                position: "relative",
                padding: "0 10px",
                textAlign: "center",
                lineHeight: "38px",
                color: `color-mix(in srgb, ${color} ${100 * weight}%, ${muted})`,
              }}
            >
              {label}
            </span>
          );
        })}
        {pointer && frame >= 0 && opacity > 0 && (
          <ProductPointer
            x={`calc(4px + (100% - 8px) * ${share} + ${tip.x}px)`}
            y={tip.y}
            age={tip.age < 0 ? Infinity : tip.age}
            size={28}
            accent={accent}
            color={dark ? "#fff" : "#111322"}
            opacity={opacity}
          />
        )}
      </div>
    </ProductStage>
  );
}
