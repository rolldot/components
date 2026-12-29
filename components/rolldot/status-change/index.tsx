"use client";

import {
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type StatusChangeId, statusChangeTimeline } from "./timeline";
export interface StatusChangeProps extends ProductMotionProps {
  /** Draws only the badge, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Badge text before the change starts. */
  initial?: string;
  /** Badge text next to the spinner while the work runs. */
  pending?: string;
  /** Badge text at the end. When empty, it reads "Live", "Failed" or "Done", based on outcome. */
  result?: string;
  /** Color and icon of the end state: check mark, cross or dot. */
  outcome?: "success" | "error" | "neutral";
  /** Time when the pending state starts to slide in, in frames at 30 fps. */
  changeAt?: number;
  /** Time when the result starts to replace the pending state, in frames at 30 fps. Always after changeAt. */
  settleAt?: number;
  /** CSS color of the end state. Replaces the color chosen by outcome. */
  resultColor?: string;
  /** Smallest badge width in pixels, before scaling. The badge grows with its longest text, up to 500 pixels. */
  width?: number;

  /** Moves, trims or stretches single parts: "pending", "result". */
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
          width: "max-content",
          minWidth: width,
          maxWidth: Math.max(width, 500),
          height: 58,
          overflow: "hidden",
          transform: `scale(${1 + 0.042 * Math.sin(Math.PI * last)})`,
          boxShadow: inline ? "none" : scene.panel.boxShadow,
        }}
      >
        {/* Unseen copies of the texts, so the badge is as wide as the longest. */}
        {values.map((text, i) => (
          <div
            key={`width:${i}`}
            aria-hidden="true"
            style={{
              height: 0,
              visibility: "hidden",
              whiteSpace: "nowrap",
              padding: "0 19px 0 54px",
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            {text}
          </div>
        ))}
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
