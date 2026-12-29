"use client";

import type { CSSProperties } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type ActionFocusId, actionFocusTimeline } from "./timeline";

export interface ActionFocusProps extends ProductMotionProps {
  /** Title of the pull request in the review window. */
  title?: string;
  /** File name above the code changes. */
  file?: string;
  /** Label of the button before it is pressed. Long labels get smaller. */
  action?: string;
  /** Label on the button and in the status after the press. */
  result?: string;
  /** How far the camera moves in on the button, as a scale factor. Clamped to 1 to 3.8. */
  zoom?: number;
  /** Length of the whole move in frames at 30 fps: zoom in, press and zoom back out. */
  duration?: number;
  /** Moves, trims or stretches single parts: "focus", "cursor", "press", "confirm", "return". */
  timing?: Timing<ActionFocusId>;
}

const row: CSSProperties = { display: "flex", alignItems: "center", gap: 12 };

const mono: CSSProperties = {
  fontFamily: '"SFMono-Regular",Consolas,"Liberation Mono",monospace',
  letterSpacing: "-.02em",
};
const fill: CSSProperties = { position: "absolute", inset: 0 };
function Check({ progress = 1 }: { progress?: number }) {
  return (
    <svg
      aria-hidden="true"
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      <circle cx="12" cy="12" r="9.5" opacity={0.55 + 0.45 * progress} />
      <path
        d="M7.8 12.2 10.7 15.1 16.4 9"
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset={1 - progress}
      />
    </svg>
  );
}

