"use client";
import type { CSSProperties } from "react";
import {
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
import { type OnboardingFlowId, onboardingFlowTimeline } from "./timeline";

export interface OnboardingFlowProps extends ProductMotionProps {
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Shows or hides the animated mouse pointer. */
  showPointer?: boolean;
  /** Product name next to the logo mark. */
  brand?: string;
  /** Question above the two options. */
  heading?: string;
  /** Label of the first option. */
  personal?: string;
  /** Label of the second option. */
  team?: string;
  /** Option that gets picked. */
  choice?: "personal" | "team";
  /** Label of the button that creates the workspace. */
  action?: string;
  /** Workspace name on the final screen. */
  workspace?: string;
  /** Line under the workspace name on the final screen. */
  result?: string;
  /** Moves, trims or stretches single parts: "enter", "select", "submit", "build", "ready". */
  timing?: Timing<OnboardingFlowId>;
}

const center: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
const sheet: CSSProperties = {
  position: "absolute",
  boxSizing: "border-box",
  boxShadow: "0 10px 24px #25116e40,inset 0 1px 2px #fff",
  borderRadius: 18,
  background: "#fff",
};
function Folder({
  accent,
  open,
  progress,
  ready,
}: {
  accent: string;
  open: number;
  progress: number;
  ready: number;
}) {
  const lift = motionSpring(progress);
  return (
    <div
      style={{
        position: "absolute",
        inset: "12px auto 12px 12px",
        width: 442,
        borderRadius: 26,
        overflow: "hidden",
        background: `radial-gradient(ellipse at 82% 98%,#ffcdb8,transparent 58%),radial-gradient(ellipse at 24% 20%,#ffffff90,transparent 66%),linear-gradient(148deg,${accent},#9992fe 68%,#dbd6ff)`,
      }}
    >
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            width: 560 + i * 66,
            height: 340 + i * 62,
            borderRadius: "100%",
            left: -59 - 33 * i,
            top: 82 - 31 * i,
            border: "1px solid #fff4",
            transform: `rotate(${-35 + 10 * progress}deg)`,
            boxShadow: "inset 4px 12px 35px #ffffff18",
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          left: 89,
          top: 201,
          width: 264,
          height: 182,
          transform: `perspective(1000px) rotateY(${-13 + 19 * progress}deg) rotateZ(${-7 + 10 * lift - 6 * ready}deg) translateY(${25 * (1 - open) - 14 * ready}px)`,
          filter: "drop-shadow(0 26px 28px #27188b44)",
        }}
      >
        <div style={{ ...sheet, inset: 0, background: accent }} />
        <div
          style={{
            position: "absolute",
            top: -20,
            left: 0,
            width: 118,
            height: 40,
            background: accent,
            borderRadius: "16px 16px 0 0",
            transform: "skewX(20deg)",
            transformOrigin: "bottom",
          }}
        />
        <div
          style={{
            ...sheet,
            width: 142,
            height: 178,
            left: 25,
            top: 5,
            padding: 10,
            transform: `translate(${-23 * open}px,${-92 * open + 45 * lift - 44 * ready}px) rotate(${-16 * open}deg)`,
          }}
        >
          <div
            style={{
              height: 112,
              position: "relative",
              overflow: "hidden",
              background: "linear-gradient(#ff9968,#ffeabf)",
              borderRadius: 11,
            }}
          >
            <svg viewBox="0 0 122 112" aria-hidden="true">
              <circle cx="79" cy="37" r="20" fill="#fff5c3" />
              <path d="M0 74 40 39 85 81 122 43V112H0Z" fill="#e67659" />
              <path d="M0 101 29 92 72 62 122 94V112H0Z" fill="#872e56" />
            </svg>
          </div>
        </div>
        <div
          style={{
            ...sheet,
            width: 160,
            height: 192,
            left: 85,
            top: 4,
            padding: 21,
            transform: `translate(${20 * open}px,${-110 * open + 54 * lift - 62 * ready}px) rotate(${12 * open}deg)`,
          }}
        >
          <div
            style={{
              background: "#2c2d4d",
              borderRadius: 5,
              width: 65,
              height: 9,
              marginBottom: 15,
            }}
          />
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                ...center,
                gap: 10,
                marginBottom: 11,
                justifyContent: "start",
              }}
            >
              <div
                style={{
                  ...center,
                  background: accent,
                  width: 19,
                  height: 19,
                  borderRadius: 7,
                }}
              >
                <svg width={14} viewBox="0 0 14 14" aria-hidden="true">
                  <path
                    d="M2 7 6 11 12 3"
                    fill="none"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1 - motionEase(progress * 3 - i)}
                  />
                </svg>
              </div>
              <div
                style={{
                  background: "#d3d4e3",
                  width: 79 - 8 * i,
                  height: 7,
                  borderRadius: 4,
                }}
              />
            </div>
          ))}
        </div>
        <div
          style={{
            ...sheet,
            inset: "20px -7px -1px -7px",
            background: `linear-gradient(160deg,#ffffff7a,#ffffff06),${accent}`,
            transformOrigin: "bottom",
            transform: `perspective(540px) rotateX(${-17 * open + 14 * lift - 10 * ready}deg)`,
            border: "1px solid #ffffff94",
            ...center,
          }}
        >
          <svg width={65} viewBox="0 0 80 80" aria-hidden="true">
            <g transform={`rotate(${progress * 120} 40 40)`}>
              <path
                d="M68.26 33.48A29 29 0 1 1 46.53 11.74"
                stroke="#fff"
                strokeWidth={6}
                strokeLinecap="round"
                fill="none"
              />
              <circle cx={60.51} cy={19.49} r={7} fill="#fff" />
            </g>
          </svg>
        </div>
      </div>
      {[
        [47, 137, 35],
        [357, 120, 21],
        [340, 346, 48],
        [99, 414, 16],
      ].map(([x, y, size], i) => (
        <svg
          key={x}
          width={size}
          viewBox="0 0 40 40"
          style={{
            position: "absolute",
            left: x,
            top: y,
            transform: `rotate(${progress * 90}deg) scale(${open * (0.78 + 0.18 * Math.sin(i + progress * 6) + ready * 0.3)})`,
          }}
          aria-hidden="true"
        >
          <path
            fill="white"
            d="M20 0Q21 19 40 20Q21 21 20 40Q19 21 0 20Q19 19 20 0"
          />
        </svg>
      ))}
    </div>
  );
}

