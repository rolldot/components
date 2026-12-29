"use client";

import { useId } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type ResolutionTrailId, resolutionTrailTimeline } from "./timeline";

export interface ResolutionTrailProps extends ProductMotionProps {
  /** Draws the cards at half size without backdrop, so they sit inside your own layout. */
  inline?: boolean;
  /** Ticket ID at the top of the main card. */
  ticket?: string;
  /** Title of the problem. With "$50" here and "shipsFree" in both lines, the side card shows a shop checkout. */
  issue?: string;
  /** File path above the two code lines. */
  file?: string;
  /** Line number shown beside both code lines. Rounded and clamped to 1 through 9999. */
  line?: number;
  /** Old code line, marked with a minus. The parts that differ from `after` are highlighted. */
  before?: string;
  /** New code line, marked with a plus. The parts that differ from `before` are highlighted. */
  after?: string;
  /** Name of the test run below the code. */
  suite?: string;
  /** Number of tests that fill up as passed. Rounded and clamped to 1 through 24. */
  tests?: number;
  /** Moves, trims or stretches single parts: "inspect", "patch", "verify", "resolve". */
  timing?: Timing<ResolutionTrailId>;
}

const paths = {
  bag: "M4 7h16l1 14H3L4 7zm4 2V6a4 4 0 0 1 8 0v3",
  branch:
    "M5 6v11m14-11v1q0 5-7 5t-7 5M8 4a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 4a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 20a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  pulse: "M1 13h5l3-9 5 16 3-10 2 3h4",
  alert: "M12 7v6m0 4v.1 M3 9l6-6h6l6 6v6l-6 6H9l-6-6Z",
  inspect: "M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0",
  check: "M4 12l5.5 5.5L20 6",
  code: "M7 6l-5 6 5 6m10-12 5 6-5 6M14 4l-4 16",
  test: "M8 3h8m-6 0v7l-6 9q-.8 2 1.6 2h12.8q2.4 0 1.6-2l-6-9V3M7 15h10",
};
function Icon({
  name,
  size = 21,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      width={size}
      height={size}
      style={{ flexShrink: 0 }}
    >
      <path d={paths[name]} />
    </svg>
  );
}

// Compare whole tokens so an insertion like > to >= highlights both operators.
function compare(before: string, after: string) {
  const [a, b] = [before, after].map(
    (s) => s.match(/\s+|\w+|[=<>!+*/&|-]+|[^\s]/gu) ?? [],
  );
  let first = 0,
    last = 0;
  const length = Math.min(a.length, b.length);
  while (first < length && a[first] === b[first]) first++;
  while (
    first + last < length &&
    a[a.length - last - 1] === b[b.length - last - 1]
  )
    last++;
  return [a, b].map((parts) => [
    parts.slice(0, first).join(""),
    parts.slice(first, parts.length - last).join(""),
    parts.slice(parts.length - last).join(""),
  ]);
}

const row = { display: "flex", alignItems: "center", gap: 10 };
const mono = {
  fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
  letterSpacing: "-.025em",
};

