"use client";

import { type CSSProperties, useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  defaultEvents,
  defaultSources,
  defaultTimes,
  type SourceStreamId,
  sourceStreamTimeline,
} from "./timeline";

export interface SourceStreamProps extends ProductMotionProps {
  /** Question in the input window before it is sent. */
  prompt?: string;
  /** Heading of the summary that opens at the end. */
  title?: string;
  /** Date above the question and at the top of the summary. */
  date?: string;
  /** Names of the four apps: mail, docs, chat, code. A missing entry keeps the sample name. */
  sources?: string[];
  /** One line of activity per app, in the same order as `sources`. Four are shown. */
  events?: string[];
  /** Time of each activity, in the same order as `sources`. Four are shown. */
  times?: string[];
  /** Time in frames at 30 fps when the question is sent. */
  sendAt?: number;
  /** Moves, trims or stretches single parts: "send", "gather", "recap", "events". */
  timing?: Timing<SourceStreamId>;
}

const apps = [
  {
    hue: "#3784ff",
    highlight: "#83eaff",
    path: "mail",
    x: -347,
    y: -218,
    angle: -5,
  },
  {
    hue: "#8954fa",
    highlight: "#f0aaff",
    path: "docs",
    x: 330,
    y: -223,
    angle: 5,
  },
  {
    hue: "#089978",
    highlight: "#75ffdb",
    path: "chat",
    x: -321,
    y: 228,
    angle: 4,
  },
  {
    hue: "#ed4476",
    highlight: "#ffb79b",
    path: "code",
    x: 354,
    y: 215,
    angle: -5,
  },
];
type App = (typeof apps)[number];
const line: CSSProperties = { display: "flex", alignItems: "center" };
const center: CSSProperties = {
  position: "absolute",
  left: "50%",
  top: "50%",
  transform: "translate(-50%, -50%)",
};
const digits: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  letterSpacing: "-.02em",
};

function Icon({ app, size }: { app: App; size: number }) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 80 80"
      style={{
        // In the line, also where Tailwind makes every symbol a block.
        display: "inline",
        verticalAlign: "baseline",
        flexShrink: 0,
        overflow: "visible",
        filter: "drop-shadow(0 6px 6px #03061d45)",
      }}
    >
      <defs>
        <linearGradient id={id} x2=".28" y2="1">
          <stop stopColor={app.highlight} />
          <stop offset=".62" stopColor={app.hue} />
          <stop offset="1" stopColor={app.hue} />
        </linearGradient>
        <linearGradient id={`${id}s`} x2=".2" y2="1">
          <stop stopColor="white" />
          <stop offset=".76" stopColor="#edf5ff" />
          <stop offset="1" stopColor={app.highlight} />
        </linearGradient>
        {/* As a filter element: Safari draws no CSS filter inside an SVG. */}
        <filter
          id={`${id}c`}
          filterUnits="userSpaceOnUse"
          x="-10"
          y="-10"
          width="100"
          height="105"
          colorInterpolationFilters="sRGB"
        >
          <feDropShadow dx="0" dy="3" stdDeviation="2" floodColor="#06134850" />
        </filter>
      </defs>
      <rect x="1" y="5" width="78" height="77" rx="22" fill={app.hue} />
      <rect x="1" y="5" width="78" height="77" rx="22" fill="#05073970" />
      <rect
        x="1"
        y="1"
        width="78"
        height="77"
        rx="22"
        fill={`url(#${id})`}
        stroke="#ffffff99"
        strokeWidth="1.5"
      />
      <path d="M5 38V21Q6 6 22 5H60Q70 6 73 16Q35 13 5 38" fill="#ffffff38" />
      <g fill={`url(#${id}s)`} filter={`url(#${id}c)`}>
        {app.path === "mail" ? (
          <>
            <rect x="13" y="21" width="54" height="38" rx="6" fill="#abd8ff" />
            <path d="M14 56L39 35L66 56Q65 59 60 59H20Q15 59 14 56" />
            <path
              d="M13 26Q13 20 20 20H60Q67 20 67 26L44 43Q40 46 36 43Z"
              stroke="#528ffa"
              strokeWidth="2"
            />
          </>
        ) : app.path === "docs" ? (
          <>
            <rect
              x="18"
              y="16"
              width="36"
              height="46"
              rx="6"
              transform="rotate(-13 36 39)"
              fill="#e1c4ff"
            />
            <g transform="rotate(8 42 39)">
              <rect x="24" y="15" width="38" height="48" rx="5" />
              <path
                stroke={app.hue}
                strokeWidth="3.5"
                strokeLinecap="round"
                d="M33 28h20M33 37h20M33 46h12"
              />
            </g>
          </>
        ) : app.path === "chat" ? (
          <>
            <path
              d="M66 61L54 56C19 62 19 24 48 24C65 24 76 41 63 51Z"
              fill="#79ffdc"
            />
            <path d="M15 60L19 49C4 34 19 17 36 17C68 17 68 56 31 54Z" />
            {[26, 36, 46].map((x) => (
              <circle key={x} cx={x} cy="36" r="3" fill={app.hue} />
            ))}
          </>
        ) : (
          <path d="M25 25L10 40L25 55L31 49L22 40L31 31ZM54 25L69 40L54 55L48 49L57 40L48 31ZM41 17H49L38 63H30Z" />
        )}
      </g>
    </svg>
  );
}

