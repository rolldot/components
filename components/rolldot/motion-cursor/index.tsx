"use client";

import {
  type ProductMotionProps,
  useProductMotion,
  ProductPointer,
  samplePointer,
  ProductStage,
  motionEase,
  motionSpring,
  motionClamp,
  motionClip,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type MotionCursorId,
  motionCursorTimeline,
  cursorPoints,
  type MotionPoint,
} from "./timeline";
export interface MotionCursorProps extends ProductMotionProps {
  path?: readonly MotionPoint[];
  units?: "percent" | "px";
  size?: number;
  pointerColor?: string;
  ring?: boolean;
  label?: string;
  clickAt?: number;
  demo?: boolean;
  button?: string;
  confirmed?: string;

  timing?: Timing<MotionCursorId>;
}
export function MotionCursor(props: MotionCursorProps) {
  const { label, demo = !props.path } = props;
  // A bare pointer has no text and needs no typeface.
  const scene = useProductMotion(
    demo || label
      ? props
      : { ...props, fontFamily: props.fontFamily ?? "sans-serif" },
  );
  const { frame, length } = scene;
  const tl = useTimeline(motionCursorTimeline, props, length, props.timing);

  const {
    units = "percent",
    pointerColor = "#fff",
    ring = true,
    size = 44,
    button = "Publish",
    confirmed = "Published",
  } = props;
  const points = cursorPoints(props)
    .map((p, i) => ({ ...p, frame: tl.get(`point:${i}`).start }))
    .sort((a, b) => a.frame - b.frame);
  const { x, y, age } = samplePointer(points, frame);
  const pointer = (
    <ProductPointer
      x={units === "px" && props.path?.length ? x : `${x}%`}
      y={units === "px" && props.path?.length ? y : `${y}%`}
      size={demo ? size : size * scene.scale}
      color={pointerColor}
      accent={props.accent ?? "#5865ef"}
      ring={ring}
      label={label}
      age={age}
      opacity={motionClamp(frame / 6)}
    />
  );
  if (!demo)
    return (
      <div
        style={{
          ...scene.type,
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 30,
        }}
      >
        {pointer}
      </div>
    );
  const done = age >= 0 && Number.isFinite(age);
  const press = Number.isFinite(age)
    ? motionEase((age + 4) / 4) * (1 - motionSpring(age / 9))
    : 0;
  return (
    <ProductStage scene={scene}>
      <div
        style={{
          position: "relative",
          width: 1060,
          height: 662,
          display: "grid",
          placeItems: "center",
        }}
      >
        <div
          style={{
            ...scene.panel,
            width: 368,
            height: 112,
            borderRadius: 31,
            padding: "0 37px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 18,
            fontSize: 38,
            fontWeight: 600,
            letterSpacing: "-.045em",
            transform: `scale(${1 - 0.07 * press})`,
          }}
        >
          <svg
            width="41"
            height="41"
            viewBox="0 0 32 32"
            fill="none"
            stroke={done ? "#38c78d" : scene.color}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              flexShrink: 0,
              transform: `scale(${done ? motionSpring(age / 12) : 1})`,
            }}
          >
            <path
              d={done ? "M5 16l7 7L27 8" : "M16 21V4m-7 7 7-7 7 7M5 21v5h22v-5"}
            />
          </svg>
          <span style={motionClip}>{done ? confirmed : button}</span>
        </div>
        {pointer}
      </div>
    </ProductStage>
  );
}