export function ActionFocus(props: ActionFocusProps) {
  const {
    title = "Retry failed deliveries",
    file = "delivery.ts",
    action = "Approve",
    result = "Approved",
    accent = "#7254ed",
    zoom = 3.2,
  } = props;
  const scene = useProductMotion({
    ...props,
    accent,
    background:
      props.background ??
      (props.theme === "light"
        ? "linear-gradient(145deg,#c1ccdc,#ecf0fb 45%,#a2acc4)"
        : "linear-gradient(145deg,#292e42,#090b13 42%,#05060b)"),
  });
  const { dark, muted, edge, frame } = scene;
  const timeline = useTimeline(
    actionFocusTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: ActionFocusId) => timeline.get(id).progress(frame);
  const focus =
    motionEase(progress("focus")) * (1 - motionEase(progress("return")));
  const pointer = motionEase(progress("cursor"));
  const press = Math.sin(Math.PI * progress("press")) ** 2;
  const confirmed = motionEase(progress("confirm"));
  const green = dark ? "#70deb3" : "#157451";
  const red = dark ? "#f599a5" : "#b83951";
  const rule = `1px solid ${edge}`;
  const tint = (opacity: number) =>
    `color-mix(in srgb, ${accent} ${opacity}%, transparent)`;
  const status = confirmed >= 0.5 ? result : "In review";
  // Camera origin and button share a single anchor on the review surface.
  const x = 820,
    y = 495;
  const magnification = Math.min(3.8, Math.max(1, zoom)) ** focus;
  const sweep =
    0.15 +
    progress("focus") * 0.48 +
    progress("cursor") * 0.18 -
    progress("return") * 0.56;
  const travel = press * 5.2 - pointer * (1 - confirmed) * 1.5;
  const good = confirmed >= 0.5;
  const panel = dark ? "#12151e" : "#f5f8ff";
  const metal = dark ? "#343949" : "#d4d9e8";
  const keyword = dark ? "#cbacff" : "#7535af";
  const num = dark ? "#ffbd89" : "#a44515";
  const code = [
    [
      18,
      18,
      <>
        <span style={{ color: keyword }}>export const</span> delivery = {"{"}
      </>,
    ],
    [
      19,
      19,
      <>
        {"  "}timeout: <span style={{ color: num }}>5000</span>,
      </>,
    ],
    [
      20,
      null,
      <>
        {"  "}retries:{" "}
        <span style={{ background: "#ff596333", color: red }}>0</span>,
      </>,
    ],
    [
      null,
      20,
      <>
        {"  "}retries:{" "}
        <span style={{ background: "#3ae9ad33", color: green }}>3</span>,
      </>,
    ],
    [
      null,
      21,
      <>
        {"  "}backoff: <span style={{ color: green }}>{'"exponential"'}</span>,
      </>,
    ],
    [
      21,
      22,
      <>
        {"  "}jitter: <span style={{ color: num }}>true</span>,
      </>,
    ],
    [22, 23, "};"],
  ] as const;
  return (
    <ProductStage scene={scene} designWidth={1160} designHeight={652}>
      <div
        style={{
          width: 980,
          height: 550,
          position: "relative",
          transformOrigin: `${x}px ${y}px`,
          transform: `translate(${(490 - x) * focus}px,${(275 - y) * focus - 10 * Math.sin(Math.PI * focus)}px) scale(${magnification}) perspective(1050px) rotateZ(${-12 * focus}deg) rotateY(${-21 * focus}deg) rotateX(${24 * focus}deg)`,
        }}
      >
        <div
          style={{
            ...fill,
            inset: -6,
            borderRadius: 29,
            background: `linear-gradient(${135 + focus * 35}deg,#ffffff95,${metal} 17%,${panel} 49%,${metal} 83%,#ffffff72)`,
            boxShadow: `0 36px 64px -10px ${dark ? "#000d" : "#16244350"},0 7px 10px #0004, inset 0 1px 1px #fff9,inset 0 -2px 3px #0006`,
          }}
        />
        <div
          style={{
            ...fill,
            overflow: "hidden",
            borderRadius: 24,
            background: `linear-gradient(125deg,${dark ? "#242937" : "#fff"},${panel} 65%)`,
            boxShadow: "0 0 0 1px #0004,inset 0 1px 1px #ffffff42",
          }}
        >
          <div style={{ opacity: 1 - focus * 0.65 }}>
            <div
              style={{
                ...row,
                height: 58,
                padding: "0 28px",
                borderBottom: rule,
                background: dark ? "#ffffff05" : "#17214505",
                color: muted,
                fontSize: 17,
              }}
            >
              <svg
                aria-hidden="true"
                width="25"
                height="25"
                viewBox="0 0 24 24"
                fill="none"
                stroke={scene.color}
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="5" cy="5" r="2.5" />
                <circle cx="5" cy="19" r="2.5" />
                <circle cx="19" cy="19" r="2.5" />
                <path d="M5 8v8M19 16v-6a5 5 0 0 0-5-5h-3m3-3-3 3 3 3" />
              </svg>
              <span style={{ color: scene.color }}>Pull requests</span> /{" "}
              <span style={mono}>#182</span>
              <div
                style={{
                  ...row,
                  marginLeft: "auto",
                  fontSize: 15,
                  ...mono,
                  gap: 9,
                }}
              >
                <span
                  style={{ border: rule, borderRadius: 6, padding: "4px 9px" }}
                >
                  main
                </span>
                <svg
                  aria-hidden="true"
                  width="22"
                  height="16"
                  viewBox="0 0 22 16"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="1.6"
                >
                  <path d="M21 8H2l6-6M2 8l6 6" />
                </svg>
                <span
                  style={{
                    border: rule,
                    borderRadius: 6,
                    padding: "4px 9px",
                    color: scene.color,
                  }}
                >
                  fix/retries
                </span>
              </div>
            </div>
            <div style={{ ...row, height: 85, padding: "0 30px", gap: 25 }}>
              <span
                style={{
                  ...motionClip,
                  fontSize: 36,
                  fontWeight: 600,
                  letterSpacing: "-.045em",
                  flex: 1,
                }}
              >
                {title}
              </span>
              <div
                style={{
                  ...row,
                  fontSize: 17,
                  maxWidth: 260,
                  color: good ? green : scene.color,
                }}
              >
                <span
                  style={{
                    width: 9,
                    height: 9,
                    flexShrink: 0,
                    borderRadius: 9,
                    background: good ? green : "#f4be60",
                    boxShadow: `0 0 0 4px ${good ? "#68e0b522" : "#ffba451e"},0 0 12px ${good ? "#68e0b555" : "#ffba453d"}`,
                  }}
                />
                <span style={motionClip}>{status}</span>
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "266px minmax(0,1fr)",
                gap: 22,
                margin: "0 29px",
              }}
            >
              <div style={{ position: "relative", paddingRight: 12 }}>
                <div style={{ ...row, height: 46, color: muted, fontSize: 18 }}>
                  Checks
                  <span style={{ marginLeft: "auto", ...mono, fontSize: 15 }}>
                    {good ? 4 : 3}/4
                  </span>
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: 15,
                    top: 69,
                    width: 2,
                    height: 169,
                    background: `linear-gradient(${green} 60%,${good ? green : muted})`,
                    opacity: 0.45,
                  }}
                />
                {["Build", "Unit tests", "Preview", "Code review"].map(
                  (item, i) => (
                    <div
                      key={item}
                      style={{
                        ...row,
                        height: 55,
                        fontSize: 20,
                        position: "relative",
                      }}
                    >
                      <span
                        style={{
                          display: "grid",
                          placeItems: "center",
                          width: 32,
                          height: 32,
                          borderRadius: 17,
                          background: panel,
                          color: i === 3 && !good ? muted : green,
                          boxShadow: "inset 0 1px 4px #0002,0 1px 0 #ffffff17",
                        }}
                      >
                        <Check progress={i === 3 ? confirmed : 1} />
                      </span>
                      {item}
                      <span
                        style={{
                          marginLeft: "auto",
                          color: muted,
                          ...mono,
                          fontSize: 14,
                        }}
                      >
                        {["42s", "18s", "9s", good ? "Pass" : "…"][i]}
                      </span>
                    </div>
                  ),
                )}
              </div>
              <div
                style={{
                  border: rule,
                  borderRadius: 14,
                  overflow: "hidden",
                  background: dark ? "#0b0e16" : "white",
                  boxShadow: "0 1px 0 #ffffff12,inset 0 3px 8px #0001",
                }}
              >
                <div
                  style={{
                    ...row,
                    height: 45,
                    padding: "0 18px",
                    borderBottom: rule,
                    fontSize: 17,
                    background: dark ? "#ffffff0b" : "#edf1f8",
                  }}
                >
                  <span
                    style={{
                      color: "white",
                      background: "#367ccd",
                      borderRadius: 3,
                      fontSize: 12,
                      padding: "4px 3px 2px",
                      fontWeight: 700,
                    }}
                  >
                    TS
                  </span>
                  <span style={motionClip}>{file}</span>
                  <span
                    style={{
                      color: green,
                      marginLeft: "auto",
                      ...mono,
                      fontSize: 15,
                    }}
                  >
                    +2
                  </span>
                  <span style={{ color: red, ...mono, fontSize: 15 }}>−1</span>
                  <div style={{ ...row, gap: 3 }}>
                    {[green, green, red, edge, edge].map((c, i) => (
                      <div
                        key={["add1", "add2", "delete", "blank1", "blank2"][i]}
                        style={{
                          height: 13,
                          width: 7,
                          background: c,
                          borderRadius: 1,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div style={{ ...mono, padding: "8px 0", fontSize: 18 }}>
                  {code.map(([old, next, content]) => {
                    const tone = !old ? green : !next ? red : undefined;
                    return (
                      <div
                        key={`${old}:${next}`}
                        style={{
                          ...row,
                          height: 30,
                          background: !old
                            ? "#2edf9d1c"
                            : !next
                              ? "#fa657921"
                              : undefined,
                          boxShadow: tone ? `inset 3px 0 ${tone}` : undefined,
                        }}
                      >
                        <div
                          style={{
                            ...row,
                            gap: 14,
                            color: muted,
                            fontSize: 14,
                            height: 30,
                            padding: "0 13px",
                            borderRight: rule,
                          }}
                        >
                          <span style={{ width: 23, textAlign: "right" }}>
                            {old}
                          </span>
                          <span style={{ width: 23, textAlign: "right" }}>
                            {next}
                          </span>
                        </div>
                        <span style={{ width: 16, color: tone }}>
                          {!old ? "+" : !next ? "−" : ""}
                        </span>
                        <span style={{ whiteSpace: "pre" }}>{content}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          <div
            style={{
              ...fill,
              top: 438,
              background: dark
                ? "linear-gradient(#1b1f2c,#10131d)"
                : "linear-gradient(white,#e3e7f2)",
              borderTop: rule,
              boxShadow: "0 -3px 8px #0001,inset 0 1px 0 #ffffff0f",
            }}
          >
            <div
              style={{
                ...row,
                height: "100%",
                paddingLeft: 31,
                fontSize: 19,
                opacity: 1 - focus * 0.45,
              }}
            >
              <span
                style={{
                  color: good ? green : scene.color,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {good ? 4 : 3} of 4 checks passed
              </span>
              <svg
                aria-hidden="true"
                width="500"
                height="80"
                viewBox="0 0 500 80"
                fill="none"
                style={{ marginLeft: 10 }}
              >
                <path
                  d="M6 50H500M6 50H46C84 50 70 21 112 21H270C309 21 295 50 337 50"
                  stroke={edge}
                  strokeWidth="3"
                />
                <path
                  d="M6 50H46C84 50 70 21 112 21H270C309 21 295 50 337 50H500"
                  stroke={good ? green : accent}
                  strokeWidth="2"
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={0.36 * (1 - confirmed)}
                />
                {[16, 120, 190, 260, 345, 429].map((cx, i) => (
                  <circle
                    key={cx}
                    cx={cx}
                    cy={i > 0 && i < 4 ? 21 : 50}
                    r="5"
                    stroke={good ? green : i < 4 ? accent : muted}
                    fill={panel}
                    strokeWidth="2"
                  />
                ))}
              </svg>
            </div>
          </div>
          <div
            style={{
              ...fill,
              background: `radial-gradient(ellipse 290px 130px at ${x}px ${y}px,${tint(55)},transparent),linear-gradient(116deg,transparent 30%,#ffffff08 48%,transparent 55%)`,
              opacity: 0.38 + focus * 0.6,
            }}
          />
        </div>

        {/* Oversample the key and cursor so the camera never magnifies a low-res texture. */}
        <div
          style={{
            position: "absolute",
            left: x - 114,
            top: y - 30,
            transform: "scale(.25)",
            transformOrigin: "top left",
          }}
        >
          <div
            style={{ width: 228, height: 60, position: "relative", zoom: 4 }}
          >
            <div
              style={{
                ...fill,
                inset: -9,
                borderRadius: 23,
                background: `linear-gradient(147deg,#ffffff66,${metal} 20%,${panel} 53%,${metal} 78%,#ffffff55)`,
                boxShadow: `inset 0 1px 1px #ffffff38,0 1px 0 #ffffff36,0 -1px 1px #0006,0 6px 20px -4px ${tint(56)}`,
              }}
            />
            <div
              style={{
                ...fill,
                inset: -6,
                borderRadius: 20,
                background: dark ? "#090914" : "#777785",
                boxShadow:
                  "inset 0 3px 5px #0009,0 1px 1px #ffffff57,0 -1px 1px #0008",
              }}
            />
            <div
              style={{
                ...fill,
                top: 3,
                bottom: -3,
                borderRadius: 16,
                background: `linear-gradient(90deg,#09052288,#ffffff47 5%,#17054366 13%,#27185355 74%,#ffffff44 92%,#0007),${accent}`,
                boxShadow: `0 2px 3px #0009,inset 0 -1px 1px #ffffff4d,0 5px 15px -4px ${tint(90)}`,
              }}
            />
            <div
              style={{
                ...fill,
                top: -4,
                bottom: 4,
                borderRadius: 16,
                overflow: "hidden",
                transform: `translateY(${travel}px) rotateX(${-press * 2}deg)`,
                background: `radial-gradient(ellipse 66% 80% at ${sweep * 100}% -20%,#ffffff91,transparent),linear-gradient(175deg,#ffffff2b,#ffffff05 46%,#1700474a 100%),${accent}`,
                boxShadow: `0 ${4 - press * 3}px 6px #10083166,inset 0 1px 1px #ffffffad,inset 0 -1px 1px #ffffff52,inset 0 0 0 1px #ffffff26,inset 0 -5px 10px #23004e26`,
                color: "white",
                fontWeight: 600,
                fontSize: 23,
                letterSpacing: "-.035em",
                textShadow: "0 1px 1px #21035360",
              }}
            >
              <div
                style={{
                  ...fill,
                  background: `linear-gradient(110deg, transparent 26%, #ffffff12 47%, #ffffff1e 54%, transparent 55%, transparent 58%,#ffffff0d 59%,transparent 66%)`,
                  transform: `translateX(${(sweep - 0.5) * 155}%)`,
                }}
              />
              <div
                style={{
                  ...fill,
                  height: 2,
                  background: `radial-gradient(ellipse 40% 2px at ${sweep * 100}% 0%,white,transparent)`,
                }}
              />
              <div
                style={{
                  ...fill,
                  top: "auto",
                  height: 3,
                  background: `radial-gradient(ellipse 40% 2px at ${(1 - sweep) * 100}% 100%,#e0deff91,transparent)`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: 180,
                  top: 42,
                  width: 360,
                  height: 360,
                  borderRadius: "50%",
                  transform: `translate(-50%,-50%) scale(${confirmed})`,
                  background:
                    "radial-gradient(transparent 36%,#ffffff42 96%,#ffffff8a 100%)",
                  opacity: 1 - confirmed,
                }}
              />
              {[action, result].map((label, i) => (
                <div
                  key={i === 0 ? "action" : "result"}
                  style={{
                    ...row,
                    justifyContent: "center",
                    position: "absolute",
                    inset: "0 17px",
                    opacity: i
                      ? motionEase(confirmed * 1.6)
                      : 1 - motionEase(confirmed * 2.7),
                    transform: `translateY(${i ? 16 * (1 - motionEase(confirmed * 1.35)) : -18 * confirmed}px)`,
                  }}
                >
                  {i === 1 && <Check progress={confirmed} />}
                  <span
                    style={{
                      ...motionClip,
                      fontSize: Math.max(
                        15,
                        Math.min(24, 246 / Math.max(1, label.length)),
                      ),
                    }}
                  >
                    {label}
                  </span>
                  {i === 0 && (
                    <svg
                      aria-hidden="true"
                      width="26"
                      height="24"
                      viewBox="0 0 26 24"
                      style={{ flexShrink: 0 }}
                      fill="none"
                      stroke="currentColor"
                    >
                      <rect
                        x=".5"
                        y=".5"
                        width="25"
                        height="23"
                        rx="6"
                        opacity=".42"
                      />
                      <path
                        d="M18 7v6H8m3-3-3 3 3 3"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </div>
              ))}
            </div>
            <svg
              aria-hidden="true"
              width="32"
              height="37"
              viewBox="0 0 37 42"
              style={{
                position: "absolute",
                left: 178,
                top: 40,
                transformOrigin: "3px 3px",
                transform: `translate(${(1 - pointer) * 116}px,${(1 - pointer) ** 2 * 81 + travel}px) scale(${1 - press * 0.12})`,
                opacity: motionEase(pointer * 3) * (1 - confirmed),
                filter: "drop-shadow(1px 3px 3px #0006)",
              }}
            >
              <path
                d="M3 3 32 22 20 24 27 36 21 39 14 27 5 36Z"
                fill="#fff"
                stroke="#222036"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
