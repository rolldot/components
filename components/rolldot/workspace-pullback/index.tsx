"use client";
import { type CSSProperties, type ReactNode, useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type WorkspacePullbackId,
  workspacePullbackTimeline,
} from "./timeline";

type Slot = "canvas" | "palette" | "typeface" | "audio" | "shapes";

export interface WorkspacePullbackProps extends ProductMotionProps {
  /** Title of the large canvas window in the middle. */
  project?: string;
  /** Title of the top left window with color swatches. */
  palette?: string;
  /** Title of the bottom left window with the type sample. */
  typeface?: string;
  /** Title of the top right window with the waveform. */
  audio?: string;
  /** Title of the bottom right window with the line drawing. */
  shapes?: string;
  /** Set to false to hide the dock of five icons. The canvas window then sits lower. */
  showDock?: boolean;
  /** Your own content for window bodies: `canvas`, `palette`, `typeface`, `audio`, `shapes`. */
  slots?: Partial<Record<Slot, ReactNode>>;
  /** Moves, trims or stretches single parts: "art", "camera", "windows", "dock". */
  timing?: Timing<WorkspacePullbackId>;
}

const paths = {
  canvas: "M3 4H21V20H3ZM3 17 10 10 14 14 17 11 21 15M15 8h.1",
  palette:
    "M12 3a9 9 0 1 0 0 18c5 0-1-6 4-6h2C24 15 21 3 12 3ZM7 12h.2M10 8h.2M15 8h.2",
  typeface: "M3 19 9 4 15 19M5 14h8M17 9h5m-2.5 0v10",
  audio: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  shapes:
    "M12 3 3 13 12 21 21 13ZM12 3v8m0 0a2 2 0 1 0 .1 0ZM6 16l-2 5m14-5 2 5",
  layers: "M2 8 12 3 22 8 12 13ZM2 12l10 5 10-5M2 16l10 5 10-5",
  pointer: "M4 3 21 12 13 14 10 21Z",
  crop: "M6 2v16h16M2 6h16v16",
  export: "M12 14V3m-5 5 5-5 5 5M4 13v7h16v-7",
  play: "M6 4 20 12 6 20Z",
  dots: "M5 12h.2M12 12h.2M19 12h.2",
};
function Icon({
  name,
  size = 18,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={{ flexShrink: 0 }}
    >
      <path
        d={paths[name]}
        fill={name === "play" ? "currentColor" : "none"}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={name === "dots" ? 3.4 : 1.9}
      />
    </svg>
  );
}

const row: CSSProperties = { display: "flex", alignItems: "center" };
const center: CSSProperties = { ...row, justifyContent: "center" };
const repeat = (length: number) => Array.from({ length }, (_, i) => i);

