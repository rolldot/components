"use client";

import { useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type CommandZoomId,
  commandZoomTimeline,
  defaultResults,
} from "./timeline";

export interface CommandZoomProps extends ProductMotionProps {
  /** Draws only the search window, without desktop art or fit to the frame, to sit inside your own layout. */
  inline?: boolean;
  /** Text in the search field. Up to six characters are there at the start, the rest is typed. */
  query?: string;
  /** Names of the three result rows. Missing ones use the sample text, more than three are ignored. */
  results?: string[];
  /** Row the highlight moves to and confirms: 0, 1 or 2. Other values are rounded and clamped. */
  selected?: number;
  /** Magnification at the start, before the camera pulls back. Clamped to 1 to 4. */
  zoom?: number;
  /** Moves, trims or stretches single parts: "query", "camera", "results", "selection", "enter". */
  timing?: Timing<CommandZoomId>;
}

// Every ridge is sampled at the same positions on each frame. Move the
// layers by different distances to give the desktop a little parallax.
function AlpineDesktop({ dark, camera }: { dark: boolean; camera: number }) {
  const id = useId();
  const palette = dark
    ? [
        "#0c153e",
        "#5544a7",
        "#fe808c",
        "#ffc57f",
        "#844b98",
        "#472e82",
        "#25235c",
        "#0b1536",
      ]
    : [
        "#3697c5",
        "#8ddbea",
        "#ffd5b8",
        "#fff1ac",
        "#9c81ab",
        "#6f78ab",
        "#375782",
        "#102d50",
      ];
  const depth = 1 - camera;
  const water = 330;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 960 540"
      preserveAspectRatio="xMidYMid slice"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <defs>
        <linearGradient id={`${id}sky`} x2="0" y2="1">
          {palette.slice(0, 4).map((tone, i) => (
            <stop key={tone} offset={[0, 0.41, 0.76, 1][i]} stopColor={tone} />
          ))}
        </linearGradient>
        <radialGradient id={`${id}sun`}>
          <stop stopColor="#fffcc2" />
          <stop offset=".25" stopColor="#ffba7d" stopOpacity=".75" />
          <stop offset="1" stopColor="#ff807a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}lake`} x2="0" y2="1">
          {[palette[4], palette[1], palette[6], palette[7]].map((tone, i) => (
            <stop key={tone} offset={i / 3} stopColor={tone} />
          ))}
        </linearGradient>
        <path
          id={`${id}fir`}
          d="M0 -63L4 -44L2 -45L7 -32L4 -33L10 -20L6 -21L13 -5L2 -7L2 1H-2L-2 -7L-12 -4L-6 -22L-10 -19L-5 -33L-7 -32L-2 -45L-4 -43Z"
        />
      </defs>
      <rect width="960" height="332" fill={`url(#${id}sky)`} />
      <circle cx="839" cy="134" r="248" fill={`url(#${id}sun)`} />
      <circle cx="839" cy="134" r="36" fill="#ffffdd" />
      {dark &&
        Array.from({ length: 85 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 269) % 960}
            cy={(i * i * 73) % 141}
            r={i % 6 === 0 ? 1 : 0.54}
            fill="#fffdf3"
            opacity={0.35 + 0.3 * Math.sin(i + camera * 3)}
          />
        ))}
      <g transform={`translate(${-18 * depth} 0)`} fill="#fff3d4">
        {Array.from({ length: 26 }, (_, i) => (
          <path
            key={i}
            opacity={0.1 + 0.08 * (i % 4)}
            d={`M${((i * 137) % 1070) - 88} ${48 + ((i * 47) % 144)} q40 -2 48 -5 t35 0 l${i % 2 ? 70 : 18} 1z`}
          />
        ))}
      </g>
      <rect y={water} width="960" height="210" fill={`url(#${id}lake)`} />
      {[0, 1, 2].map((n) => {
        const pts = Array.from({ length: 204 }, (_, i) => {
          const x = i * 5 - 30;
          const y =
            water -
            10 -
            (0.3 + Math.abs(x - 480) / 620) *
              (151 -
                n * 46 +
                40 * Math.sin(i * 0.08 + n * 5) +
                23 * Math.cos(i * 0.19 + n) +
                5 * Math.sin(i * 1.6) +
                2 * Math.cos(i * 13.4));
          return [x, y];
        });
        const path = `M${pts.join("L")}V331H-30Z`;
        return (
          <g
            key={n}
            transform={`translate(${depth * n * 9} 0)`}
            fill={palette[4 + n]}
          >
            <path d={path} />
            <path
              d={path}
              transform="translate(0 561) scale(1 -.7)"
              opacity=".34"
            />
            {pts.map(
              ([x, y], i) =>
                i > 0 &&
                pts[i - 1][1] > y && (
                  <path
                    key={x}
                    d={`M${pts[i - 1]} L${x} ${y}l${-10 - (i % 7)} ${10 + (i % 18)}z`}
                    fill="#ffc59e"
                    opacity={0.1 + 0.05 * (i % 4)}
                  />
                ),
            )}
          </g>
        );
      })}
      {Array.from({ length: 92 }, (_, i) => (
        <path
          key={i}
          d={`M${(i * 197) % 960} ${332 + ((i * 39) % 206)}h${12 + ((i * 23) % 84)}`}
          stroke="#fbceff"
          opacity=".21"
          strokeWidth={0.4 + (i % 3) * 0.25}
        />
      ))}
      {Array.from({ length: 57 }, (_, i) => (
        <path
          key={i}
          d={`M${829 + Math.sin(i * 3.1) * (6 + i * 0.58)} ${331 + i * 2.7}h${6 + ((i * 21) % 36)}`}
          stroke="#ffdaa3"
          opacity={0.9 - i * 0.015}
          strokeWidth={0.5 + (i % 3) * 0.6}
        />
      ))}
      {[0, 1].map((side) => (
        <g
          key={side}
          fill={palette[7]}
          transform={`translate(${side ? 960 + depth * 35 : -depth * 35} ${depth * 11}) scale(${side ? -1 : 1} 1)`}
        >
          <path d="M0 336 Q96 361 195 461L264 492 376 510 517 547H0Z" />
          {Array.from({ length: 63 }, (_, i) => {
            const x = i * 5,
              y = 345 + x * 0.58 + Math.sin(i * 0.28) * 6;
            return (
              <use
                key={i}
                href={`#${id}fir`}
                transform={`translate(${x} ${y}) scale(${(0.75 + 0.56 * Math.sin(i * 12.7 + side * 2) ** 2) * (1 - i / 70) * (side ? 1 : 1.55)})`}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}

function ToolIcon({
  index,
  active,
  appear,
}: {
  index: number;
  active: number;
  appear: number;
}) {
  const id = useId();
  return (
    <svg
      width="48"
      height="48"
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{
        flexShrink: 0,
        transform: `scale(${0.8 + appear * 0.2 + active * 0.05}) rotate(${(1 - appear) * -12}deg)`,
        filter: "drop-shadow(0 3px 3px #01061950)",
      }}
    >
      <defs>
        <linearGradient id={id} x2=".28" y2="1">
          <stop stopColor={["#ffc189", "#adffea", "#c7e9ff"][index]} />
          <stop
            offset=".45"
            stopColor={["#ee7496", "#2cc6b3", "#7aaeff"][index]}
          />
          <stop
            offset="1"
            stopColor={["#6739cc", "#076d81", "#4330bc"][index]}
          />
        </linearGradient>
      </defs>
      {index === 0 ? (
        <g>
          <path d="M20 33h8l2 7h3v2H15v-2h3Z" fill="#b9bfd7" />
          <rect
            x="2"
            y="7"
            width="44"
            height="29"
            rx="4"
            fill="#0c1230"
            stroke="#dee1f2"
          />
          <rect
            x="4"
            y="9"
            width="40"
            height="25"
            rx="2"
            fill={`url(#${id})`}
          />
          <circle cx="35" cy="16" r="4" fill="#fff1d2" />
          <path d="M4 23l10-6 14 10 16-6V33H4Z" fill="#652d92" />
          <path d="M4 30l12-5 15 4 13-4v8H4Z" fill="#27234d" />
        </g>
      ) : index === 1 ? (
        <g>
          <rect
            x="4"
            y="4"
            width="40"
            height="40"
            rx="11"
            fill={`url(#${id})`}
            stroke="#dafffa"
            strokeWidth=".8"
          />
          <path
            d="M12 19v-6h7M29 13h7v6M12 29v6h7"
            fill="none"
            stroke="#fff"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            transform={`translate(${5 * (1 - active)} ${4 * (1 - active)})`}
            d="M21 21l18 7-7 3 6 7-3 3-6-8-3 7Z"
            fill="#102535"
            stroke="white"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g>
          <rect
            x="3"
            y="6"
            width="36"
            height="29"
            rx="5"
            fill="#e1dcff"
            transform={`rotate(${-5 - active * 5} 20 20)`}
          />
          <rect
            x="8"
            y="12"
            width="37"
            height="29"
            rx="5"
            fill={`url(#${id})`}
            stroke="#d4edff"
          />
          <path d="M8 21h37" stroke="#fff9" />
          {[14, 19, 24].map((x) => (
            <circle key={x} cx={x} cy="17" r="1.5" fill="#fff" />
          ))}
        </g>
      )}
    </svg>
  );
}

export function CommandZoom(props: CommandZoomProps) {
  const {
    inline = false,
    query = "Record screen",
    results = defaultResults,
    selected = 1,
    zoom = 3.1,
    accent = "#69e6cb",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background: props.background ?? "transparent",
    ink: props.ink ?? (dark ? "#f5fbfb" : "#18252e"),
  });
  const timeline = useTimeline(
    commandZoomTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: CommandZoomId) =>
    timeline.get(id).progress(scene.frame);
  const camera = motionEase(progress("camera"));
  const magnification = Math.max(1, Math.min(4, zoom)) ** (1 - camera);
  const reveal = progress("results");
  // Grow the window just ahead of each row so the type never meets its lower edge.
  const expansion = [0, 0.29, 0.58].reduce(
    (height, start) => height + 74 * motionEase((reveal - start) / 0.42),
    0,
  );
  const input = Array.from(query.trim());
  const initial = Math.min(6, Math.ceil(input.length * 0.45));
  const count =
    initial + Math.floor((input.length - initial) * progress("query"));
  const cursor = motionEase(progress("selection"));
  const focus = Math.max(0, Math.min(2, Math.round(selected))) * cursor;
  const enter = progress("enter");
  const press = Math.sin(enter * Math.PI) ** 2;
  const confirmed = motionEase((enter - 0.42) / 0.58);
  const edge = dark ? "#e8fffe26" : "#1d384522";
  const muted = dark ? "#a4b8c2" : "#536872";
  const tint = dark ? accent : `color-mix(in srgb,${accent} 50%,#002837)`;
  const glass = dark
    ? "linear-gradient(148deg,#34334df7,#15142af7 57%,#2b233bea)"
    : "linear-gradient(148deg,#fffffff5,#f3f8fdf0 70%)";
  const keycap = {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    width: 40,
    height: 26,
    borderRadius: 7,
    border: `1px solid ${edge}`,
    background: dark
      ? "linear-gradient(#ffffff24,#ffffff09)"
      : "linear-gradient(#fff,#eaeaf6)",
    boxShadow: `inset 0 1px #ffffff30, 0 2px 0 ${edge},0 3px 5px #0001`,
  };

  return (
    <>
      {" "}
      {!inline && props.background === undefined && (
        <AlpineDesktop dark={dark} camera={camera} />
      )}{" "}
      <ProductStage
        scene={scene}
        inline={inline}
        designWidth={960}
        designHeight={540}
      >
        <div
          style={{
            width: 560,
            height: 302,
            position: "relative",
            // Keep the first glyph fixed as the window expands below the field.
            transformOrigin: "70px 40px",
            transform: `scale(${magnification})${scene.glide(camera > 0 && camera < 1)}`,
          }}
        >
          <div
            style={{
              ...scene.panel,
              position: "relative",
              height: 80 + expansion,
              borderRadius: 24,
              border: "1px solid transparent",
              background: `${glass} padding-box,linear-gradient(${116 + 42 * camera}deg,#ffffff,${accent} 13%,${edge} 37%,#ffffff65 80%,${edge}) border-box`,
              boxShadow: `0 0 0 4px ${dark ? "#dfffff14" : "#ffffff59"},0 0 0 5px ${edge},0 10px 24px -8px #0e08284d,0 40px 72px -16px ${dark ? "#000a" : "#1b405046"}, inset 0 1px 3px #ffffff47,inset 0 -1px 2px #13163b30`,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                height: 78,
                background: `linear-gradient(118deg,transparent ${camera * 118 - 17}%,#ffffff0d ${camera * 118 + 1}%,transparent ${camera * 118 + 14}%),linear-gradient(170deg,#ffffff10,transparent 58%,#ffb49015)`,
                padding: "0 24px",
                gap: 16,
              }}
            >
              <svg
                aria-hidden="true"
                width="29"
                height="29"
                viewBox="0 0 28 28"
                fill="none"
                stroke={tint}
                strokeWidth="2.35"
                style={{ flexShrink: 0 }}
              >
                <circle cx="11.75" cy="11.75" r="8.5" />
                <path d="m18 18 7 7" strokeLinecap="round" />
              </svg>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  minWidth: 0,
                  flex: 1,
                  gap: 3,
                }}
              >
                <span style={{ ...motionClip, fontSize: 30, fontWeight: 550 }}>
                  {input.slice(0, count).join("")}
                </span>
                <div
                  style={{
                    flexShrink: 0,
                    width: 2.5,
                    height: 31,
                    borderRadius: 2,
                    background: tint,
                    boxShadow: `0 0 12px ${tint}`,
                    opacity: 1 - cursor,
                  }}
                />
              </div>
              <div
                style={{ ...keycap, color: muted, fontSize: 15, flexShrink: 0 }}
              >
                esc
              </div>
            </div>
            <div
              style={{
                borderTop: `1px solid ${edge}`,
                opacity: motionEase(reveal * 5),
              }}
            />
            <div style={{ position: "relative", margin: "12px 12px 0" }}>
              <div
                style={{
                  position: "absolute",
                  inset: "0 0 auto",
                  height: 66,
                  transform: `translateY(${focus * 66}px)`,
                  opacity: motionEase(reveal * 3),
                  borderRadius: 14,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: `linear-gradient(108deg,${accent},color-mix(in srgb,${accent} 42%,#9fbaff))`,
                    opacity: (dark ? 0.21 : 0.35) + press * 0.2,
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    border: `1px solid ${tint}`,
                    borderRadius: 14,
                    opacity: 0.48,
                    boxShadow: `inset 0 1px 1px #ffffff5e, inset 0 -3px 12px ${edge}`,
                  }}
                />
              </div>
              {defaultResults.map((fallback, i) => {
                const appear = motionEase((reveal - 0.26 * i - 0.12) / 0.36);
                const active = motionEase(1 - Math.abs(focus - i));
                const label = results[i] ?? fallback;
                const recording = label === fallback;
                const done = active * confirmed;
                return (
                  <div
                    key={fallback}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      height: 66,
                      padding: "0 16px",
                      gap: 15,
                      transform: `translateY(${(1 - appear) * 9}px)${scene.glide(appear > 0 && appear < 1)}`,
                      opacity: appear,
                    }}
                  >
                    <ToolIcon index={i} active={active} appear={appear} />
                    <span
                      style={{
                        ...motionClip,
                        fontSize: 21,
                        letterSpacing: "-.018em",
                        flex: 1,
                        opacity: 0.78 + 0.22 * active,
                        fontWeight: 550,
                      }}
                    >
                      {label}
                    </span>
                    <div
                      style={{
                        position: "relative",
                        width: 50,
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <svg
                        aria-hidden="true"
                        width="38"
                        height="22"
                        viewBox="0 0 38 22"
                        style={{
                          position: "absolute",
                          opacity: (1 - active) * 0.83,
                          color: muted,
                        }}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M7 8H5a2.5 2.5 0 1 1 2.5-2.5V16a2.5 2.5 0 1 1-2.5-2.5H16a2.5 2.5 0 1 1-2.5 2.5V5.5A2.5 2.5 0 1 1 16 8Z" />
                        <path
                          d={
                            [
                              "M27 7l4-3v14",
                              "M26 8C26 1 37 3 34 9L26 18h9",
                              "M26 5h8l-5 5c8-1 7 11-3 7",
                            ][i]
                          }
                        />
                      </svg>
                      <div
                        style={{
                          ...keycap,
                          flexShrink: 0,
                          opacity: active * (1 - confirmed),
                          color: tint,
                          transform: `translateY(${press * 2}px) scale(${1 - press * 0.1})`,
                        }}
                      >
                        <svg
                          aria-hidden="true"
                          width="21"
                          height="18"
                          viewBox="0 0 21 18"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M18 3v6q0 2-2 2H3m4-4-4 4 4 4" />
                        </svg>
                      </div>
                      <span
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          width: recording ? 62 : 34,
                          height: 28,
                          borderRadius: 16,
                          background: dark ? "#090e21b0" : "#ffffffbc",
                          fontSize: 14,
                          fontWeight: 700,
                          color: recording ? scene.color : tint,
                          opacity: done,
                          transform: `scale(${0.75 + 0.25 * done})`,
                        }}
                      >
                        {recording ? (
                          <>
                            <span
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: "50%",
                                background: "#ff484f",
                                boxShadow: "0 0 0 3px #ff484f30",
                              }}
                            />
                            REC
                          </>
                        ) : (
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 20 20"
                            fill="none"
                          >
                            <path
                              d="m3 10 5 5 9-10"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </ProductStage>
    </>
  );
}