export function OnboardingFlow(props: OnboardingFlowProps) {
  const {
    brand = "Orbit",
    heading = "Who’s joining?",
    personal = "Just me",
    team = "My team",
    choice = "team",
    action = "Create workspace",
    workspace = "Studio North",
    result = "Your workspace is ready.",
    accent = "#6354e5",
  } = props;
  const scene = useProductMotion({
    ...props,
    accent,
    theme: props.theme ?? "light",
  });
  const { frame, length, dark, muted, edge } = scene;
  const tl = useTimeline(onboardingFlowTimeline, props, length, props.timing);
  const at = (id: OnboardingFlowId) => tl.get(id).progress(frame);
  const enter = at("enter"),
    select = at("select"),
    submit = at("submit"),
    build = at("build"),
    ready = at("ready");
  const open = motionSpring(enter * 1.6),
    selected = motionEase(select * 3),
    hide = motionEase(submit),
    finish = motionEase(ready * 2.7),
    index = choice === "personal" ? 0 : 1;
  const y = 231 + index * 87;
  const pointer = samplePointer(
    [
      { frame: 0, x: 1010, y: 433 },
      { frame: 34, x: 832, y },
      { frame: 38, x: 832, y, click: true },
      { frame: 49, x: 832, y },
      { frame: 67, x: 766, y: 427, bend: -0.14 },
      { frame: 70, x: 766, y: 427, click: true },
      { frame: 87, x: 860, y: 470 },
    ],
    enter * 38 + select * 32 + submit * 14 + build * 28 + ready * 38,
  );
  return (
    <ProductStage scene={scene} inline={props.inline}>
      <div
        style={{
          ...scene.panel,
          width: 980,
          height: 532,
          position: "relative",
          borderRadius: 38,
          background: dark ? "#161625" : "#fff",
          transform: `scale(${0.91 + 0.09 * open + 0.025 * selected - 0.025 * finish})`,
        }}
      >
        <Folder accent={accent} open={open} progress={build} ready={finish} />
        <div style={{ position: "absolute", left: 510, top: 55, width: 410 }}>
          <div
            style={{ ...center, justifyContent: "space-between", height: 36 }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                fontSize: 27,
                fontWeight: 700,
                gap: 10,
                minWidth: 0,
              }}
            >
              <svg
                width={32}
                height={32}
                viewBox="0 0 80 80"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              >
                <path
                  d="M68.26 33.48A29 29 0 1 1 46.53 11.74"
                  stroke={accent}
                  strokeWidth={7}
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx={60.51} cy={19.49} r={7.5} fill={accent} />
              </svg>
              <span style={motionClip}>{brand}</span>
            </div>
            <div style={{ display: "flex", gap: 6, marginLeft: 16 }}>
              {[1, selected, build].map((p, i) => (
                <div
                  key={i}
                  style={{
                    height: 7,
                    width: 32,
                    borderRadius: 10,
                    background: edge,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${p * 100}%`,
                      height: "100%",
                      background: accent,
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div
            style={{
              opacity: 1 - motionEase(hide * 2),
              transform: `translateY(${-24 * hide}px)`,
            }}
          >
            <div
              style={{
                ...motionClip,
                fontWeight: 650,
                letterSpacing: "-.055em",
                fontSize: Math.min(49, 740 / Math.max(1, heading.length)),
                margin: "33px 0 18px",
                height: 56,
              }}
            >
              {heading}
            </div>
            {[personal, team].map((label, i) => {
              const active = i === index && selected > 0;
              return (
                <div
                  key={i}
                  style={{
                    ...center,
                    justifyContent: "start",
                    height: 74,
                    marginBottom: 13,
                    padding: "0 22px",
                    gap: 18,
                    borderRadius: 18,
                    boxSizing: "border-box",
                    background: active
                      ? `color-mix(in srgb,${accent} 10%, transparent)`
                      : undefined,
                    border: `2px solid ${active ? accent : edge}`,
                    transform: `scale(${1 - (i === index ? 0.024 * Math.sin(Math.PI * selected) : 0)})`,
                  }}
                >
                  <svg
                    width={34}
                    viewBox="0 0 34 32"
                    style={{ flexShrink: 0 }}
                    fill="none"
                    stroke={active ? accent : muted}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <g transform={i ? "translate(-4)" : "translate(0)"}>
                      <circle cx={16} cy={10} r={5.5} />
                      <path d="M5 27C5 16 27 16 27 27Z" />
                    </g>
                    {i === 1 && (
                      <path d="M21 5a5 5 0 0 1 0 10m3 4q8 1 8 8h-4" />
                    )}
                  </svg>
                  <div
                    style={{
                      ...motionClip,
                      fontSize: 25,
                      fontWeight: 580,
                      flex: 1,
                    }}
                  >
                    {label}
                  </div>
                  <div
                    style={{
                      ...center,
                      width: 21,
                      height: 21,
                      borderRadius: 20,
                      border: `2px solid ${active ? accent : edge}`,
                    }}
                  >
                    <div
                      style={{
                        width: 13,
                        height: 13,
                        borderRadius: 15,
                        background: accent,
                        transform: `scale(${i === index ? selected : 0})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
            <div
              style={{
                ...center,
                boxSizing: "border-box",
                height: 72,
                marginTop: 30,
                gap: 16,
                background: selected ? accent : edge,
                color: selected ? "white" : muted,
                fontSize: 24,
                fontWeight: 600,
                borderRadius: 18,
                padding: "0 20px",
                transform: `scale(${1 - 0.04 * Math.sin(Math.PI * submit)})`,
              }}
            >
              <span style={motionClip}>{action}</span>
              <svg
                width={24}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 12H21M14 5L21 12L14 19" />
              </svg>
            </div>
          </div>
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 108,
              textAlign: "center",
              opacity: motionEase(hide * 2 - 1),
              transform: `translateY(${50 * (1 - finish)}px)`,
            }}
          >
            <svg
              style={{ display: "block", margin: "0 auto" }}
              width={112}
              viewBox="0 0 100 100"
              aria-hidden="true"
            >
              <circle
                cx="50"
                cy="50"
                r="43"
                fill={accent}
                fillOpacity={finish}
                stroke={edge}
                strokeWidth={6}
              />
              <circle
                cx="50"
                cy="50"
                r="43"
                fill="none"
                stroke={accent}
                strokeWidth={6}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - build}
                transform="rotate(-90 50 50)"
              />
              <path
                d="M29 51 44 66 73 35"
                fill="none"
                stroke="white"
                strokeWidth={7}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - motionEase(ready * 3 - 0.4)}
                opacity={finish}
              />
            </svg>
            <div style={{ opacity: finish }}>
              <div
                style={{
                  ...motionClip,
                  fontSize: Math.min(52, 730 / Math.max(1, workspace.length)),
                  fontWeight: 650,
                  letterSpacing: "-.06em",
                  margin: "24px 0 12px",
                }}
              >
                {workspace}
              </div>
              <div style={{ ...motionClip, fontSize: 25, color: muted }}>
                {result}
              </div>
            </div>
          </div>
        </div>
        {props.showPointer !== false && (
          <ProductPointer
            {...pointer}
            size={38}
            accent={accent}
            opacity={motionEase(enter * 3) * (1 - hide)}
          />
        )}
      </div>
    </ProductStage>
  );
}
