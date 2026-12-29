"use client";
import type { ReactNode } from "react";
import {
  abs,
  center,
  ease,
  fill,
  fit,
  Icon,
  Mark,
  type MobileProps,
  MobileStage,
  range,
  row,
  smooth,
  title,
  useMobileFrame,
} from "@/lib/rolldot/mobile-scene";
import { type TouchGestureId, touchGestureTimeline } from "./timeline";

function Touch({ f, x, y }: { f: number; x: number; y: number }) {
  const t = smooth(f, -6, 6),
    out = smooth(f, 1, 14);
  return (
    <div
      style={{
        ...abs(x - 23, y - 23, 46, 46),
        zIndex: 15,
        borderRadius: 50,
        boxShadow: "0 2px 10px #0e122332,inset 0 0 5px #fff",
        border: "2px solid white",
        background: "#ffffff75",
        opacity: t * (1 - out),
        transform: `scale(${0.8 + out * 0.6})`,
      }}
    >
      <div
        style={{
          ...fill,
          borderRadius: 50,
          border: "1px solid white",
          transform: `scale(${1 + out})`,
        }}
      />
    </div>
  );
}
function SwipeTouch({
  f,
  x = 327,
  y = 501,
  toX = 80,
  toY = 501,
}: {
  f: number;
  x?: number;
  y?: number;
  toX?: number;
  toY?: number;
}) {
  const delta = smooth(f, 29, 31);
  return (
    <div
      style={{
        ...abs(x + (toX - x) * delta, y + (toY - y) * delta, 43, 43),
        border: "2px solid white",
        background: "#ffffff88",
        borderRadius: 45,
        boxShadow: "0 4px 14px #0003",
        opacity: smooth(f, 20, 9) - smooth(f, 55, 10),
      }}
    />
  );
}

export interface TouchGestureProps extends MobileProps<TouchGestureId> {
  /** "tap" presses and lifts, "swipe" drags to the end point, "hold" presses while a ring fills. */
  gesture?: "tap" | "swipe" | "hold";
  /** Horizontal center of the touch dot in pixels of a 1920 x 1080 scene, or of the parent when inline. */
  x?: number;
  /** Vertical center of the touch dot in pixels of a 1920 x 1080 scene, or of the parent when inline. */
  y?: number;
  /** Horizontal end point of the drag in pixels. Used only when the gesture is "swipe". */
  toX?: number;
  /** Vertical end point of the drag in pixels. Used only when the gesture is "swipe". */
  toY?: number;
  /** Diameter of the touch dot in pixels, at least 2. */
  size?: number;
  /** Adds a ring around the touch dot that spreads out when the finger lifts. */
  ring?: boolean;
  /** Draws only your children and the touch dot, without stage, background or trip card. */
  inline?: boolean;
  /** City on the built-in trip card. Not shown with children or inline. */
  destination?: string;
  /** Confirmation on the built-in trip card after the gesture. Not shown with children or inline. */
  result?: string;
  /** Your own content under the touch dot. It replaces the built-in trip card. */
  children?: ReactNode;
}

