"use client";

import {
  type ProductMotionProps,
  useProductMotion,
  ProductStage,
  motionEase,
  motionSpring,
  motionClip,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type StatusChangeId, statusChangeTimeline } from "./timeline";
export interface StatusChangeProps extends ProductMotionProps {
  inline?: boolean;
  initial?: string;
  pending?: string;
  result?: string;
  outcome?: "success" | "error" | "neutral";
  changeAt?: number;
  settleAt?: number;
  resultColor?: string;
  width?: number;

  timing?: Timing<StatusChangeId>;
}
export function StatusChange(props: StatusChangeProps) {
  const scene = useProductMotion(props);
  const { frame, length } = scene;
  const tl = useTimeline(statusChangeTimeline, props, length, props.timing);

  const {
    inline = false,
    initial = "Queued",
    pending = "Deploying",
    outcome = "success",

    width = 200,
  } = props;
  const a = tl.get("pending"),
    b = tl.get("result");
  const { dark, muted, accent, edge } = scene;
  const first = motionEase(a.progress(frame)),
    last = motionEase(b.progress(frame));
  const finalColor =
    props.resultColor ??
    (outcome === "neutral"
      ? muted
      : outcome === "success"
        ? dark
          ? "#63e8b3"
          : "#058052"
        : dark
          ? "#ff8b86"
          : "#c43333");
  const result =
    props.result ||
    (outcome === "error" ? "Failed" : outcome === "neutral" ? "Done" : "Live");
  const values = [initial, pending, result],
    tones = [muted, props.accent ?? (dark ? accent : "#4e50bc"), finalColor];
  return (
    <ProductStage scene={scene} inline={inline} zoom={2.25}>
      <div
        style={{
          ...scene.panel,
          position: "relative",
          borderRadius: 90,
          width,
          height: 58,
          overflow: "hidden",
          transform: `scale(${1 + 0.042 * Math.sin(Math.PI * last)})`,
          boxShadow: inline ? "none" : scene.panel.boxShadow,
        }}
      >
        {values.map((text, i) => {
          const visible = [1 - first, first * (1 - last), last][i];
          if (!visible) return null;
          const y =
            [-first, 1 - first - last, 1 - motionSpring(b.progress(frame))][i] *
            26;
          return (
            <div key={i} style={{ position: "absolute", inset: 0 }}>
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: tones[i],
                  opacity: visible * 0.09,
                  border: `1px solid ${edge}`,
                  borderRadius: 90,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "0 17px",
                  gap: 10,
                  fontSize: 22,
                  fontWeight: 600,
                  color: tones[i],
                  opacity: visible,
                  transform: `translateY(${y}px)${scene.glide(visible < 1)}`,
                }}
              >
                <svg
                  width="25"
                  height="25"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    flexShrink: 0,
                    transform:
                      i === 1
                        ? `rotate(${(frame - a.start) * 13}deg)`
                        : undefined,
                  }}
                >
                  {i === 1 ? (
                    <>
                      <circle cx="12" cy="12" r="9" opacity=".22" />
                      <path d="M12 3a9 9 0 0 1 9 9" />
                    </>
                  ) : i === 0 || outcome === "neutral" ? (
                    <>
                      <circle cx="12" cy="12" r="9" opacity=".28" />
                      <circle
                        cx="12"
                        cy="12"
                        r="4"
                        fill="currentColor"
                        stroke="none"
                      />
                    </>
                  ) : (
                    <>
                      <circle
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="none"
                        fill="currentColor"
                      />
                      <path
                        d={
                          outcome === "success"
                            ? "M7 12l3.5 3.5L17 9"
                            : "M9 9l6 6m0-6-6 6"
                        }
                        stroke={dark ? "#14201e" : "white"}
                        pathLength="1"
                        strokeDasharray="1"
                        strokeDashoffset={1 - last}
                      />
                    </>
                  )}
                </svg>
                <span style={motionClip}>{text}</span>
              </div>
            </div>
          );
        })}
      </div>
    </ProductStage>
  );
}
