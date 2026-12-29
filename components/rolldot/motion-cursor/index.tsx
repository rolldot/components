"use client";

import {
  motionClamp,
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  cursorPoints,
  type MotionCursorId,
  type MotionPoint,
  motionCursorTimeline,
} from "./timeline";
export interface MotionCursorProps extends ProductMotionProps {
  /** Pointer stops `{ frame, x, y, click?, bend? }`, with frame in frames at 30 fps. Without it, a built-in click path runs. */
  path?: readonly MotionPoint[];
  /** Reads x and y of your path as percent of the parent or as pixels. "px" has no effect without a path. */
  units?: "percent" | "px";
  /** Pointer size in pixels. The name tag and click ripple grow with it. */
  size?: number;
  /** Fill color of the pointer arrow. */
  pointerColor?: string;
  /** Shows a ripple in the accent color at each click. */
  ring?: boolean;
  /** Name tag next to the pointer. Without it, no tag is shown. */
  label?: string;
  /** Time of the click in the built-in path, in frames at 30 fps. Ignored when you pass a path. */
  clickAt?: number;
  /** Shows a stage with an example button that reacts to the click. Turned off, only the pointer is drawn, as an overlay. */
  demo?: boolean;
  /** Text on the example button before the click. Only used with the demo. */
  button?: string;
  /** Text on the example button after the click, next to a green check. Only used with the demo. */
  confirmed?: string;

  /** Moves single path stops: "point:0", "point:1" and so on, in time order. Only "start" has an effect. */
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
            position: "relative",
            width: "max-content",
            minWidth: 368,
            maxWidth: 940,
            height: 112,
            borderRadius: 31,
            fontSize: 38,
            fontWeight: 600,
            letterSpacing: "-.045em",
            transform: `scale(${1 - 0.07 * press})`,
          }}
        >
          {/* Unseen copies of both texts, so the button is as wide as the longer one. */}
          {[button, confirmed].map((text, i) => (
            <div
              key={i}
              aria-hidden="true"
              style={{
                height: 0,
                visibility: "hidden",
                whiteSpace: "nowrap",
                padding: "0 39px 0 98px",
              }}
            >
              {text}
            </div>
          ))}
          <div
            style={{
              position: "absolute",
              inset: 0,
              padding: "0 37px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 18,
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
                d={
                  done ? "M5 16l7 7L27 8" : "M16 21V4m-7 7 7-7 7 7M5 21v5h22v-5"
                }
              />
            </svg>
            <span style={motionClip}>{done ? confirmed : button}</span>
          </div>
        </div>
        {pointer}
      </div>
    </ProductStage>
  );
}
