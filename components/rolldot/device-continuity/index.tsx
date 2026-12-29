"use client";
import { type ReactNode, useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type DeviceContinuityId,
  deviceContinuityTimeline,
  launchFrames,
} from "./timeline";

export interface DeviceContinuityProps extends ProductMotionProps {
  /** Site name at the top of the screen. */
  brand?: string;
  /** Large headline on the screen. */
  title?: string;
  /** Small uppercase line above the headline. */
  category?: string;
  /** Label of the button under the headline. */
  action?: string;
  /** Shows the Launch button and pointer at the start. Without it the phone still waits as long before it grows. */
  launch?: boolean;
  /** Frames at 30 fps the phone takes to turn into a laptop, at least 1. */
  duration?: number;
  /** Your picture in the square image area of the screen, instead of the terrace drawing. */
  children?: ReactNode;
  /** Moves, trims or stretches single parts: "launch", "expand". */
  timing?: Timing<DeviceContinuityId>;
}

function Terrace({ accent, progress }: { accent: string; progress: number }) {
  const id = useId();
  const fill = (part: string) => `url(#${id}${part})`;
  const colors = {
    sky: ["#204596", "#498deb", "#75dafe", "#ffd989"],
    sea: ["#15338e", "#097bcc", "#00cace", "#9bf7dc"],
    wall: ["#fff7e2", "#ffd080", accent, "#dd5424"],
    inner: ["#661d44", "#b63730", "#f58b47", "#ffbe65"],
    stair: ["#ffc074", "#f57631", "#a33638"],
    tile: ["#ffecc5", "#ffb456"],
    pot: ["#ffe094", "#f48845", "#b04134", "#601c38"],
    leaf: ["#85d26f", "#006c60", "#002d3a"],
  };
  return (
    <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 400 400">
      <defs>
        {Object.entries(colors).map(([name, stops]) => (
          <linearGradient
            key={name}
            id={id + name}
            x2={["sea", "sky", "stair", "leaf"].includes(name) ? 0 : 1}
            y2={name === "pot" ? 0 : 1}
          >
            {stops.map((color, i) => (
              <stop
                key={color + i}
                offset={i / (stops.length - 1)}
                stopColor={color}
              />
            ))}
          </linearGradient>
        ))}
        <radialGradient id={`${id}haze`}>
          <stop stopColor="#ffffe1" />
          <stop offset="1" stopColor="#ffd390" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M0 0H400V215H0Z" fill={fill("sky")} />
      <circle cx="258" cy="143" r="115" fill={fill("haze")} />
      <circle cx="258" cy="143" r="24" fill="#ffffec" />
      <g
        transform={`translate(${-progress * 7} 0)`}
        fill="#fffdf3"
        opacity=".8"
      >
        <path d="M98 142q17-13 34-10 5-9 24-7 11-27 35-6 15-1 18 10l32 4-77 1zM264 172l24-4q4-8 15-6 10-19 25-8 11-4 19 9l21 6Z" />
        <path d="M158 149h38l-15-2zM208 155h45l-41 2z" />
      </g>
      <path
        fill="#738ec4"
        d="M50 115l90 41 13 12 23 3 35 17 10 11 24 6 8 7H50Z"
      />
      <path fill="#2f5797" d="M80 149l73 24 20 18 31 8 12 13H80Z" />
      <path fill="#154776" d="M70 154l59 11 26 20 29 6 16 22H70Z" />
      {Array.from({ length: 18 }, (_, i) => {
        const x = 103 + ((i * 19) % 72);
        const y = 165 + (x - 103) * 0.28 + ((i * 11) % 16);
        return (
          <g key={x} transform={`translate(${x} ${y})`}>
            <path fill="#fff5c9" d="M0 0h8v9H0Z" />
            <path fill="#cb6f49" d="M0 0l4-3 6 3z" />
            <path fill="#b68e87" d="M8 0h4v9H8zM3 3h2v3H3z" />
          </g>
        );
      })}
      <path fill={fill("sea")} d="M0 211H400V308H0Z" />
      <g transform={`translate(${-12 + progress * 21} 0)`}>
        <path d="M177 250h40l-6 5h-28Z" fill="#15296a" />
        <path d="M198 248v-39l-18 39zM201 216v32h12z" fill="#fffdf1" />
        <path d="M198 209v40h-10z" fill="#f3b582" />
        <path d="M186 256h22l-5 17h-10z" fill="#fff" opacity=".26" />
      </g>
      {Array.from({ length: 82 }, (_, i) => {
        const x =
          i < 40
            ? 104 + ((i * 67) % 235)
            : 257 + Math.sin(i * 31) * (i - 35) * 0.86;
        const y = 212 + ((i * 23) % 91);
        return (
          <path
            key={x}
            transform={`translate(${x} ${y})`}
            d={`M-8 0l${7 + (i % 13)} -1.6 6 1.6z`}
            fill="#fffbd8"
            opacity={(i < 40 ? 0.25 : 0.76) + Math.sin(i + progress * 12) * 0.2}
          />
        );
      })}
      <path
        stroke="#35305b"
        strokeWidth="1.7"
        fill="none"
        transform={`translate(${progress * 14} ${-progress * 6})`}
        d="M183 91q6 0 10 6 2-6 9-7M204 85q4 0 6 4 2-5 6-5M194 108q4 0 6 4 2-5 6-5"
      />
      <path
        fill={fill("inner")}
        d="M0 0H400V307H324V171a108 108 0 0 0-216 0v136H0Z"
      />
      <path
        fill={fill("wall")}
        d="M0 0H400V307H337V163a141 141 0 0 0-282 0v144H0Z"
      />
      <path
        d="M44 306V163a152 152 0 0 1 304 0v143"
        fill="none"
        stroke="#fff1ba"
        strokeWidth="3"
        opacity=".68"
      />
      <path
        d="M50 306V163a146 146 0 0 1 292 0v143"
        fill="none"
        stroke="#bf462b"
        strokeWidth="2"
        opacity=".52"
      />
      <path fill="#b53a2b" d="M0 0h190L0 87ZM400 83l-63 95v129h63z" />
      <path d="M0 304H400V400H0Z" fill={fill("tile")} />
      <path d="M337 304l-104 96h167v-96ZM108 304l51 96H0v-96Z" fill="#ee753e" />
      <path
        d="M196 304l-49 96M232 304l10 96M289 304l83 96M0 314H400M0 330H400M0 356H400M0 394H400"
        stroke="#bf412e"
        opacity=".34"
        fill="none"
      />
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i * 37} transform={`translate(${i * 37} ${190 + i * 37})`}>
          <path d="M-200 0H35V40H-200Z" fill={fill("stair")} />
          <path d="M35 0l28 12v38L35 40Z" fill="#ae3633" />
          <path d="M-200 0H33l30 12H-200Z" fill="#fff8d5" />
          <path d="M-200 12H63v4H-200Z" fill="#ffd998" />
          <path d="M-200 16H63l-8 3H-200Z" fill="#da5236" />
        </g>
      ))}
      <ellipse cx="327" cy="366" rx="72" ry="12" fill="#9e2335" opacity=".55" />
      <path
        d="M325 303q-12-24-26-4t27 24m50-20q12-24 26-4t-27 24"
        fill="none"
        stroke="#c54d35"
        strokeWidth="9"
      />
      <path
        fill={fill("pot")}
        d="M319 276h59l-5 15q39 32-6 73h-36q-44-39-8-73Z"
      />
      <ellipse
        cx="349"
        cy="277"
        rx="30"
        ry="5"
        fill="#822138"
        stroke="#ffd681"
        strokeWidth="3"
      />
      <path
        d="M310 310q38 10 78 0m-78 7q38 10 78 0M315 338q35 10 70 0"
        fill="none"
        stroke="#ffe0a2"
        strokeWidth="3"
      />
      {Array.from({ length: 13 }, (_, i) => (
        <g
          key={i * 5}
          transform={`translate(349 278) rotate(${((i * 47) % 144) - 72 + Math.sin(i + progress * 4) * 2}) scale(${0.55 + ((i * 17) % 58) / 80})`}
        >
          <path fill={fill("leaf")} d="M0 0Q-26-32 2-102Q22-42 0 0" />
          <path fill="#003739" opacity=".57" d="M0 0L2-102Q22-42 0 0" />
        </g>
      ))}
      <g transform={`translate(${progress * 4} 0)`}>
        <path
          d="M403 0q-50 47-131 5m108 2q-29 24-28 91m45-89q-6 80-20 142"
          stroke="#5d2f3d"
          strokeWidth="5"
          fill="none"
        />
        {Array.from({ length: 65 }, (_, i) => {
          const x = i < 27 ? 246 + ((i * 47) % 157) : 338 + ((i * 13) % 70);
          const y =
            i < 27 ? ((i * 3) % 23) - 4 : ((i * 17) % 126) - (395 - x) * 0.7;
          return (
            <g
              key={x + y * 400}
              transform={`translate(${x} ${y}) rotate(${i * 29})`}
            >
              <path
                fill={i % 2 ? "#00524c" : "#458539"}
                d="M0 0q-3-19 22-18Q15 1 0 0"
              />
              <path
                fill={["#fc397b", "#e51258", "#b6094d", "#ff729a"][i % 4]}
                d="M0 0q-14 3-12-10 7-5 12 3 5-11 13-6 5 10-6 13 9 10 0 16Q-6 13 0 0"
              />
              <circle r="1.8" fill="#ffd97a" />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function Launch({ time, accent }: { time: number; accent: string }) {
  const pointer = samplePointer(
    [
      { frame: 0, x: 188, y: 125 },
      { frame: 20, x: 135, y: 42, bend: -0.14 },
      { frame: 23, x: 135, y: 42, click: true },
    ],
    time,
  );
  const live = time >= 23;
  const press = motionEase((time - 19) / 4) * (1 - motionEase((time - 23) / 5));
  return (
    <div
      style={{
        position: "absolute",
        left: 677,
        top: 304,
        opacity: 1 - motionEase((time - 35) / 9),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          width: 184,
          height: 66,
          borderRadius: 40,
          fontSize: 26,
          fontWeight: 650,
          background: `linear-gradient(180deg,#ffffff47,transparent 58%,#8d240a27), ${accent}`,
          color: "#201c18",
          transform: `scale(${1 - press * 0.06})`,
          boxShadow:
            "0 21px 30px -8px #0005,inset 0 2px 1px #ffffff90,inset 0 -3px 4px #46150135,0 0 0 5px #ffffff20",
        }}
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d={live ? "M4 13l5 5L21 6" : "M4 15v5h16v-5M12 15V3m-6 6 6-6 6 6"}
          />
        </svg>
        {live ? "Live" : "Launch"}
      </div>
      <ProductPointer
        {...pointer}
        size={46}
        accent={accent}
        opacity={1 - motionEase((time - 25) / 9)}
      />
    </div>
  );
}

export function DeviceContinuity(props: DeviceContinuityProps) {
  const {
    brand = "Atrio",
    category = "Puglia, Italy",
    title = "Villa Ora",
    action = "View stay",
    accent = "#ff9a61",
    launch = true,
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#f6fcff" : "#0b2331"),
    background:
      props.background ??
      (dark
        ? "linear-gradient(130deg,#081629 4%,#29576c 38%,#123149 65%,#060e1a 98%)"
        : "linear-gradient(140deg,#89b7ce,#e7fcff 54%,#7db7cb)"),
  });
  const timeline = useTimeline(
    deviceContinuityTimeline,
    props,
    scene.length,
    props.timing,
  );
  const travel = timeline.get("expand").progress(scene.frame);
  const p = motionEase(travel);
  const swing = Math.sin(Math.PI * travel) ** 2;
  const intro = timeline.get("launch").progress(scene.frame);
  const center = 600 - (launch ? 126 * (1 - p) : 0);
  const sweep = 0.25 * intro + 0.75 * travel;
  const metal =
    "linear-gradient(104deg,#596879,#edffff 1.1%,#717980 2.2%,#d1dce4 4.1%,#7a8996 22%,#5f6c78 53%,#929fab 86%,#b4c6cf 95.8%,#697888 98%,#e0f7ff 99%,#4a4b56)";
  const lens =
    "radial-gradient(circle at 38% 38%,#7cc5f1,#303358 20%,#040812 36%,#214b68 60%,#12111a 76%)";
  // Move the art clear of the type before making the second column taller.
  const side = motionEase((p - 0.46) / 0.54);
  const width = 290 + 606 * p;
  const height = 554 - 22 * p;
  const radius = 36 - 30 * p;
  const inset = 21 + 23 * p;
  const size = 256 + 149 * side;
  const copyWidth = 248 + 120 * side;
  const phone = 1 - motionEase(p * 4);
  const desktop = motionEase((p - 0.48) / 0.44);
  const textSize = Math.min(
    58 + 42 * side,
    (copyWidth * 2.12) / Math.max(1, title.length),
  );

  // The room is drawn for a wide frame. In a tall or square one it grows from
  // the edge of the floor, so the device keeps standing there.
  const unit = Math.min(scene.width / 1200, scene.height / 675) * scene.scale;
  const above = scene.height / unit / 2 + 257;
  const below = scene.height / unit / 2 - 257;
  const cover = Math.max(
    1,
    scene.width / unit / 4080,
    above / 1202,
    below / 688,
  );
  return (
    <ProductStage scene={scene} designWidth={1200} designHeight={675}>
      <div style={{ position: "relative", width: 1200, height: 675 }}>
        {props.background === undefined && (
          <div
            style={{
              position: "absolute",
              inset: "-90% -120%",
              overflow: "hidden",
              transform: cover > 1 ? `scale(${cover})` : undefined,
              transformOrigin: "50% 63.6%",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                transform: `translateX(${-50 * sweep}px)`,
                background:
                  "linear-gradient(124deg,transparent 38%,#ddffff22 38.5%,#aaf4ff33 43%,transparent 43.4%,transparent 44%,#dbffff19 44.4%,#dbffff19 48%,transparent 48.5%)",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: "60% 0 0",
                background: dark
                  ? "linear-gradient(#16445b00,#38607b 9%,#05111f 19%)"
                  : "linear-gradient(transparent,#f4fbff 12%,#9fb5cb 21%)",
              }}
            />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: 583,
            left: center,
            width: 640 + 566 * p,
            height: 81,
            transform: `translateX(-50%) scale(${1 - 0.25 * swing})`,
            background: "radial-gradient(ellipse,#000914bf,transparent 68%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: center,
            top: 337.5 - 9 * p,
            width,
            height,
            padding: 12,
            boxSizing: "content-box",
            transform: `translate(-50%,-50%) perspective(1700px) rotateY(${-10 * (1 - p) + 20 * swing}deg) rotateX(${-4 * swing}deg) scale(${0.98 + 0.02 * intro - 0.09 * swing})`,
            transformStyle: "preserve-3d",
            background: `linear-gradient(${127 + sweep * 74}deg,#fff 0%,transparent 14%,#00172c88 24%,transparent 34%,#ffffffb0 52%,transparent 70%),${metal}`,
            borderRadius: radius + 12,
            boxShadow:
              "0 34px 46px -13px #0008,0 10px 12px -4px #0005,inset 0 0 0 1px #ffffff85",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 3,
              borderRadius: radius + 9,
              background:
                "linear-gradient(139deg,#242732,#06070b 22%,#15171a 82%,#090a0c)",
              boxShadow: "0 0 0 1px #06090f,inset 0 1px 2px #ffffff73",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              right: -4,
              width: 7,
              borderRadius: "0 99% 99% 0",
              transform: "translateZ(-4px)",
              background:
                "linear-gradient(#fff,#71828f 10%,#c1d7de 15%,#525e73 60%,#f1ffff 90%,#536172)",
              opacity: phone,
            }}
          />
          {[117, 173, 238].map((y, i) => (
            <div
              key={y}
              style={{
                opacity: phone,
                position: "absolute",
                top: y,
                left: -3,
                width: 4,
                height: i === 0 ? 32 : 51,
                background:
                  "linear-gradient(#f3fcff,#969fa2 10%,#5a6c76 94%,#fff)",
                borderRadius: 3,
                boxShadow: "-1px 1px 1px #071729",
              }}
            />
          ))}
          <div
            style={{
              position: "relative",
              width,
              height,
              overflow: "hidden",
              borderRadius: radius,
              background: dark
                ? "linear-gradient(125deg,#143342,#071724 82%)"
                : "linear-gradient(123deg,#fff,#e4f3fa)",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 39 - 15 * p,
                left: inset,
                right: inset,
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 23 + 5 * p,
                letterSpacing: "-.055em",
                fontWeight: 650,
              }}
            >
              <svg
                aria-hidden="true"
                width="23"
                height="25"
                viewBox="0 0 23 25"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
              >
                <path d="M2 24V11a9.5 9.5 0 0 1 19 0v13M7 24V11a4.5 4.5 0 0 1 9 0v13" />
              </svg>
              <span style={{ ...motionClip, maxWidth: 180 + 100 * p }}>
                {brand}
              </span>
              <svg
                aria-hidden="true"
                width="22"
                height="18"
                style={{ marginLeft: "auto", opacity: 1 - desktop }}
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M0 5H22M5 13H22" />
              </svg>
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: 30,
                  fontSize: 18,
                  fontWeight: 500,
                  letterSpacing: "-.015em",
                  opacity: desktop,
                }}
              >
                <span>Stays</span>
                <span>Journal</span>
                <svg
                  aria-hidden="true"
                  width="21"
                  height="24"
                  viewBox="0 0 21 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M3 2h15v19l-7.5-5L3 21Z" />
                </svg>
              </div>
            </div>

            <div
              style={{
                position: "absolute",
                top: 84 + 4 * p,
                right: 17 + 27 * p,
                width: size,
                height: size,
                borderRadius: 5,
                boxShadow: "0 12px 30px -16px #0008",
                overflow: "hidden",
              }}
            >
              {props.children ?? <Terrace accent={accent} progress={sweep} />}
            </div>
            <div
              style={{
                position: "absolute",
                left: inset,
                top: 364 - 178 * side,
                width: copyWidth,
              }}
            >
              <div
                style={{
                  ...motionClip,
                  textTransform: "uppercase",
                  fontWeight: 600,
                  letterSpacing: ".14em",
                  fontSize: 13 + 2 * side,
                  opacity: 0.75,
                }}
              >
                {category}
              </div>
              <div
                style={{
                  ...motionClip,
                  fontSize: Math.max(28, textSize),
                  fontFamily:
                    props.fontFamily && props.fontFamily !== "Instrument Sans"
                      ? scene.type.fontFamily
                      : "Georgia, 'Times New Roman', serif",
                  fontWeight: 400,
                  letterSpacing: "-.057em",
                  marginTop: 6,
                  lineHeight: 1.13,
                }}
              >
                {title}
              </div>
              <div
                style={{
                  position: "absolute",
                  top: 100 + 55 * side,
                  display: "flex",
                  alignItems: "center",
                  gap: 15,
                  width: "max-content",
                  maxWidth: "100%",
                  boxSizing: "border-box",
                  padding: "12px 21px",
                  background: scene.color,
                  color: dark ? "#0b1c29" : "#f5fbff",
                  borderRadius: 40,
                  fontWeight: 600,
                  fontSize: 18 + 2 * side,
                }}
              >
                <span style={motionClip}>{action}</span>
                <svg
                  aria-hidden="true"
                  width="17"
                  height="17"
                  viewBox="0 0 17 17"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="1.8"
                  style={{ flexShrink: 0 }}
                >
                  <path d="M2 15 15 2M3 2h12v12" />
                </svg>
              </div>
            </div>

            <div
              style={{
                position: "absolute",
                opacity: desktop,
                bottom: 43,
                left: inset,
                display: "flex",
                alignItems: "center",
                gap: 14,
                fontSize: 15,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              01
              <div style={{ width: 126, height: 1, background: scene.edge }}>
                <div
                  style={{ width: 31, height: 1, background: scene.color }}
                />
              </div>
              <span style={{ opacity: 0.6 }}>04</span>
              <svg
                aria-hidden="true"
                width="72"
                height="22"
                viewBox="0 0 72 22"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                style={{ marginLeft: 48 }}
              >
                <path opacity=".5" d="M25 11H2l8-8M2 11l8 8" />
                <path d="M45 11h23l-8-8m8 8-8 8" />
              </svg>
            </div>
            <div
              style={{
                position: "absolute",
                left: 28,
                right: 26,
                top: 11,
                opacity: phone,
                display: "flex",
                justifyContent: "space-between",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              9:41
              <svg
                aria-hidden="true"
                width="48"
                height="13"
                viewBox="0 0 48 13"
                fill="currentColor"
              >
                <path d="M1 11V8h2v3ZM5 11V6h2v5ZM9 11V4h2v7ZM13 11V2h2v9ZM18 5q5-6 11 0l-5.5 6Z" />
                <rect x="32" y="3" width="15" height="8" rx="2" />
              </svg>
            </div>
            <div
              style={{
                position: "absolute",
                left: "50%",
                transform: "translateX(-50%)",
                top: 9,
                width: 78,
                height: 20,
                borderRadius: 20,
                background: "#010307",
                opacity: phone,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  right: 7,
                  top: 6,
                  background: lens,
                  width: 8,
                  height: 8,
                  borderRadius: 9,
                }}
              />
            </div>
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `linear-gradient(119deg,transparent ${sweep * 155 - 59}%,#efffff16 ${sweep * 155 - 24}%,transparent ${sweep * 155 - 23}%)`,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: "50%",
                transform: "translateX(-50%)",
                bottom: 9,
                width: 96,
                height: 4,
                borderRadius: 4,
                background: scene.color,
                opacity: phone,
              }}
            />
          </div>
          <div
            style={{
              position: "absolute",
              top: 4,
              left: "50%",
              width: 5,
              height: 5,
              borderRadius: "50%",
              background: lens,
              opacity: desktop,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "calc(100% - 5px)",
              left: -82,
              right: -82,
              height: 26,
              borderRadius: "3px 3px 38px 38px / 3px 3px 22px 22px",
              background: `linear-gradient(#ffffff 0%,#ffffff1c 8%,transparent 41%,#12273340 56%,#0b111cbd 85%,#020715 100%),${metal}`,
              boxShadow: "0 9px 10px -6px #0009",
              transformOrigin: "top",
              transform: `scale(${0.78 + 0.22 * desktop},${desktop})`,
              opacity: desktop,
            }}
          >
            <div
              style={{
                margin: "auto",
                width: 158,
                height: 10,
                borderRadius: "0 0 12px 12px",
                background:
                  "linear-gradient(90deg,#394552,#afbdc6 7%,#8393a2 93%,#424953)",
                boxShadow: "inset 0 -1px 2px #ffffff6b,0 1px 1px #fff8",
              }}
            />
          </div>
        </div>
        {launch && (
          <Launch
            time={timeline.get("launch").progress(scene.frame) * launchFrames}
            accent={accent}
          />
        )}
      </div>
    </ProductStage>
  );
}