// A stack of elliptical lenses. Rotating each lens changes the angle of the
// polished rim as well as which part of the reflection crosses the face.
function Sculpture({
  p,
  accent,
  wire = false,
}: {
  p: number;
  accent: string;
  wire?: boolean;
}) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox={wire ? "0 0 276 170" : "0 0 528 254"}
    >
      <defs>
        <linearGradient id={`${id}face`} x1="0" x2="1" y1="0" y2=".23">
          {[
            "#0c1150",
            "#6057d9",
            "#b3d3ff",
            "#f8fbff",
            "#8aa4fc",
            "#3c34a4",
            "#171659",
            "#0c1643",
            "#4536b3",
            "#8561e5",
            "#ec9bd7",
            accent,
            "#ffefd8",
            "#edfaff",
            "#8d92fe",
            "#22205d",
          ].map((stopColor, i) => (
            <stop key={i} offset={i / 15} stopColor={stopColor} />
          ))}
        </linearGradient>
        <linearGradient id={`${id}rim`} x1="0" x2=".95" y1="0" y2=".65">
          {[
            "#33336d",
            "#ffffff",
            "#affdff",
            "#343458",
            "#cecfff",
            "#fff",
            "#7a54a7",
            accent,
            "#fff",
            "#29339a",
          ].map((stopColor, i) => (
            <stop key={i} offset={i / 9} stopColor={stopColor} />
          ))}
        </linearGradient>
        <linearGradient id={`${id}sky`} x2=".5" y2="1">
          <stop stopColor="#0d1434" />
          <stop offset=".48" stopColor="#34368e" />
          <stop offset=".84" stopColor="#807eea" />
          <stop offset="1" stopColor="#e9b3e1" />
        </linearGradient>
        <radialGradient id={`${id}pool`}>
          <stop stopColor="#191145" stopOpacity=".84" />
          <stop offset="1" stopColor="#120556" stopOpacity="0" />
        </radialGradient>
      </defs>
      {!wire && (
        <>
          <rect width="528" height="254" fill={`url(#${id}sky)`} />
          <ellipse
            cx="371"
            cy="229"
            rx="125"
            ry="15"
            fill={`url(#${id}pool)`}
          />
          <g fill="#fff">
            <path
              d="M25 25H42M33.5 16v18M27.5 19l12 12M39.5 19l-12 12"
              stroke="white"
              strokeWidth="2"
            />
            <text
              x="54"
              y="29"
              fontSize="10"
              letterSpacing="2"
              fontWeight="600"
            >
              STUDY / 01
            </text>
            <text
              x="20"
              y="145"
              fontSize="83"
              fontWeight="600"
              letterSpacing="-5"
              textLength="205"
              lengthAdjust="spacingAndGlyphs"
            >
              Dawn
            </text>
            <path d="M26 166H226" stroke="white" opacity=".55" />
            {repeat(34).map((i) => (
              <rect
                key={i}
                x={27 + i * 2.35}
                y={191}
                height={24}
                width={i % 3 === 0 ? 2 : i % 5 === 0 ? 1.4 : 0.6}
              />
            ))}
            <path
              d="M205 212l21-21m-20 0h20v20"
              fill="none"
              stroke="#fff"
              strokeWidth="2.4"
            />
          </g>
        </>
      )}
      <g
        transform={wire ? "translate(138 85) scale(.62)" : "translate(377 126)"}
      >
        <g transform={`scale(.87) rotate(${-28 + 18 * p})`}>
          {repeat(32).map((i) => {
            const angle = i * 0.154 + p * 1.82;
            const y = 76 - i * 4.9;
            const x = Math.sin(angle) * 13;
            const width = 86 + 11 * Math.cos(angle * 2.1);
            const tilt = Math.sin(angle) * 29;
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${tilt})`}>
                {!wire && (
                  <ellipse
                    rx={width}
                    ry={23}
                    cy="3"
                    fill="#121141"
                    stroke={`url(#${id}rim)`}
                    strokeWidth="1.2"
                  />
                )}
                <ellipse
                  rx={width}
                  ry={23}
                  fill={wire ? "none" : `url(#${id}face)`}
                  stroke={wire ? "#a493fe" : `url(#${id}rim)`}
                  strokeWidth={wire ? 1.5 : 1.9}
                />
                {!wire && (
                  <ellipse
                    rx={width * 0.79}
                    ry="17"
                    fill="none"
                    stroke="#ffffff50"
                    strokeWidth=".65"
                  />
                )}
              </g>
            );
          })}
        </g>
        {wire && (
          <g stroke="#947cff" strokeWidth="2">
            <rect x="-114" y="-119" width="228" height="238" fill="none" />
            {[-114, 114].flatMap((x) =>
              [-119, 119].map((y) => (
                <rect
                  key={`${x}-${y}`}
                  x={x - 5}
                  y={y - 5}
                  width="10"
                  height="10"
                  fill="#fff"
                />
              )),
            )}
          </g>
        )}
      </g>
    </svg>
  );
}

function Dial({ amount }: { amount: number }) {
  return (
    <div
      style={{
        ...center,
        width: 48,
        height: 48,
        borderRadius: "50%",
        background:
          "repeating-conic-gradient(#9599a8 0 2deg,transparent 2deg 13deg)",
      }}
    >
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: "50%",
          background:
            "conic-gradient(#9b9fb0,#fcfdff,#7c8093,#d5dbeb,#888ca3,#eff0ff,#9b9fb0)",
          boxShadow: "inset 0 0 0 1px #fff7,0 3px 4px #0008,0 0 0 2px #14162b",
          transform: `rotate(${-120 + 240 * amount}deg)`,
        }}
      >
        <div
          style={{
            margin: "3px auto",
            width: 3,
            height: 10,
            borderRadius: 3,
            background: "#181a29",
          }}
        />
      </div>
    </div>
  );
}

