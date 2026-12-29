"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type SharedElementTransitionId,
  sharedElementTransitionTimeline,
} from "./timeline";

export interface SharedElementBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
}

export interface SharedElementTransitionProps extends ProductMotionProps {
  /** Drops the wallpaper and camera move, so the scene sits inside your own layout. */
  inline?: boolean;
  /** Title on the moving card. Not shown when you pass `children`. */
  task?: string;
  /** Calendar heading, whose day number also shows in its icon. Not used when you pass `children`. */
  date?: string;
  /** Event start on a 24 hour clock, rounded and clamped to 3 through 22. Not used with `children`. */
  hour?: number;
  /** Pixels the card rises above a straight path halfway through the move. Negative values bend it down. */
  arc?: number;
  /** Length of the move in frames at 30 fps. */
  duration?: number;
  /** Your own content inside the moving box. It replaces the built-in card, inbox and calendar. */
  children?: ReactNode;
  /** Start box: `x`, `y`, `width`, `height`, `radius` in pixels of a 900 by 390 area. */
  source?: SharedElementBounds;
  /** End box: `x`, `y`, `width`, `height`, `radius` in pixels of a 900 by 390 area. */
  target?: SharedElementBounds;
  /** Moves, trims or stretches single parts: "move", "details". */
  timing?: Timing<SharedElementTransitionId>;
}

const row = { x: 14, y: 145, width: 348, height: 66, radius: 15 };
const slot = { x: 488, y: 240, width: 394, height: 76, radius: 12 };
const center: CSSProperties = { display: "flex", alignItems: "center" };
const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const abs: CSSProperties = { position: "absolute" };

function Icon({ path, size = 19 }: { path: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        // In the line, also where Tailwind makes every symbol a block.
        display: "inline",
        verticalAlign: "baseline",
        flexShrink: 0,
      }}
    >
      <path d={path} />
    </svg>
  );
}

// Layered alpine wallpaper. The summit catches the first light above the day view.
function Landscape({ dark, p }: { dark: boolean; p: number }) {
  return (
    <div
      style={{
        ...abs,
        inset: -30,
        overflow: "hidden",
        background: dark
          ? "linear-gradient(165deg,#172657 4%,#708bcc 34%,#ffb399 58%,#232c50)"
          : "linear-gradient(165deg,#77b7f4,#dbefff 39%,#ffcdb4 62%,#7a92c9)",
      }}
    >
      <svg
        aria-hidden="true"
        width="100%"
        height="100%"
        viewBox="0 0 1200 700"
        preserveAspectRatio="none"
        style={{ transform: `translateX(${-12 * p}px)` }}
      >
        <path
          fill={dark ? "#566a9c" : "#a8c9ec"}
          d="M0 254 204 130 285 178 346 146 446 220 557 154 580 161 683 102 700 111 777 45 804 57 838 28 879 89 897 87 964 151 1054 115 1290 298V700H0Z"
        />
        <path
          fill={dark ? "#ffe1d0" : "#fff7f6"}
          d="M553 167 683 102 700 111 777 45 804 57 838 28 809 76 819 75 759 134 777 106 716 126 774 66 711 121 684 114 656 142 666 122ZM158 158 204 130 279 175 208 145 241 172 198 151Z"
        />
        <path
          fill={dark ? "#354675" : "#7998c6"}
          d="M838 28 879 89 897 87 964 151 1001 179 871 132 869 113 825 90 848 123 788 152 827 75 821 77Z"
        />
        <path
          fill={dark ? "#253660" : "#688cb8"}
          d="M0 102 48 137 77 142 151 211 209 229 373 305 539 280 696 330 906 252 993 255 1100 202 1210 174V700H0Z"
        />
        <path
          fill={dark ? "#122448" : "#45759c"}
          d="M0 358 114 319 220 352 442 426 736 398 982 323 1134 254 1230 224V700H0Z"
        />
        <g
          style={{ transform: `translateX(${-22 * p}px)` }}
          fill={dark ? "#081531" : "#36577e"}
        >
          <path d="M0 388Q300 436 451 558Q707 603 850 543L1270 413V700H0Z" />
          {Array.from({ length: 96 }, (_, i) => {
            const x = i * 13;
            const y =
              x < 451 ? 390 + x * 0.37 : 560 - Math.max(0, x - 820) * 0.31;
            const h = 16 + 20 * (1 + Math.sin(17 * i));
            return (
              <path
                key={x}
                transform={`translate(${x} ${y}) scale(${h / 50})`}
                d="M0 -50 -9 -25 -5 -26 -13 -10 -9 -11 -17 5 17 5 8 -11 13 -10 5 -26 9 -25Z"
              />
            );
          })}
        </g>
      </svg>
    </div>
  );
}

