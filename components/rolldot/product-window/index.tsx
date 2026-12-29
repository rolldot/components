"use client";
import type { ReactNode } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type ProductWindowId, productWindowTimeline } from "./timeline";
export interface ProductWindowProps extends ProductMotionProps {
  /** Your interface, placed in the clipped area below the top bar. It replaces the example chart. */
  children?: ReactNode;
  /** Top bar of the window: "app" shows the title, "browser" shows the address, "none" removes the bar. */
  chrome?: "app" | "browser" | "none";
  /** Text in the middle of the top bar. Only shown when chrome is "app". */
  title?: string;
  /** Text in the address field of the top bar. Only shown when chrome is "browser". */
  address?: string;
  /** Draws only the window, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Window width in pixels, before the stage scales it to fit. */
  width?: number;
  /** Height in pixels of the area below the top bar. */
  contentHeight?: number;
  /** Starting angle of the window in degrees. It turns flat during the zoom move. */
  tilt?: number;
  /** Size factor the window reaches at the end of the zoom move. 1 means no zoom. */
  zoom?: number;
  /** Length of the entrance, in frames at 30 fps, while the window rises and fades in. */
  enterFrames?: number;
  /** Length of the move after the entrance, in frames at 30 fps, while the window turns flat and zooms. */
  pushFrames?: number;

  /** Moves, trims or stretches single parts: "enter", "push". */
  timing?: Timing<ProductWindowId>;
}
export function ProductWindow(props: ProductWindowProps) {
  const scene = useProductMotion(props);
  const { frame, length } = scene;
  const tl = useTimeline(productWindowTimeline, props, length, props.timing);

  const {
    title = "Orbit",
    address = "app.orbit.example",
    chrome = "app",
    width = 1000,
    contentHeight = 510,
    tilt = -4,
    zoom = 1.04,
    inline = false,
    children,
  } = props;
  const { panel, dark, edge, muted } = scene;
  const accent = props.accent ?? (dark ? scene.accent : "#5865cd");
  const entry = tl.get("enter").progress(frame);
  const move = motionEase(tl.get("push").progress(frame));
  const header = chrome === "none" ? 0 : 64;
  const lift = motionSpring(entry);
  const reveal = motionEase((frame - 6) / 66);
  const values = [
    12, 23, 17, 29, 25, 31, 20, 19, 26, 34, 32, 28, 44, 37, 43, 32, 36, 39, 62,
    54, 49, 61, 65, 57, 51, 59, 71, 77, 74, 89, 82, 92,
  ];
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={width + 200}
      designHeight={contentHeight + header + 138}
    >
      <div
        style={{
          width,
          height: contentHeight + header,
          position: "relative",
          opacity: motionClamp(entry * 3),
          // Keep the same compositor layer as the camera settles to a flat view.
          willChange: tilt !== 0 || zoom !== 1 ? "transform" : undefined,
          transform: `perspective(2400px) translateY(${(1 - lift) * 95}px) rotateY(${tilt * (1 - move)}deg) rotateZ(${tilt * 0.55 * (1 - move)}deg) rotateX(${(1 - entry) * 9}deg) scale(${(0.93 + 0.07 * lift) * (1 + (zoom - 1) * move)})${scene.glide(entry < 1 || move < 1)}`,
        }}
      >
        <div
          style={{
            ...panel,
            position: "absolute",
            inset: 0,
            border: 0,
            borderRadius: 24,
            overflow: "hidden",
            boxShadow: `${panel.boxShadow},0 0 0 1px ${edge}, 0 0 0 8px ${edge}`,
          }}
        >
          {header > 0 && (
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: header,
                boxSizing: "border-box",
                borderBottom: `1px solid ${edge}`,
                background: dark ? "#ffffff04" : "#ffffff55",
                fontSize: 18,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 22,
                  display: "flex",
                  gap: 9,
                }}
              >
                {["#ff756f", "#ffc15b", "#5bd091"].map((c) => (
                  <span
                    key={c}
                    style={{
                      width: 13,
                      height: 13,
                      borderRadius: 20,
                      background: c,
                      boxShadow: "inset 0 1px 2px #fff5",
                    }}
                  />
                ))}
              </div>
              <div
                style={{
                  ...motionClip,
                  textAlign: "center",
                  maxWidth: "52%",
                  color: muted,
                  ...(chrome === "browser"
                    ? {
                        width: "50%",
                        fontSize: 16,
                        padding: "8px 18px",
                        borderRadius: 10,
                        background: edge,
                      }
                    : {}),
                }}
              >
                {chrome === "browser" ? address : title}
              </div>
              <svg
                width="26"
                height="24"
                viewBox="0 0 26 24"
                fill="none"
                stroke={muted}
                strokeWidth="1.6"
                style={{ position: "absolute", right: 23 }}
              >
                <rect x="3" y="4" width="20" height="16" rx="3" />
                <path d="M16 4v16" />
              </svg>
            </div>
          )}
          <div
            style={{
              position: "relative",
              width,
              height: contentHeight,
              overflow: "hidden",
            }}
          >
            {children !== undefined ? (
              children
            ) : (
              <div
                style={{
                  position: "relative",
                  width: 1000,
                  height: 510,
                  transformOrigin: "top left",
                  transform: `scale(${width / 1000},${contentHeight / 510})`,
                }}
              >
                <div style={{ position: "absolute", inset: "46px 54px 40px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 13,
                      fontSize: 23,
                      color: muted,
                    }}
                  >
                    <svg
                      width="25"
                      height="25"
                      viewBox="0 0 24 24"
                      stroke={accent}
                      fill="none"
                      strokeWidth="2"
                    >
                      <path d="M2 14h5l4-10 4 16 3-9h4" />
                    </svg>
                    Requests
                    <span style={{ marginLeft: "auto", fontSize: 18 }}>
                      Last 24 hours
                    </span>
                  </div>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 66,
                      letterSpacing: "-.06em",
                      marginTop: 16,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {Math.round(18432 * reveal).toLocaleString("en-US")}
                    <span
                      style={{
                        fontSize: 23,
                        letterSpacing: "-.03em",
                        color: dark ? "#70debb" : "#087761",
                        marginLeft: 22,
                        opacity: reveal,
                      }}
                    >
                      {"↗\ufe0e 18.4%"}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 220,
                      display: "flex",
                      gap: 8,
                      alignItems: "end",
                      marginTop: 30,
                      background: `repeating-linear-gradient(0deg, ${edge} 0px, transparent 1px, transparent 54px)`,
                    }}
                  >
                    {values.map((v, i) => (
                      <div
                        key={i}
                        style={{
                          flex: 1,
                          borderRadius: "6px 6px 0 0",
                          height: `${v * motionSpring((frame - 8 - i * 1.1) / 28)}%`,
                          background: `linear-gradient(180deg,${accent},transparent 145%)`,
                          boxShadow: "inset 0 1px 0 #fff6",
                        }}
                      />
                    ))}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 17,
                      color: muted,
                      marginTop: 18,
                    }}
                  >
                    {["00:00", "06:00", "12:00", "18:00", "Now"].map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