export function WorkspacePullback(props: WorkspacePullbackProps) {
  const { accent = "#ff795e", slots, showDock = true } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background:
      props.background ??
      (dark
        ? "linear-gradient(130deg,#070919 4%,#252a59 33%,#53538b 47%,#312961 52%,#11132c 76%,#101021)"
        : "linear-gradient(135deg,#d8dffe,#b6c1f3 30%,#eeedff 55%,#bac4f3)"),
  });
  const timeline = useTimeline(
    workspacePullbackTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: WorkspacePullbackId) =>
    timeline.get(id).progress(scene.frame);
  const art = motionEase(progress("art"));
  const arrange = motionEase(progress("windows"));
  const pull = motionEase(progress("camera"));
  const dock = motionEase(progress("dock"));
  const muted = dark ? "#aea8b1" : "#706a73";
  const edge = scene.edge;
  const colors = [accent, "#ffabd6", "#a489ff", "#485bea", "#83dcff"];
  const icons = ["palette", "typeface", "canvas", "audio", "shapes"] as const;
  const panel: CSSProperties = {
    ...scene.panel,
    position: "absolute",
    overflow: "hidden",
    border: "none",
    background: dark
      ? "linear-gradient(156deg,#38394dfc,#212232fc 38%,#151622fd)"
      : "linear-gradient(156deg,#fff,#f2f3ff)",
    boxShadow: `inset 0 0 0 1px ${edge},inset 0 2px 1px #ffffff27,inset 0 -2px 1px #08082822,0 4px 10px #06062233,0 28px 44px -12px ${dark ? "#000b" : "#46263435"}`,
  };
  function title(slot: Slot, name: string) {
    return (
      <div
        style={{
          ...row,
          height: 54,
          padding: "0 20px",
          fontSize: 18,
          fontWeight: 600,
          gap: 10,
        }}
      >
        <Icon name={slot} size={20} />
        <span style={{ ...motionClip, flex: 1 }}>{name}</span>
        {slot === "canvas" ? (
          <>
            <Icon name="layers" />
            <div
              style={{
                height: 20,
                width: 1,
                background: edge,
                margin: "0 5px",
              }}
            />
            <Icon name="export" />
          </>
        ) : (
          <Icon name="dots" />
        )}
      </div>
    );
  }

  const mini: [Exclude<Slot, "canvas">, string, ReactNode][] = [
    [
      "palette",
      props.palette ?? "Swatches",
      <div key="palette" style={{ padding: "0 20px" }}>
        {colors.map((c, i) => (
          <div
            key={icons[i]}
            style={{
              position: "absolute",
              width: 62,
              height: 115,
              borderRadius: 8,
              left: 107,
              top: 11,
              background: `linear-gradient(120deg,#fff3, transparent 70%), linear-gradient(${c} 0 73%,#e0e4f2 73%)`,
              boxShadow: "inset 0 1px 2px #fff8,0 3px 9px #08071866",
              transformOrigin: "50% 87%",
              transform: `rotate(${(i - 2) * 28 * arrange}deg)`,
            }}
          >
            <div
              style={{
                margin: "92px auto",
                width: 11,
                height: 11,
                borderRadius: "50%",
                boxShadow: "0 1px 2px #0005,inset 0 1px 1px #fff",
                background: "linear-gradient(135deg,#fff,#677698)",
              }}
            />
          </div>
        ))}
        <div
          style={{
            ...center,
            position: "absolute",
            bottom: 11,
            left: 18,
            right: 18,
            gap: 8,
            fontSize: 14,
            fontFamily: "monospace",
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: 4,
              background: accent,
            }}
          />
          <span style={motionClip}>{accent.toUpperCase()}</span>
        </div>
      </div>,
    ],
    [
      "typeface",
      props.typeface ?? "Typography",
      <div
        key="typeface"
        style={{ ...center, height: "100%", position: "relative" }}
      >
        <div
          style={{
            position: "absolute",
            width: "100%",
            height: 75,
            borderBlock: `1px dashed ${edge}`,
          }}
        />
        <span
          style={{
            fontFamily: "Georgia,serif",
            fontSize: 112,
            letterSpacing: "-.07em",
            fontStyle: "italic",
            transform: `skewX(${12 * (1 - arrange)}deg)`,
          }}
        >
          Aa
        </span>
        <div
          style={{
            position: "absolute",
            bottom: 10,
            width: 180,
            height: 3,
            background: edge,
            borderRadius: 4,
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              background: scene.color,
              borderRadius: 10,
              transform: `translate(${arrange * 115}px,-5px)`,
              boxShadow: "0 1px 4px #0004",
            }}
          />
        </div>
      </div>,
    ],
    [
      "audio",
      props.audio ?? "Sound",
      <div key="audio" style={{ padding: "12px 18px" }}>
        <div
          style={{
            ...row,
            background: "#0c1220",
            position: "relative",
            height: 78,
            padding: "0 9px",
            gap: 2,
            borderRadius: 10,
            boxShadow: "inset 0 3px 5px #000b,0 1px 1px #fff3",
          }}
        >
          {repeat(55).map((i) => (
            <div
              key={i}
              style={{
                flex: 1,
                borderRadius: 4,
                height:
                  3 + Math.abs(Math.sin(i * 0.22) * Math.cos(i * 0.77)) * 60,
                background: i < 33 * arrange ? "#7af2ce" : "#42506b",
              }}
            />
          ))}
          <div
            style={{
              position: "absolute",
              height: 70,
              width: 1.5,
              background: "#fff",
              left: 9 + 133 * arrange,
            }}
          />
        </div>
        <div style={{ ...row, gap: 10, marginTop: 12 }}>
          <div
            style={{
              ...center,
              borderRadius: "50%",
              background: "#7af2ce",
              color: "#101226",
              width: 32,
              height: 32,
              boxShadow: "inset 0 1px 2px #fff9,0 2px 6px #0004",
            }}
          >
            <Icon name="play" size={15} />
          </div>
          <div
            style={{
              fontSize: 15,
              fontVariantNumeric: "tabular-nums",
              marginRight: "auto",
            }}
          >
            0:{String(Math.floor(24 * arrange)).padStart(2, "0")}{" "}
            <span style={{ color: muted }}>/ 0:40</span>
          </div>
          <Dial amount={arrange * 0.74} />
        </div>
      </div>,
    ],
    [
      "shapes",
      props.shapes ?? "Vectors",
      <Sculpture key="shapes" wire p={arrange} accent={accent} />,
    ],
  ];
  return (
    <ProductStage
      scene={scene}
      designWidth={1280}
      designHeight={720}
      zoom={1.64 ** (1 - pull)}
    >
      <div
        style={{
          position: "relative",
          width: 1280,
          height: 720,
          transform: `translateY(${showDock ? 38 * (1 - pull) : 0}px)`,
        }}
      >
        {mini.map(([key, label, content], i) => {
          const enter = motionEase(
            (progress("windows") - 0.065 * [0, 2, 1, 3][i]) / 0.805,
          );
          return (
            <div
              key={key}
              style={{
                ...panel,
                width: 276,
                height: 224,
                left: i < 2 ? 60 : 944,
                top: i % 2 ? 372 : 124,
                opacity: enter,
                transform: `perspective(980px) translateX(${(i < 2 ? -1 : 1) * 70 * (1 - enter)}px) rotateY(${(i < 2 ? 1 : -1) * (26 - 21 * enter)}deg) scale(${0.91 + 0.09 * enter})`,
              }}
            >
              {title(key, label)}
              <div
                style={{
                  height: 170,
                  position: "relative",
                  overflow: "hidden",
                  boxShadow: `inset 0 1px ${edge}`,
                }}
              >
                {slots?.[key] ?? content}
              </div>
            </div>
          );
        })}
        <div
          style={{
            ...panel,
            width: 560,
            height: 380,
            left: 360,
            top: showDock ? 132 : 170,
          }}
        >
          {title("canvas", props.project ?? "First light")}
          <div
            style={{
              height: 254,
              margin: "0 16px",
              borderRadius: 9,
              overflow: "hidden",
              position: "relative",
            }}
          >
            {slots?.canvas ?? <Sculpture p={art} accent={accent} />}
          </div>
          <div style={{ ...row, height: 72, padding: "0 20px", gap: 6 }}>
            {(
              ["pointer", "shapes", "typeface", "crop", "palette"] as const
            ).map((tool, i) => (
              <div
                key={tool}
                style={{
                  ...center,
                  width: 36,
                  height: 36,
                  borderRadius: 9,
                  background: i === 0 ? accent : edge,
                  boxShadow: "inset 0 1px 1px #fff2,0 2px 3px #0002",
                  color: i === 0 ? "#19151c" : scene.color,
                }}
              >
                <Icon name={tool} size={19} />
              </div>
            ))}
            <span style={{ marginLeft: "auto", fontSize: 14, color: muted }}>
              100%
            </span>
            <div
              style={{
                width: 88,
                height: 4,
                background: edge,
                borderRadius: 10,
                marginLeft: 8,
              }}
            >
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 10,
                  background: scene.color,
                  transform: "translate(38px,-4px)",
                }}
              />
            </div>
          </div>
        </div>
        {showDock && (
          <div
            style={{
              ...panel,
              ...center,
              width: 296,
              height: 66,
              gap: 10,
              left: 492,
              top: 536,
              opacity: dock,
              transform: `translateY(${32 * (1 - dock)}px) scale(${0.82 + 0.18 * dock})`,
            }}
          >
            {icons.map((name, i) => (
              <div
                key={name}
                style={{
                  ...center,
                  borderRadius: 12,
                  width: 44,
                  height: 44,
                  backgroundImage:
                    "linear-gradient(135deg,#fff6,transparent 58%,#0001)",
                  backgroundColor: [
                    colors[1],
                    "#dfe9ff",
                    accent,
                    "#79caba",
                    "#bba0ff",
                  ][i],
                  color: "#221d26",
                  boxShadow: "inset 0 2px 1px #fff5,inset 0 -3px 4px #0001",
                }}
              >
                <Icon name={name} size={25} />
              </div>
            ))}
          </div>
        )}
      </div>
    </ProductStage>
  );
}