const tasks = [
  [
    "Draft brief",
    "M6 3H15L20 8V21H6ZM14 3V9H20M10 13H16M10 17H14",
    "#f6ae66",
    "20m",
  ],
  ["Update roadmap", "M3 5H15V9H3ZM9 12H21V16H9ZM4 19H13", "#ae95ff", "45m"],
  ["Check metrics", "M4 20V12M10 20V4M16 20V9M22 20V14", "#61cfb6", "15m"],
  ["Send recap", "M3 4L22 12 3 20 6 12ZM6 12H15", "#ff899f", "10m"],
];

function Planner({
  scene,
  date,
  hour,
  p,
  flight,
  details,
}: {
  scene: ReturnType<typeof useProductMotion>;
  date: string;
  hour: number;
  p: number;
  flight: number;
  details: number;
}) {
  const { dark, muted, edge, accent } = scene;
  const close = motionEase((p - 0.64) / 0.36);
  const panel: CSSProperties = {
    ...abs,
    boxSizing: "border-box",
    height: 390,
    borderRadius: 24,
    background: dark
      ? "linear-gradient(146deg,#252c40fa,#121825f5 75%)"
      : "linear-gradient(146deg,#fffffffc,#f1f5fff5)",
    boxShadow: `inset 0 0 0 1px ${dark ? "#dceaff3b" : "#fff"},inset 0 2px 3px #ffffff16,0 30px 56px -16px #04133272,0 4px 8px #08163221`,
  };
  const heading: CSSProperties = {
    ...abs,
    ...center,
    left: 22,
    right: 22,
    height: 65,
    gap: 11,
    fontSize: 24,
    fontWeight: 600,
  };
  const focus = dark ? accent : "#2855ba";
  const day = date.match(/\b(\d{1,2})\b/)?.[1];
  return (
    <>
      <div
        style={{
          ...panel,
          left: 0,
          width: 376,
          transform: `rotate(${-1.6 * flight}deg)`,
          filter: `brightness(${1 - 0.14 * p})`,
        }}
      >
        <div style={heading}>
          <span style={{ ...center, color: focus }}>
            <Icon
              size={26}
              path="M2 13L6 4H18L22 13V19Q22 21 20 21H4Q2 21 2 19ZM2 13H8Q9 17 12 17T16 13H22"
            />
          </span>
          Inbox
          <span style={{ fontSize: 16, fontWeight: 500, color: muted }}>
            {p > 0.8 ? 4 : 5}
          </span>
          <span
            style={{ ...center, marginLeft: "auto", gap: 18, color: muted }}
          >
            <Icon path="M3 6H21M6 12H18M9 18H15" />
            <Icon path="M12 3V21M3 12H21" size={22} />
          </span>
        </div>
        <div
          style={{
            ...abs,
            top: 65,
            left: 0,
            right: 0,
            height: 1,
            background: edge,
          }}
        />
        {tasks.map(([name, path, color, time], i) => (
          <div
            key={name}
            style={{
              ...abs,
              ...center,
              gap: 12,
              left: 27,
              right: 26,
              height: 50,
              top: i === 0 ? 80 : 218 + 55 * (i - 1) - 65 * close,
            }}
          >
            <span
              style={{
                width: 17,
                height: 17,
                borderRadius: 7,
                border: `1.5px solid ${muted}`,
                opacity: 0.7,
              }}
            />
            <span
              style={{
                ...center,
                justifyContent: "center",
                width: 30,
                height: 30,
                borderRadius: 9,
                background: `${color}26`,
                color: dark ? color : `color-mix(in srgb,${color} 68%,black)`,
              }}
            >
              <Icon path={path} size={17} />
            </span>
            <span style={{ fontSize: 19, opacity: 0.93 }}>{name}</span>
            <span style={{ marginLeft: "auto", color: muted, fontSize: 15 }}>
              {time}
            </span>
          </div>
        ))}
        <div
          style={{
            ...abs,
            ...center,
            bottom: 23,
            left: 28,
            gap: 12,
            opacity: close,
            color: muted,
            fontSize: 17,
          }}
        >
          <Icon path="M12 4V20M4 12H20" />
          Add task
        </div>
      </div>
      <div style={{ ...panel, left: 400, width: 500 }}>
        <div style={heading}>
          <span
            style={{
              ...center,
              flexShrink: 0,
              width: 31,
              height: 32,
              borderRadius: 8,
              justifyContent: "center",
              background:
                "linear-gradient(#ff8174,#e95351 27%,#fff 28%,#e1e6f4)",
              color: "#243046",
              fontSize: 17,
              fontWeight: 700,
              paddingTop: 7,
              boxSizing: "border-box",
              boxShadow: "0 2px 4px #0002",
            }}
          >
            {day || <Icon size={15} path="M3 4H21V20H3ZM3 10H21" />}
          </span>
          <span style={motionClip}>{date}</span>
          <span
            style={{
              ...center,
              marginLeft: "auto",
              gap: 14,
              flexShrink: 0,
              color: muted,
            }}
          >
            <Icon path="M15 5L8 12L15 19" />
            <Icon path="M9 5L16 12L9 19" />
          </span>
        </div>
        {[hour - 2, hour - 1, hour, hour + 1].map((h, i) => (
          <div
            key={h}
            style={{
              ...abs,
              ...center,
              top: 78 + i * 80,
              left: 0,
              right: 0,
              height: 0,
              gap: 14,
              color: i === 2 && p > 0.1 ? focus : muted,
              fontSize: 15,
              fontWeight: 550,
            }}
          >
            <span style={{ width: 62, textAlign: "right" }}>{clock(h)}</span>
            <div style={{ flex: 1, borderTop: `1px solid ${edge}` }} />
            {Array.from({ length: 3 }, (_, j) => (
              <div
                key={j * 20}
                style={{
                  ...abs,
                  left: 76,
                  top: (j + 1) * 20,
                  width: j === 1 ? 10 : 5,
                  height: 1,
                  background: edge,
                }}
              />
            ))}
          </div>
        ))}
        <div
          style={{
            ...abs,
            left: 76,
            top: 78,
            bottom: 19,
            width: 1,
            background: edge,
          }}
        />
        <div
          style={{
            ...abs,
            ...center,
            left: 88,
            right: 18,
            top: 90,
            height: 51,
            borderRadius: 11,
            gap: 10,
            padding: "0 13px",
            background: dark ? "#383654" : "#e7e1fb",
            color: dark ? "#d6c6ff" : "#655297",
            fontSize: 18,
          }}
        >
          <span
            style={{
              height: 31,
              width: 3,
              borderRadius: 4,
              background: "#a189fe",
            }}
          />
          <Icon path="M2 5H16V19H2ZM16 10L22 6V18L16 14Z" size={17} />
          Team sync
          <div style={{ ...center, marginLeft: "auto" }}>
            {["#ffc795", "#be8d73", "#ffdcbb"].map((skin, i) => (
              <svg
                key={skin}
                aria-hidden="true"
                width="29"
                height="29"
                viewBox="0 0 32 32"
                style={{
                  borderRadius: "50%",
                  marginLeft: -6,
                  border: `2px solid ${dark ? "#383654" : "#e7e1fb"}`,
                }}
              >
                <circle
                  cx="16"
                  cy="16"
                  r="16"
                  fill={["#a6c1ed", "#fac387", "#afdfcc"][i]}
                />
                <ellipse
                  cx="16"
                  cy="14"
                  rx={i === 1 ? 7 : 10}
                  ry="11"
                  fill={i === 2 ? "#b45f34" : "#31203b"}
                />
                <path
                  fill={skin}
                  d="M9 12Q15 12 18 7L23 12V16Q22 22 19 22V26H13V22Q9 20 9 16Z"
                />
                <path
                  fill={["#e97075", "#4373cf", "#6746a0"][i]}
                  d="M0 33Q4 24 13 24Q16 28 19 24Q27 24 32 33Z"
                />
              </svg>
            ))}
          </div>
        </div>
        <div
          style={{
            ...abs,
            ...center,
            left: 12,
            right: 14,
            top: 197,
            height: 0,
            color: "#ff686c",
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          <span style={{ width: 59 }}>{(hour - 1) % 12 || 12}:30</span>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 10,
              background: "currentColor",
              boxShadow: "0 0 0 4px #ff686c23",
            }}
          />
          <span
            style={{
              height: 1,
              background: "currentColor",
              flex: 1,
              opacity: 0.8,
            }}
          />
        </div>
      </div>
      <div
        style={{
          ...abs,
          top: slot.y,
          left: slot.x,
          width: slot.width,
          height: slot.height,
          borderRadius: slot.radius,
          border: `2px dashed ${focus}`,
          background: `repeating-linear-gradient(130deg,transparent 0px 5px,color-mix(in srgb,${accent} 25%,transparent) 5px 7px)`,
          boxSizing: "border-box",
          opacity: 0.8 * flight,
        }}
      />
      <svg
        aria-hidden="true"
        width="900"
        height="390"
        style={{ ...abs, inset: 0, opacity: flight * (1 - close) }}
      >
        <path
          d="M182 178 C376 178 360 278 530 278"
          stroke={focus}
          strokeDasharray="3 7"
          strokeDashoffset={-100 * p}
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="182" cy="178" r="5" fill={focus} />
      </svg>
      <div
        style={{
          ...abs,
          top: slot.y,
          left: slot.x,
          width: slot.width,
          height: slot.height,
          borderRadius: slot.radius,
          boxShadow: `0 0 0 ${9 * details}px ${accent}`,
          opacity: details * (1 - details),
        }}
      />
    </>
  );
}
function Artboards({ flight }: { flight: number }) {
  return (
    <div
      style={{
        ...abs,
        left: 14,
        top: "50%",
        width: 51,
        height: 48,
        transform: "translateY(-50%)",
      }}
    >
      {["#3e51ac", "#c9ceff", "#fff"].map((color, i) => (
        <div
          key={color}
          style={{
            ...abs,
            width: 32,
            height: 39,
            top: 4,
            left: 8,
            borderRadius: 6,
            background: color,
            transform: `translateX(${(i - 1) * (6 + 3 * flight)}px) rotate(${(i - 1) * (14 + 9 * flight) - 4}deg)`,
            boxShadow: "0 2px 6px #08265447",
          }}
        >
          {i === 2 && (
            <svg aria-hidden="true" width="32" height="39" viewBox="0 0 32 39">
              <rect x="3" y="4" width="26" height="19" rx="3" fill="#accfff" />
              <circle cx="21" cy="10" r="4" fill="#fff1ba" />
              <path d="M3 19L10 11 19 23H6Q3 23 3 19" fill="#737de4" />
              <path d="M11 23L21 13 29 20Q29 23 26 23" fill="#433da3" />
              <path
                d="M5 28H24M5 33H16"
                stroke="#828ba9"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}

export function SharedElementTransition(props: SharedElementTransitionProps) {
  const {
    inline = false,
    task = "Review prototypes",
    date = "Tuesday, May 14",
    arc = 48,
    accent = "#85b9ff",
    source = row,
    target = slot,
    children,
  } = props;
  const hour = Math.min(22, Math.max(3, Math.round(props.hour ?? 11)));
  const custom = children !== undefined;
  const scene = useProductMotion({
    ...props,
    accent,
    background: props.background ?? sceneBackground(props.theme),
  });
  const timeline = useTimeline(
    sharedElementTransitionTimeline,
    props,
    scene.length,
    props.timing,
  );
  const p = motionEase(timeline.get("move").progress(scene.frame));
  const details = motionEase(timeline.get("details").progress(scene.frame));
  const flight = 4 * p * (1 - p);
  const mix = (a: number, b: number) => a + (b - a) * p;
  const left = mix(source.x, target.x);
  const top = mix(source.y, target.y) - arc * flight;
  const width = mix(source.width, target.width);
  const height = mix(source.height, target.height);
  const camera =
    inline || custom
      ? undefined
      : `perspective(1600px) translate(${(1 - 2 * p) * 26 * flight}px,${flight * 14}px) rotateY(${flight * 4}deg) scale(${1 + 0.11 * flight})`;
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={1060}
      designHeight={596}
    >
      <div style={{ position: "relative", width: 900, height: 390 }}>
        {!inline && !custom && props.background === undefined && (
          <div
            style={{
              ...abs,
              left: "50%",
              top: "50%",
              width:
                scene.width /
                  Math.max(
                    0.001,
                    scene.scale *
                      Math.min(scene.width / 1060, scene.height / 596),
                  ) +
                4,
              height:
                scene.height /
                  Math.max(
                    0.001,
                    scene.scale *
                      Math.min(scene.width / 1060, scene.height / 596),
                  ) +
                4,
              transform: "translate(-50%,-50%)",
            }}
          >
            <Landscape dark={scene.dark} p={p} />
          </div>
        )}
        <div style={{ ...abs, inset: 0, transform: camera }}>
          {!custom && (
            <Planner
              scene={scene}
              date={date}
              hour={hour}
              p={p}
              flight={flight}
              details={details}
            />
          )}
          <div
            style={{
              ...abs,
              left,
              top,
              width,
              height,
              borderRadius: mix(source.radius ?? 0, target.radius ?? 0),
              overflow: "hidden",
              ...(!custom && {
                color: "#102347",
                transform: `scale(${1 + flight * 0.05}) rotate(${-3 * flight}deg)`,
                background: `linear-gradient(112deg,color-mix(in srgb,${accent} 52%,white),color-mix(in srgb,${accent} 85%,white) 74%,color-mix(in srgb,${accent} 70%,white))`,
                boxShadow: `inset 0 1px 1px #ffffffc4,inset 0 -2px 3px #16347b22,0 ${4 + flight * 22}px ${12 + flight * 28}px rgba(0,12,36,${0.16 + flight * 0.32})`,
              }),
            }}
          >
            {custom ? (
              children
            ) : (
              <>
                <div
                  style={{
                    ...abs,
                    inset: 0,
                    background:
                      "linear-gradient(115deg,transparent 34%,#fff5 50%,transparent 66%)",
                    transform: `translateX(${200 * p - 100}%)`,
                  }}
                />
                <Artboards flight={flight} />
                <div
                  style={{
                    ...abs,
                    ...motionClip,
                    top: 21 - 7 * details,
                    left: 75,
                    right: 34,
                    fontWeight: 650,
                    fontSize: 21,
                  }}
                >
                  {task}
                </div>
                <div
                  style={{
                    ...abs,
                    ...center,
                    left: 75,
                    top: 42,
                    gap: 6,
                    fontSize: 16,
                    opacity: 0.8 * details,
                    transform: `translateY(${5 * (1 - details)}px)`,
                  }}
                >
                  <Icon
                    size={15}
                    path="M12 2A10 10 0 1 1 11.99 2ZM12 6V12L16 14"
                  />
                  {clock(hour)} – {clock(hour + 1)}
                </div>
                <svg
                  aria-hidden="true"
                  width="14"
                  height="22"
                  style={{ ...abs, right: 14, top: 22, opacity: 0.6 * (1 - p) }}
                >
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <circle
                      key={i}
                      cx={3 + 7 * (i % 2)}
                      cy={4 + 7 * Math.floor(i / 2)}
                      r="1.7"
                      fill="currentColor"
                    />
                  ))}
                </svg>
                <span style={{ ...abs, right: 18, top: 27, opacity: details }}>
                  <Icon path="M5 17H19L18 10A6 6 0 0 0 6 10ZM10 20Q12 23 14 20" />
                </span>
              </>
            )}
          </div>
          {!custom && (
            <svg
              aria-hidden="true"
              width="34"
              height="40"
              viewBox="0 0 34 40"
              style={{
                ...abs,
                left: left + width - 36 + 16 * details,
                top: top + height - 24 + 20 * details,
                opacity:
                  motionEase(
                    (scene.frame - timeline.get("move").start + 12) / 10,
                  ) *
                  (1 - details),
                filter: "drop-shadow(0 3px 4px #00143555)",
                transform: `scale(${1 - 0.14 * flight})`,
              }}
            >
              <path
                d="M4 3L29 21 18 23 24 33 18 36 12 25 4 32Z"
                fill="#17203a"
                stroke="white"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
      </div>
    </ProductStage>
  );
}
function sceneBackground(theme: ProductMotionProps["theme"]) {
  return theme === "light" ? "#eef0f4" : "#111216";
}