function Tunnel({
  travel,
  intensity,
  dark,
  cover,
}: {
  travel: number;
  intensity: number;
  dark: boolean;
  cover: number;
}) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      width="1920"
      height="1280"
      viewBox="-960 -640 1920 1280"
      style={{
        ...center,
        transform:
          cover > 1
            ? `translate(-50%, -50%) scale(${cover})`
            : center.transform,
        overflow: cover > 1 ? "visible" : undefined,
        opacity: (dark ? 0.72 : 0.46) + intensity * 0.28,
      }}
    >
      <defs>
        {apps.map((app) => (
          <linearGradient
            key={app.path}
            id={id + app.path}
            x1="0"
            x2="1"
            y1="0"
            y2="0"
          >
            <stop stopColor={app.highlight} />
            <stop offset=".26" stopColor={app.hue} />
            <stop offset="1" stopColor={app.hue} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>
      <g transform={`rotate(${-12 + travel * 14}) scale(1.48 1)`}>
        {Array.from({ length: 14 }, (_, i) => {
          const f = ((i + 14 - ((travel * 4) % 14)) / 14) % 1;
          const r = 38 + 850 * f ** 2;
          const app = apps[i % 4];
          return (
            <g key={i} opacity={Math.sin(f * Math.PI)}>
              <circle
                r={r}
                fill="none"
                stroke={app.hue}
                strokeWidth={r * 0.07}
                opacity=".052"
              />
              <circle
                r={r}
                fill="none"
                stroke={app.hue}
                strokeWidth={1}
                opacity=".27"
              />
              <circle
                r={r + 4}
                fill="none"
                stroke={dark ? app.highlight : app.hue}
                strokeWidth={1.6}
                strokeDasharray={`${r * 0.45} ${r * 0.03} 2 ${r * 0.02} 2 ${r * 0.8}`}
                strokeDashoffset={i * 33}
                opacity=".34"
              />
            </g>
          );
        })}
      </g>
      {Array.from({ length: 95 }, (_, i) => {
        const angle = (i * 137.508) % 360;
        const app =
          apps[angle < 90 ? 3 : angle < 180 ? 2 : angle < 270 ? 0 : 1];
        const t = (i * 0.417 + 4 - travel * 2.7) % 1;
        const x = 44 + 780 * t * t;
        const width = 3 + ((i * 73) % 96) * (1 + intensity * 1.6);
        return (
          <g
            key={i}
            transform={`rotate(${angle})`}
            fill={`url(#${id + app.path})`}
          >
            <path
              d={`M45 0 L820 -${i % 4 === 0 ? 95 : 13} L820 16Z`}
              opacity={0.05 + intensity * 0.085}
            />
            <g opacity={Math.sin(t * Math.PI)}>
              <rect x={x} width={width} height={i % 4 === 0 ? 3 : 1.2} />
              <rect
                x={x}
                y="-3"
                width={width * 1.25}
                height="8"
                opacity=".14"
              />
              <circle
                cx={x}
                cy="1"
                r={i % 4 === 0 ? 2.3 : 1.1}
                fill={dark ? "white" : app.hue}
              />
            </g>
          </g>
        );
      })}
    </svg>
  );
}

function Fragment({
  app,
  progress,
  dark,
}: {
  app: App;
  progress: number;
  dark: boolean;
}) {
  const ink = dark ? app.highlight : app.hue;
  return (
    <svg
      width="116"
      height="44"
      viewBox="0 0 116 44"
      aria-hidden="true"
      style={{ flexShrink: 0, opacity: progress }}
    >
      {app.path === "mail" ? (
        <g transform={`translate(${(1 - progress) * 38} 0)`}>
          {[0, 1, 2].map((i) => (
            <g
              key={i}
              transform={`translate(${i * 25 + 9} ${10 - i * 3}) rotate(${8 * i - 9} 26 15)`}
            >
              <rect
                width="47"
                height="32"
                rx="5"
                fill={i === 2 ? app.hue : dark ? "#27355e" : "#d5e5ff"}
                stroke={ink}
              />
              <path
                d="M1 4L24 20L46 4"
                fill="none"
                stroke={i === 2 ? "white" : ink}
                strokeWidth="1.5"
              />
            </g>
          ))}
        </g>
      ) : app.path === "docs" ? (
        <g stroke={ink} strokeWidth="2" fill="none">
          <path d="M10 10H51V33H102" strokeDasharray="4 3" />
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${10 + i * 41} ${i * 10 + 2})`}>
              <rect width="21" height="18" rx="4" fill={app.hue} />
              <path
                d="M5 9l4 4 7-8"
                stroke="white"
                pathLength="1"
                strokeDasharray={`${progress} 1`}
              />
            </g>
          ))}
        </g>
      ) : app.path === "chat" ? (
        <>
          <path
            d="M12 5h52q6 0 6 6v11q0 6-6 6H21L8 36V12Q8 5 12 5"
            fill={ink}
            opacity=".4"
          />
          <path
            d="M45 15h54q6 0 6 6v21l-10-6H45q-6 0-6-6v-9q0-6 6-6"
            fill={app.hue}
          />
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={59 + i * 13}
              cy={
                25 -
                5 * Math.sin(Math.PI * motionEase(progress * 1.6 - i * 0.3))
              }
              r="3"
              fill="white"
            />
          ))}
        </>
      ) : (
        <g stroke={ink} strokeWidth="2.5">
          <path
            d="M8 31H110M25 31C44 31 37 10 54 10H72C89 10 80 31 100 31"
            fill="none"
            pathLength="1"
            strokeDasharray={`${progress} 1`}
          />
          {[22, 56, 75, 99].map((x, i) => (
            <circle
              key={x}
              cx={x}
              cy={i === 0 || i === 3 ? 31 : 10}
              r="5"
              fill={app.hue}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
export function SourceStream(props: SourceStreamProps) {
  const {
    prompt = "What did I work on today?",
    title = "Your day in review",
    date = "Tuesday, May 12",
    accent = "#ff7852",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background: props.background ?? (dark ? "#03071b" : "#e4eafe"),
    ink: props.ink ?? (dark ? "#fafdff" : "#101531"),
  });
  const timeline = useTimeline(
    sourceStreamTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: SourceStreamId) =>
    timeline.get(id).progress(scene.frame);
  const send = progress("send");
  const gather = progress("gather");
  const recap = motionEase(progress("recap"));
  const events = progress("events");
  const close = motionEase((send - 0.18) / 0.82);
  const open = 1 - close;
  const pulse = Math.sin(Math.PI * gather);
  const muted = dark ? "#b5c3e3" : "#505f81";
  const orbit = useId();
  const travel =
    motionEase(gather) * 0.78 + 0.14 * close + 0.08 * motionEase(events);
  const panel: CSSProperties = {
    ...scene.panel,
    background: dark
      ? "linear-gradient(147deg,#263358fa,#0a1028fc 42%,#0d132efa 76%,#231a39fc)"
      : "linear-gradient(147deg,#ffffff,#f6f9fffc 75%,#e0e6ff)",
    border: dark ? "1px solid #b0caff66" : "1px solid #ffffff",
    boxShadow: dark
      ? "0 30px 60px -15px #000c,0 0 0 7px #cbd9ff12,inset 0 2px 3px #ffffff38,inset 0 -3px 4px #738bff19"
      : "0 32px 64px -14px #2b40854d,0 0 0 8px #ffffff50,inset 0 2px 4px white",
  };
  const entries = apps.map((app, i) => ({
    ...app,
    name: props.sources?.[i] ?? defaultSources[i],
    time: props.times?.[i] ?? defaultTimes[i],
    event: props.events?.[i] ?? defaultEvents[i],
  }));
  // The same square holds the mark between the two layouts.
  const width = 100 + 740 * open + 872 * recap;
  const height = 100 + 94 * open + 442 * recap;
  // The tunnel is drawn for a wide frame. Grow it to cover a tall or square one.
  const unit = Math.min(scene.width / 1280, scene.height / 720) * scene.scale;
  const cover = Math.max(
    1,
    scene.width / unit / 1920,
    scene.height / unit / 1280,
  );
  return (
    <ProductStage scene={scene} designWidth={1280}>
      <div style={{ position: "relative", width: 1280, height: 720 }}>
        <Tunnel travel={travel} intensity={pulse} dark={dark} cover={cover} />
        <div
          style={{
            ...center,
            width: 870,
            height: 870,
            opacity: 0.08 + 0.6 * pulse,
            background: `radial-gradient(closest-side,#fff 0%,${accent} 12%,#6f80ff77 38%, transparent 85%)`,
          }}
        />
        {gather < 1 &&
          entries.map((app, i) => {
            // Project the card and its trail along the same ray as it recedes.
            const fly = motionEase((gather - i * 0.105) / 0.685);
            const z = (1 - fly) / (1 + fly * 0.65);
            const depth = z * (1 + 0.04 * close);
            const angle = Math.atan2(app.y, app.x);
            const radius = Math.hypot(app.x, app.y);
            return (
              <div key={app.path}>
                <div
                  style={{
                    position: "absolute",
                    top: 360,
                    left: 640,
                    width: radius * 1.52,
                    height: 2,
                    background: `linear-gradient(90deg, transparent, ${app.hue} ${depth * 65}%, transparent)`,
                    transformOrigin: "left",
                    transform: `rotate(${angle}rad)`,
                    opacity: pulse * 0.72,
                  }}
                />
                <div
                  style={{
                    ...panel,
                    ...center,

                    width: 382,
                    height: 132,
                    padding: "18px 20px",
                    borderRadius: 24,
                    background: `linear-gradient(118deg,${app.hue}36,transparent 58%), ${panel.background}`,
                    opacity: 1 - motionEase((fly - 0.59) / 0.41),
                    transform: `translate(-50%, -50%) translate(${app.x * depth}px,${app.y * depth}px) perspective(850px) rotate(${app.angle * z}deg) rotateY(${Math.sign(app.x) * (10 + fly * 32)}deg) scale(${depth})`,
                  }}
                >
                  <div
                    style={{
                      ...line,
                      gap: 12,
                      fontSize: 23,
                      fontWeight: 600,
                      paddingLeft: 76,
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: -17,
                        left: 5,
                        transform: `rotate(${-app.angle * 2}deg) translateY(${-14 * close}px)`,
                      }}
                    >
                      <Icon app={app} size={80} />
                    </div>
                    <span style={{ ...motionClip, flex: 1 }}>{app.name}</span>
                    <span
                      style={{
                        ...digits,
                        ...motionClip,
                        maxWidth: 109,
                        fontSize: 19,
                        color: muted,
                      }}
                    >
                      {app.time}
                    </span>
                  </div>
                  <div style={{ ...motionClip, fontSize: 23, marginTop: 23 }}>
                    {app.event}
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      height: 3,
                      left: 22,
                      right: 22,
                      bottom: 13,
                      borderRadius: 8,
                      background: scene.edge,
                    }}
                  >
                    <div
                      style={{
                        width: `${(1 - fly) * 100}%`,
                        height: "100%",
                        background: `linear-gradient(90deg,${app.hue},${app.highlight})`,
                        borderRadius: 8,
                        boxShadow: `0 0 8px ${app.hue}88`,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        <div
          style={{
            ...center,
            ...panel,
            width,
            height,
            borderRadius: 30 + 16 * close * (1 - recap),
            overflow: "hidden",
          }}
        >
          <svg
            aria-hidden="true"
            width={60}
            height={60}
            viewBox="0 0 60 60"
            style={{
              position: "absolute",
              left: 19 + 8 * open + 14 * recap,
              top: 19 + 2 * open + 16 * recap,
              transform: `rotate(${gather * 270}deg) scale(${1 - 0.38 * open - 0.1 * recap + 0.15 * pulse})`,
            }}
          >
            <defs>
              <linearGradient id={orbit} x1="0" x2="1" y1="0" y2="1">
                <stop stopColor="#fff4dd" />
                <stop offset=".34" stopColor={accent} />
                <stop offset="1" stopColor="#e94786" />
              </linearGradient>
            </defs>
            {Array.from({ length: 10 }, (_, i) => (
              <path
                key={i}
                d="M27 21Q25 12 40 1Q49 5 51 9Q32 14 31 22Z"
                fill={`url(#${orbit})`}
                transform={`rotate(${i * 36} 30 30)`}
              />
            ))}
          </svg>
          {open > 0 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                width: 838,
                transformOrigin: "top left",
                transform: `scale(${(width - 2) / 838})`,
                opacity: 1 - motionEase((send - 0.18) / 0.37),
              }}
            >
              <div
                style={{
                  ...motionClip,
                  color: muted,
                  margin: "38px 40px 0 88px",
                  fontSize: 22,
                }}
              >
                {date}
              </div>
              <div style={{ ...line, gap: 20, margin: "28px 36px 0" }}>
                <span
                  style={{
                    ...motionClip,
                    flex: 1,
                    fontSize: Math.max(28, Math.min(46, 1260 / prompt.length)),
                    fontWeight: 550,
                  }}
                >
                  {prompt}
                </span>
                <div
                  style={{
                    ...line,
                    justifyContent: "center",
                    width: 64,
                    height: 64,
                    borderRadius: "50%",
                    background: `linear-gradient(145deg,#ffffff60,transparent 60%),${accent}`,
                    boxShadow: `0 4px 18px ${accent}66,inset 0 2px 3px #fff8`,
                    overflow: "hidden",
                    transform: `scale(${1 - 0.14 * Math.sin(Math.PI * motionEase(send * 3))})`,
                  }}
                >
                  <svg
                    aria-hidden="true"
                    width="34"
                    height="34"
                    viewBox="0 0 32 32"
                    style={{
                      transform: `translateY(${-52 * motionEase((send - 0.14) / 0.42)}px)`,
                    }}
                  >
                    <path
                      d="M16 27V5m-10 10L16 5l10 10"
                      fill="none"
                      stroke="#1b1816"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>
            </div>
          )}
          {recap > 0 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                width: 970,
                transformOrigin: "top left",
                transform: `scale(${(width - 2) / 970})`,
                opacity: motionEase((recap - 0.55) / 0.45),
              }}
            >
              <div
                style={{
                  ...line,
                  gap: 20,
                  margin: "0 44px",
                  height: 128,
                  paddingLeft: 68,
                  borderBottom: `1px solid ${scene.edge}`,
                }}
              >
                <span
                  style={{
                    ...motionClip,
                    fontSize: 44,
                    fontWeight: 600,
                    flex: 1,
                  }}
                >
                  {title}
                </span>
                <span
                  style={{
                    ...motionClip,
                    maxWidth: 245,
                    fontSize: 22,
                    color: muted,
                  }}
                >
                  {date}
                </span>
              </div>
              <div style={{ margin: "12px 44px" }}>
                {entries.map((app, i) => {
                  const reveal = motionEase((events - i * 0.195) / 0.415);
                  return (
                    <div
                      key={app.path}
                      style={{
                        ...line,
                        height: 94,
                        opacity: reveal,
                        transform: `translateY(${(1 - reveal) * 16}px)`,
                      }}
                    >
                      <span
                        style={{
                          ...digits,
                          ...motionClip,
                          width: 84,
                          fontSize: 22,
                          color: muted,
                        }}
                      >
                        {app.time}
                      </span>
                      <div
                        style={{
                          ...line,
                          position: "relative",
                          marginRight: 24,
                          justifyContent: "center",
                          width: 20,
                        }}
                      >
                        {i < 3 && (
                          <div
                            style={{
                              position: "absolute",
                              top: 20,
                              width: 2,
                              height:
                                66 *
                                motionEase((events - i * 0.195 - 0.2) / 0.3),
                              background: `linear-gradient(${app.hue},${apps[i + 1].hue})`,
                              opacity: 0.7,
                            }}
                          />
                        )}
                        <div
                          style={{
                            width: 11,
                            height: 11,
                            borderRadius: 10,
                            background: accent,
                            boxShadow: `0 0 0 5px ${app.hue}42,0 0 18px ${app.hue}`,
                          }}
                        />
                      </div>
                      <div
                        style={{
                          transform: `perspective(240px) rotateY(${(1 - reveal) * 65}deg)`,
                        }}
                      >
                        <Icon app={app} size={54} />
                      </div>
                      <div style={{ margin: "0 20px", minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            ...motionClip,
                            fontSize: 18,
                            letterSpacing: "-.01em",
                            fontWeight: 600,
                            color: dark ? app.highlight : muted,
                            marginBottom: 4,
                          }}
                        >
                          {app.name}
                        </div>
                        <div
                          style={{
                            ...motionClip,
                            fontSize: 27,
                            fontWeight: 550,
                          }}
                        >
                          {app.event}
                        </div>
                      </div>
                      <Fragment app={app} progress={reveal} dark={dark} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </ProductStage>
  );
}