function TripAction({
  f,
  gesture,
  destination,
  result,
  accent,
  release,
}: {
  f: number;
  gesture: TouchGestureProps["gesture"];
  destination: string;
  result: string;
  accent: string;
  release: number;
}) {
  const enter = ease(f, -5, 35),
    slide = gesture === "swipe" ? smooth(f, 45, 35) : 0,
    done = ease(f, release, 18);
  const instruction =
    gesture === "swipe"
      ? "Slide to save"
      : gesture === "hold"
        ? "Hold to save"
        : "Tap to save";
  return (
    <div
      style={{
        ...abs(354, 237, 1212, 606),
        transform: `perspective(2400px) translateY(${120 * (1 - enter)}px) rotateX(${12 * (1 - enter)}deg)`,
        background: "linear-gradient(135deg,#27354a,#0c192c 55%,#111e33)",
        borderRadius: 79,
        boxShadow:
          "inset 0 2px 3px #ffffff38,0 48px 98px -28px #161f3866,0 4px 9px #0e284021",
        overflow: "hidden",
        color: "white",
      }}
    >
      <div
        style={{
          ...abs(545, -380, 1100, 1100),
          transform: `rotate(${f * 0.1}deg)`,
          opacity: 0.13,
        }}
      >
        {range(21).map((i) => (
          <div
            key={i}
            style={{
              ...fill,
              borderRadius: "46%",
              border: "1.5px solid #fff",
              transform: `rotate(${3 * i}deg) scale(${1 - 0.031 * i})`,
            }}
          />
        ))}
      </div>
      <div style={{ ...abs(81, 66, 1050), ...row }}>
        <div style={{ ...center, gap: 16, fontSize: 35, ...title }}>
          <Mark color={accent} size={44} />
          Ostway
        </div>
        <div
          style={{
            ...center,
            gap: 13,
            fontSize: 28,
            fontWeight: 500,
            color: "#e1e9fa",
          }}
        >
          <Icon kind="rail" size={35} />
          EC 35
        </div>
      </div>
      <div
        style={{
          ...abs(82, 159, 1048, 111),
          ...row,
          ...title,
          fontSize: Math.min(89, fit(destination, 89, 422)),
        }}
      >
        Zürich
        <div style={{ ...center, flex: 1, margin: "0 42px", gap: 0 }}>
          <span
            style={{
              width: 16,
              height: 16,
              borderRadius: 18,
              background: "white",
            }}
          />
          <div
            style={{ height: 2, flex: 1, borderTop: "3px dashed #96a4b9" }}
          />
          <Icon kind="arrow" size={45} />
        </div>
        {destination}
      </div>
      <div
        style={{
          ...abs(84, 301, 1044),
          ...row,
          fontSize: 32,
          color: "#c4d2e6",
          fontWeight: 500,
        }}
      >
        <span>09:33</span>
        <span>3h 17m · Direct</span>
        <span>12:50</span>
      </div>
      <div
        style={{
          ...abs(80, 404, 1052, 133),
          borderRadius: 80,
          background: "#070f1eab",
          boxShadow: "inset 0 2px 8px #0005,0 1px 2px #fff3",
          overflow: "hidden",
          ...center,
        }}
      >
        <div
          style={{
            ...fill,
            background: accent,
            opacity: 0.26 * slide * (1 - done),
            transform: `translateX(${(slide - 1) * 100}%)`,
          }}
        />
        <div
          style={{
            ...title,
            fontSize: 42,
            color: "#e6eefb",
            opacity:
              (1 - done) *
              (1 - smooth(f, 46, 13) * Number(gesture === "swipe")),
          }}
        >
          {instruction}
        </div>
        <div
          style={{
            ...abs(12 + 919 * slide, 12, 109, 109),
            ...center,
            borderRadius: 75,
            background: accent,
            opacity: 1 - done,
            boxShadow: "inset 0 2px 4px #fff6,0 6px 21px #0005",
          }}
        >
          <Icon kind={gesture === "swipe" ? "arrow" : "heart"} size={48} />
        </div>
        <div
          style={{
            ...fill,
            ...center,
            gap: 19,
            opacity: done,
            background: "#143d36",
            color: "#abf9da",
            transform: `translateY(${(1 - done) * 84}px)`,
            ...title,
            fontSize: fit(result, 44, 875),
          }}
        >
          <Icon kind="check" size={46} />
          {result}
        </div>
      </div>
    </div>
  );
}

export function TouchGesture(props: TouchGestureProps) {
  const { f } = useMobileFrame(props, touchGestureTimeline);
  const {
    gesture = "swipe",
    accent = "#ff572c",
    size = 76,
    ring = true,
    inline = false,
    destination = "Milan",
    result = "Trip saved",
    children,
  } = props;
  const demo = !inline && children === undefined;
  const x = props.x ?? (demo ? 500 : 960),
    y = props.y ?? (demo ? 707.5 : 540);
  const toX = props.toX ?? (demo ? 1419 : x + 365),
    toY = props.toY ?? y;
  const slide = gesture === "swipe" ? smooth(f, 45, 35) : 0;
  const release = gesture === "tap" ? 46 : 80;
  const down = smooth(f, 30, 15),
    up = smooth(f, release, 16);
  const diameter = Math.max(2, size);
  const indicator = (
    <div
      style={{
        ...abs(
          x + (toX - x) * slide - diameter / 2,
          y + (toY - y) * slide - diameter / 2,
          diameter,
          diameter,
        ),
        borderRadius: "50%",
        pointerEvents: "none",
        zIndex: 25,
        background: "#ffffff80",
        border: "3px solid white",
        boxShadow: "0 4px 18px #04132855,inset 0 0 9px #fffd",
        opacity: down * (1 - up),
        transform: `scale(${1.25 - down * 0.38 + up * 0.36})`,
      }}
    >
      {ring && (
        <div
          style={{
            ...fill,
            borderRadius: "50%",
            border: "2px solid white",
            transform: `scale(${1 + up * 1.1})`,
          }}
        />
      )}
      {gesture === "hold" && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          style={{
            ...abs(
              -diameter * 0.25,
              -diameter * 0.25,
              1.5 * diameter,
              1.5 * diameter,
            ),
            transform: "rotate(-90deg)",
          }}
        >
          <circle
            cx={50}
            cy={50}
            r={46}
            fill="none"
            stroke={accent}
            strokeWidth={4}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - smooth(f, 45, 35)}
          />
        </svg>
      )}
    </div>
  );
  if (inline)
    return (
      <>
        {children}
        {indicator}
      </>
    );
  return (
    <MobileStage
      scale={props.scale}
      fontFamily={props.fontFamily}
      background={
        props.background ??
        "radial-gradient(ellipse at 42% 25%,#fff,#d5e0ee 99%)"
      }
    >
      {demo ? (
        <TripAction
          f={f}
          gesture={gesture}
          destination={destination}
          result={result}
          accent={accent}
          release={release}
        />
      ) : (
        children
      )}
      {indicator}
    </MobileStage>
  );
}
export { Touch, SwipeTouch };