export function ResolutionTrail(props: ResolutionTrailProps) {
  const {
    inline = false,
    ticket = "SHOP-184",
    issue = "Free shipping missing at $50",
    file = "checkout/shipping.ts",
    line = 42,
    before = "const shipsFree = total > 50",
    after = "const shipsFree = total >= 50",
    suite = "Shipping tests",
    tests = 12,
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? (dark ? "#74e3ad" : "#00764c"),
    background: props.background ?? (dark ? "#0a0c12" : "#e5ebf5"),
  });
  const { accent, muted, edge } = scene;
  const red = dark ? "#ff8b89" : "#ba3641";
  const amber = dark ? "#ffcb78" : "#925a00";
  const timeline = useTimeline(
    resolutionTrailTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: ResolutionTrailId) =>
    timeline.get(id).progress(scene.frame);
  const inspect = motionEase(progress("inspect"));
  const patch = motionEase(progress("patch"));
  const verify = progress("verify");
  const reveal = motionEase(verify * 2.7);
  const resolved = motionEase(progress("resolve"));
  const count = Math.max(1, Math.min(24, Math.round(tests)));
  const completed = count * motionClamp((verify - 0.17) / 0.83);
  const passed = Math.floor(completed);
  const segments = compare(before, after);
  const fontSize = Math.max(
    15,
    Math.min(30, 1040 / Math.max(before.length, after.length)),
  );
  const id = useId();
  const shop =
    issue.includes("$50") &&
    before.includes("shipsFree") &&
    after.includes("shipsFree");
  const tone = `color-mix(in srgb,${accent} ${resolved * 100}%,${red})`;
  const wash = (color: string, n: number) =>
    `color-mix(in srgb,${color} ${n}%,transparent)`;
  const trace = motionEase(progress("inspect") * 1.1);
  const demo = motionEase((verify - 0.53) * 2.2);
  const status =
    resolved > 0.5 ? "Resolved" : inspect > 0.5 ? "Investigating" : "Open";
  const flag = status === "Resolved" ? accent : status === "Open" ? red : amber;
  const focus = inspect * (1 - reveal);
  const move = motionEase(scene.frame / 120);
  const chill = dark ? "#11141c" : "#f5f8ff";
  const depth = dark ? "#000b" : "#29417738";
  const graph =
    "M0 39H42L48 33 54 41 60 8 67 57 74 28 82 39H142L153 31 159 43 166 4 174 58 180 24 190 39H218L225 30 233 46 239 12 247 58 254 26 264 39H322L334 36 340 41 347 30 355 43 364 39H412L419 35 426 42 432 29 439 43 445 39H514L527 33 535 43 543 36 551 39H610L620 34 629 44 635 31 642 39H744";
  const shape = "M810 360 H846 Q866 360 866 380 V410 Q866 430 886 430 H963";
  const open = motionEase(progress("inspect") * 1.25);
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={1460}
      designHeight={822}
    >
      <div style={{ width: 648, height: 348, position: "relative" }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1296,
            height: 696,
            transformOrigin: "top left",
            transform: `scale(${inline ? 0.5 : 1}) translate(${inline ? 0 : -324}px,${inline ? 0 : -174}px)`,
          }}
        >
          {!inline && !props.background && (
            <svg
              aria-hidden="true"
              viewBox="0 0 1800 1000"
              width="1800"
              height="1000"
              style={{ position: "absolute", left: -252, top: -152 }}
            >
              <defs>
                <linearGradient id={`${id}wire`}>
                  <stop stopColor={tone} stopOpacity="0" />
                  <stop offset=".24" stopColor={tone} />
                  <stop offset=".68" stopColor={tone} />
                  <stop offset="1" stopColor={tone} stopOpacity=".1" />
                </linearGradient>
              </defs>
              {Array.from({ length: 14 }, (_, i) => (
                <g
                  key={i}
                  transform={`translate(0 ${i * 13})`}
                  stroke={`url(#${id}wire)`}
                  opacity={dark ? 0.19 : 0.14}
                  fill="none"
                  strokeWidth="1.5"
                >
                  <path
                    d={`M-20 177H${145 - i * 5}l210 210H1080l260 -260h${190 + i * 5}l117 117h180M-20 553H${145 - i * 5}l162 162H1220l180 -180h${100 + i * 5}l148 148h180`}
                  />
                </g>
              ))}
            </svg>
          )}
          <div
            style={{
              position: "absolute",
              inset: 0,
              transform: `perspective(2600px) translateX(${focus * 24}px) scale(${0.976 + move * 0.024 + focus * 0.035}) rotateY(${-4 + move * 4}deg)`,
            }}
          >
            <svg
              aria-hidden="true"
              width="1296"
              height="696"
              style={{ position: "absolute", inset: 0 }}
            >
              <path d={shape} stroke={edge} strokeWidth="10" fill="none" />
              <path
                d={shape}
                stroke={tone}
                strokeWidth="2.5"
                strokeDasharray="5 6"
                fill="none"
              />
              <path
                d={shape}
                stroke={trace === 1 ? accent : red}
                pathLength="1"
                strokeDasharray=".17 1"
                strokeDashoffset={trace < 1 ? trace - 1 : 1.17 - verify * 1.4}
                strokeLinecap="round"
                strokeWidth="6"
                fill="none"
              />
            </svg>
            <div
              style={{
                ...scene.panel,
                position: "absolute",
                left: 6,
                top: 42,
                width: 810,
                height: 610,
                borderRadius: 34,
                padding: "0 32px",
                background: dark
                  ? "linear-gradient(120deg,#292e3a 0%,#1c202b 33%,#131720)"
                  : "linear-gradient(130deg,#ffffff,#f0f4fc)",
                boxShadow: `0 42px 64px -21px ${depth},0 9px 14px -8px ${depth},inset 0 2px 1px #ffffff25,0 0 0 6px ${dark ? "#ffffff06" : "#fff7"}`,
              }}
            >
              <div style={{ ...row, height: 91, gap: 16 }}>
                <div
                  style={{
                    ...row,
                    justifyContent: "center",
                    width: 46,
                    height: 46,
                    color: tone,
                    background: wash(tone, 13),
                    boxShadow: `inset 0 0 0 1px ${wash(tone, 25)}`,
                    borderRadius: 14,
                  }}
                >
                  <Icon name="pulse" size={30} />
                </div>
                <span
                  style={{
                    ...motionClip,
                    ...mono,
                    color: muted,
                    flex: 1,
                    fontSize: 23,
                  }}
                >
                  {ticket}
                </span>
                <div
                  style={{
                    ...row,
                    padding: "9px 18px",
                    borderRadius: 30,
                    color: flag,
                    background: wash(flag, 10),
                    boxShadow: `inset 0 0 0 1px ${wash(flag, 26)}`,
                    fontSize: 24,
                    fontWeight: 600,
                    transform: `scale(${1 + 0.075 * Math.sin(Math.PI * resolved)})`,
                  }}
                >
                  <Icon
                    name={
                      status === "Resolved"
                        ? "check"
                        : status === "Open"
                          ? "alert"
                          : "inspect"
                    }
                    size={25}
                  />
                  {status}
                </div>
              </div>
              <div
                style={{
                  ...motionClip,
                  fontWeight: 600,
                  fontSize: Math.max(31, Math.min(48, 1420 / issue.length)),
                  height: 62,
                  lineHeight: "60px",
                  letterSpacing: "-.045em",
                }}
              >
                {issue}
              </div>
              <div style={{ position: "relative", height: 92, marginTop: 8 }}>
                <svg
                  aria-hidden="true"
                  width="744"
                  height="86"
                  viewBox="0 0 744 86"
                >
                  <defs>
                    <linearGradient id={`${id}trace`}>
                      <stop stopColor={red} />
                      <stop offset={0.38 + verify * 0.04} stopColor={red} />
                      <stop
                        offset={0.47 + verify * 0.04}
                        stopColor={verify > 0 ? accent : muted}
                      />
                      <stop
                        offset="1"
                        stopColor={verify > 0 ? accent : muted}
                      />
                    </linearGradient>
                  </defs>
                  {Array.from({ length: 61 }, (_, i) => (
                    <path
                      key={i}
                      d={`M${i * 12.3} 68v${i % 5 ? 4 : 9}`}
                      stroke={muted}
                      opacity=".45"
                    />
                  ))}
                  <path
                    d={graph}
                    stroke={`url(#${id}trace)`}
                    strokeWidth="11"
                    opacity=".11"
                    fill="none"
                  />
                  <path
                    d={graph}
                    stroke={`url(#${id}trace)`}
                    strokeWidth="3"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <g
                    transform={`translate(${166 + trace * 73 + verify * 480} 39)`}
                  >
                    <path
                      d="M0 -37V32"
                      stroke={tone}
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                    <circle
                      r={14 + 7 * Math.sin(Math.PI * trace)}
                      fill={tone}
                      opacity=".19"
                    />
                    <circle r="7" stroke={chill} strokeWidth="3" fill={tone} />
                  </g>
                </svg>
              </div>
              <div
                style={{
                  height: 184,
                  borderRadius: 20,
                  background: chill,
                  border: `1px solid ${edge}`,
                  overflow: "hidden",
                  position: "relative",
                  boxShadow: `inset 0 3px 16px ${dark ? "#0004" : "#3331"},0 1px #ffffff16`,
                }}
              >
                <div
                  style={{
                    ...row,
                    height: 56,
                    padding: "0 22px",
                    gap: 14,
                    color: muted,
                  }}
                >
                  <Icon name="code" size={25} />
                  <span
                    style={{ ...mono, ...motionClip, fontSize: 22, flex: 1 }}
                  >
                    {file}
                  </span>
                  <span
                    style={{
                      ...mono,
                      fontSize: 21,
                      color: accent,
                      opacity: patch,
                    }}
                  >
                    +1
                  </span>
                  <span
                    style={{
                      ...mono,
                      fontSize: 21,
                      color: red,
                      opacity: patch,
                    }}
                  >
                    −1
                  </span>
                </div>
                {segments.map(([left, change, right], i) => {
                  const color = i ? accent : red;
                  return (
                    <div
                      key={i}
                      style={{
                        ...row,
                        ...mono,
                        height: 64,
                        position: "relative",
                        padding: "0 19px",
                        gap: 18,
                        fontSize,
                        opacity: i ? patch : 1,
                        transform: `translateY(${i ? (1 - patch) * 14 : 0}px)`,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: `linear-gradient(90deg,${wash(color, 19)},${wash(color, 6)})`,
                          borderLeft: `4px solid ${color}`,
                          transformOrigin: "left",
                          transform: `scaleX(${i ? patch : 0.15 + 0.85 * open})`,
                        }}
                      />
                      <span
                        style={{
                          fontSize: 21,
                          width: 48,
                          textAlign: "right",
                          flexShrink: 0,
                          color: muted,
                        }}
                      >
                        {Math.max(1, Math.min(9999, Math.round(line)))}
                      </span>
                      <span style={{ color, fontWeight: 700 }}>
                        {i ? "+" : "−"}
                      </span>
                      <span
                        style={{
                          ...motionClip,
                          whiteSpace: "pre",
                          height: 50,
                          lineHeight: "50px",
                          position: "relative",
                          color,
                        }}
                      >
                        {left}
                        {change && (
                          <span
                            style={{
                              background: wash(color, 18 + patch * 11),
                              borderRadius: 7,
                              padding: "4px 1px",
                              fontWeight: 700,
                              boxShadow: `0 0 0 1px ${wash(color, 30)}`,
                            }}
                          >
                            {change}
                          </span>
                        )}
                        {right}
                      </span>
                    </div>
                  );
                })}
                <div
                  style={{
                    position: "absolute",
                    top: 120,
                    left: 0,
                    right: 0,
                    height: 64,
                    ...row,
                    gap: 14,
                    padding: "0 24px",
                    fontSize: 22,
                    color: muted,
                    opacity: 1 - patch,
                    transform: `translateY(${-15 * patch}px)`,
                  }}
                >
                  <Icon name="branch" size={21} />
                  {inspect > 0.53 ? "Condition located" : "Trace to source"}
                  <div
                    style={{
                      height: 4,
                      flex: 1,
                      marginLeft: 14,
                      background: edge,
                      borderRadius: 8,
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${inspect * 100}%`,
                        background: amber,
                        borderRadius: 8,
                      }}
                    />
                  </div>
                </div>
              </div>
              <div
                style={{
                  ...row,
                  marginTop: 31,
                  fontSize: 28,
                  gap: 13,
                  fontWeight: 600,
                }}
              >
                <div
                  style={{ ...row, color: passed === count ? accent : muted }}
                >
                  <Icon name={passed === count ? "check" : "test"} size={28} />
                </div>
                <span style={{ ...motionClip, flex: 1 }}>{suite}</span>
                <span
                  style={{
                    color: passed === count ? accent : muted,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {verify === 0 ? "Queued" : `${passed}/${count} passed`}
                </span>
              </div>
              <div style={{ ...row, gap: 7, marginTop: 20 }}>
                {Array.from({ length: count }, (_, index) => (
                  <div
                    key={index}
                    style={{
                      background: edge,
                      flex: 1,
                      height: 23,
                      borderRadius: 5,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        background: `linear-gradient(${accent},${wash(accent, 67)})`,
                        boxShadow: "inset 0 1px 0 #ffffff66",
                        transformOrigin: "left",
                        transform: `scaleX(${motionEase(completed - index)})`,
                      }}
                    />
                  </div>
                ))}
              </div>
              <div
                style={{
                  position: "absolute",
                  right: -9,
                  top: 309,
                  width: 12,
                  height: 12,
                  background: tone,
                  borderRadius: 12,
                  border: `3px solid ${chill}`,
                  boxShadow: `0 0 0 6px ${wash(tone, 12)}`,
                }}
              />
            </div>
            <div
              style={{
                position: "absolute",
                left: 927,
                top: 66,
                width: 355,
                height: 563,
                boxSizing: "border-box",
                padding: "24px 24px 0",
                borderRadius: 30,
                background: dark
                  ? "linear-gradient(155deg,#303641,#1d222d 64%)"
                  : "linear-gradient(145deg,#fff,#f8faff)",
                boxShadow: `0 38px 70px -24px ${depth},inset 0 1px 1px #ffffff40,0 0 0 1px ${edge}`,
                transform: `perspective(1500px) rotateY(${-10 + demo * 9}deg) rotateZ(${2.5 - 2 * demo}deg) translateY(${focus * 7 - 12 * Math.sin(Math.PI * resolved)}px)`,
                fontSize: 23,
                fontWeight: 550,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <div
                style={{
                  ...row,
                  marginBottom: 20,
                  fontSize: 26,
                  fontWeight: 600,
                }}
              >
                <Icon name={shop ? "bag" : "branch"} size={27} />
                {shop ? "Checkout" : "Test run"}
                <div
                  style={{
                    marginLeft: "auto",
                    width: 11,
                    height: 11,
                    borderRadius: 9,
                    background: tone,
                    boxShadow: `0 0 0 6px ${wash(tone, 14)}`,
                  }}
                />
              </div>
              <div
                style={{
                  height: 225,
                  borderRadius: 18,
                  overflow: "hidden",
                  position: "relative",
                  background: shop
                    ? "linear-gradient(128deg,#e1e6ed,#8994a6)"
                    : chill,
                }}
              >
                {shop ? (
                  <Headset progress={move} />
                ) : (
                  <svg width="307" height="225" aria-hidden="true">
                    <circle
                      cx="153"
                      cy="112"
                      r="79"
                      fill="none"
                      stroke={edge}
                      strokeWidth="14"
                    />
                    <circle
                      cx="153"
                      cy="112"
                      r="79"
                      fill="none"
                      stroke={accent}
                      strokeWidth="14"
                      pathLength="1"
                      strokeDasharray="1"
                      strokeDashoffset={1 - verify}
                      transform="rotate(-90 153 112)"
                    />
                    <text
                      x="153"
                      y="126"
                      fill={scene.color}
                      textAnchor="middle"
                      fontSize="39"
                    >
                      {passed}/{count}
                    </text>
                  </svg>
                )}
              </div>
              <div style={{ ...row, marginTop: 24 }}>
                <span style={{ ...motionClip, flex: 1 }}>
                  {shop ? "Studio headphones" : suite}
                </span>
                {shop ? "$50.00" : count}
              </div>
              <div
                style={{
                  ...row,
                  margin: "15px -10px 19px",
                  height: 48,
                  borderRadius: 11,
                  padding: "0 10px",
                  background: wash(demo > 0.5 ? accent : red, 11),
                  color: demo > 0.5 ? accent : red,
                }}
              >
                <span style={{ flex: 1 }}>{shop ? "Shipping" : "Passed"}</span>
                {shop && demo > 0.5 && (
                  <>
                    <span
                      style={{
                        color: muted,
                        fontSize: 19,
                        textDecoration: "line-through",
                      }}
                    >
                      $5.00
                    </span>
                    <Icon name="check" size={20} />
                  </>
                )}
                {shop ? (demo > 0.5 ? "Free" : "$5.00") : passed}
              </div>
              <div
                style={{
                  ...row,
                  borderTop: `2px dashed ${edge}`,
                  paddingTop: 20,
                  fontSize: 29,
                  fontWeight: 650,
                }}
              >
                <span style={{ flex: 1 }}>{shop ? "Total" : "Result"}</span>
                {shop
                  ? demo > 0.5
                    ? "$50.00"
                    : "$55.00"
                  : resolved > 0.5
                    ? "Passed"
                    : verify
                      ? "Running"
                      : "Waiting"}
              </div>
              <svg
                aria-hidden="true"
                width="307"
                height="35"
                style={{ marginTop: 20, opacity: 0.43 }}
              >
                {Array.from({ length: 65 }, (_, i) => (
                  <rect
                    key={i}
                    x={i * 4.74}
                    width={((i * 13) % 3) + 1}
                    height={i % 9 ? 28 : 34}
                    fill={scene.color}
                  />
                ))}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
function Headset({ progress }: { progress: number }) {
  const key = useId();
  const fill = (id: string) => `url(#${key + id})`;
  return (
    <svg aria-hidden="true" width="307" height="225" viewBox="0 0 307 225">
      <defs>
        <linearGradient id={`${key}body`} x2="1" y2=".6">
          <stop stopColor="#757e8b" />
          <stop offset=".16" stopColor="#f4f8fc" />
          <stop offset=".31" stopColor="#c0c6d0" />
          <stop offset=".6" stopColor="#646d78" />
          <stop offset=".8" stopColor="#e0e5ec" />
          <stop offset="1" stopColor="#7d8794" />
        </linearGradient>
        <linearGradient id={`${key}pad`} x2="0.28" y2="1">
          <stop stopColor="#707986" />
          <stop offset=".32" stopColor="#363d48" />
          <stop offset=".68" stopColor="#20242c" />
          <stop offset="1" stopColor="#080b11" />
        </linearGradient>
        <linearGradient id={`${key}ear`} x2=".8" y2=".6">
          <stop stopColor="white" />
          <stop offset=".62" stopColor="#cfd5df" />
          <stop offset="1" stopColor="#878f9b" />
        </linearGradient>
        <radialGradient id={`${key}shadow`}>
          <stop stopColor="#11141f" stopOpacity=".63" />
          <stop offset="1" stopColor="#11141f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="153" cy="205" rx="117" ry="15" fill={fill("shadow")} />
      <g
        transform={`translate(152 119) rotate(${-16 + progress * 13}) scale(.94) translate(-152 -118)`}
      >
        <path
          d="M66 146C19 -15 278 -27 236 141"
          fill="none"
          stroke="#181d25"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <path
          d="M64 146C16 -20 276 -32 235 135"
          fill="none"
          stroke={fill("body")}
          strokeWidth="17"
          strokeLinecap="round"
        />
        <path
          d="M62 105C51 -1 232 -31 240 102"
          fill="none"
          stroke="#fff"
          opacity=".8"
          strokeWidth="2"
        />
        <path
          d="M79 65C105 11 197 8 222 62"
          fill="none"
          stroke={fill("pad")}
          strokeWidth="15"
          strokeLinecap="round"
        />
        {[false, true].map((right) => (
          <g
            key={String(right)}
            transform={
              right
                ? "translate(216 151) rotate(23)"
                : "translate(88 151) rotate(-17) scale(-1 1)"
            }
          >
            <rect
              x="-45"
              y="-52"
              width="60"
              height="104"
              rx="30"
              fill={fill("pad")}
              stroke="#131923"
            />
            <ellipse
              cx="-21"
              cy="1"
              rx="26"
              ry="49"
              fill={fill("pad")}
              stroke="#747c87"
              strokeWidth=".7"
            />
            {!right && (
              <ellipse cx="-29" cy="0" rx="13" ry="29" fill="#12151d" />
            )}
            <rect
              x="-6"
              y="-55"
              width="55"
              height="107"
              rx="27"
              fill={fill("body")}
              stroke="#535d69"
              strokeWidth="1.5"
            />
            <ellipse
              cx="30"
              cy="-2"
              rx="24"
              ry="49"
              fill={fill("ear")}
              stroke="#ffffff99"
            />
            <ellipse
              cx="32"
              cy="-2"
              rx="18"
              ry="41"
              fill="none"
              stroke="#6b728158"
            />
            <path
              d="M9 -65V-9q0 12 10 12"
              fill="none"
              stroke="#545e6d"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M10 -65V-9q0 12 10 12"
              fill="none"
              stroke={fill("body")}
              strokeWidth="8"
              strokeLinecap="round"
            />
            <circle cx="20" cy="3" r="6" fill={fill("ear")} stroke="#7b8490" />
            <path
              d="M20 42h7"
              stroke="#232427"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
        ))}
      </g>
    </svg>
  );
}
