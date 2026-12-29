"use client";
import { useId } from "react";
import { AbsoluteFill } from "remotion";
import {
  backdrop,
  type CommerceProps,
  CommerceStage,
  center,
  ease,
  fit,
  ink,
  Reveal,
  range,
  row,
  smooth,
  useCommerceFrame,
} from "@/lib/rolldot/commerce-scene";
import { useSceneConfig } from "@/lib/rolldot/frame-rate";
import { type ShipmentTrackingId, shipmentTrackingTimeline } from "./timeline";
export interface ShipmentTrackingProps
  extends CommerceProps<ShipmentTrackingId> {
  /** Order number in the top left, after the word Order. */
  orderId?: string;
  /** Name at the start of the route on the map. The route itself does not change. */
  origin?: string;
  /** Name at the end of the route on the map. The route itself does not change. */
  destination?: string;
  /** Large headline while the package is on the way. */
  status?: string;
  /** Headline that replaces the status when the package arrives. */
  arrivalStatus?: string;
  /** Time on the bottom right card, for the estimated and then the actual arrival. */
  eta?: string;
}
function sceneProps(props: ShipmentTrackingProps) {
  const {
    orderId = "#1048",
    origin = "Studio",
    destination = "Brooklyn",
    status = "In transit",
    arrivalStatus = "Delivered",
    eta = "14:30",
    accent = "#304fff",
    fontFamily = "Instrument Sans",
    ...rest
  } = props;
  return {
    ...rest,
    orderId,
    origin,
    destination,
    status,
    arrivalStatus,
    eta,
    accent,
    fontFamily,
  };
}
type Shop = ReturnType<typeof sceneProps>;
export function ShipmentTracking(props: ShipmentTrackingProps) {
  const p = sceneProps(props);
  const { f, offset } = useCommerceFrame(props, shipmentTrackingTimeline);
  return (
    <CommerceStage fontFamily={p.fontFamily} scale={props.scale}>
      {<Tracking p={p} f={f} offset={offset} />}
    </CommerceStage>
  );
}
// Draw and sample one polyline so the package always follows the ink.
const route = [
  [381, 772],
  [558, 772],
  [558, 613],
  [813, 613],
  [911, 515],
  [1240, 515],
  [1240, 324],
  [1504, 324],
];
const distance = route.map(([x, y], i) =>
  i ? Math.hypot(x - route[i - 1][0], y - route[i - 1][1]) : 0,
);
function position(t: number) {
  let left = distance.reduce((a, b) => a + b) * t;
  for (let i = 1; i < distance.length; i++) {
    if (left <= distance[i]) {
      const q = left / distance[i];
      return route[i].map(
        (x, j) => route[i - 1][j] + (x - route[i - 1][j]) * q,
      );
    }
    left -= distance[i];
  }
  return route[route.length - 1];
}
function StreetMap({ p, t }: { p: Shop; t: number }) {
  const uid = useId();
  const [x, y] = position(t);
  const line = route.map((point) => point.join(",")).join(" ");
  // A tall or square frame shows more of the city above and below.
  const { width, height } = useSceneConfig();
  const reach = Math.max(1, (height / width) * (16 / 9));
  const more = 1200 * (reach - 1);
  return (
    <AbsoluteFill>
      <svg
        width={1920}
        height={1080}
        viewBox="0 0 1920 1080"
        overflow="visible"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={uid}
            width="247"
            height="154"
            patternUnits="userSpaceOnUse"
          >
            {range(4).map((i) => (
              <g
                key={i}
                transform={`translate(${(i % 2) * 124} ${Math.floor(i / 2) * 77})`}
              >
                <rect
                  x="7"
                  y="7"
                  width="110"
                  height="63"
                  rx="8"
                  fill={p.background ? "#ffffff0d" : "#22293a"}
                />
                <path
                  d="M22 56V23H99"
                  stroke="#283043"
                  fill="none"
                  strokeWidth="13"
                />
              </g>
            ))}
          </pattern>
        </defs>
        <rect
          x="-1600"
          y={600 - 1800 * reach}
          width="5400"
          height={3600 * reach}
          fill={p.background ?? "#131925"}
        />
        <rect
          x="-1600"
          y={600 - 1800 * reach}
          width="5400"
          height={3600 * reach}
          fill={`url(#${uid})`}
        />
        <path
          d="M-400 164 C320 -125 830 718 1150 304 S1600 -150 2700 204"
          fill="none"
          stroke="#0a1120"
          strokeWidth="117"
        />
        {[
          "M-1000 928H800L1486 242H2500",
          "M-60 152H754L1530 928H2700",
          `M79 ${-600 - more}V${1750 + more}M1701 ${-620 - more}V${1900 + more}`,
          "M-400 485H2200",
          `M-300 275H2200M993 ${-500 - more}V${1600 + more}`,
        ].map((d) => (
          <g key={d}>
            <path d={d} stroke="#161c27" strokeWidth="31" fill="none" />
            <path d={d} stroke="#343d50" strokeWidth="13" fill="none" />
          </g>
        ))}
        <polyline
          points={line}
          fill="none"
          stroke="#748296"
          strokeDasharray="4 28"
          strokeLinecap="round"
          strokeWidth="10"
        />
        {[39, 17, 5].map((width, i) => (
          <polyline
            key={width}
            points={line}
            fill="none"
            stroke={i === 2 ? "white" : p.accent}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeWidth={width}
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset={1 - t}
            opacity={i === 0 ? 0.35 : 1}
          />
        ))}
        {[route[0], route[7]].map(([a, b]) => (
          <g key={a}>
            <circle cx={a} cy={b} r="35" fill={p.accent} opacity=".41" />
            <circle
              cx={a}
              cy={b}
              r="17"
              stroke="white"
              fill={p.accent}
              strokeWidth="7"
            />
          </g>
        ))}
      </svg>
      {[
        [381, 772, p.origin],
        [1504, 324, p.destination],
      ].map(([a, b, label]) => (
        <div
          key={a}
          style={{
            position: "absolute",
            left: a,
            top: Number(b) - 106,
            fontSize: fit(String(label), 34, 424),
            letterSpacing: "-.04em",
            fontWeight: 540,
            color: "white",
            transform: "translateX(-50%)",
            background: ink,
            padding: "12px 23px",
            borderRadius: 20,
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: x - 52,
          top: y - 52,
          width: 104,
          height: 104,
          background: p.accent,
          ...center,
          borderRadius: "50%",
          boxShadow: `0 0 0 22px ${p.accent}44,0 0 90px ${p.accent},0 12px 26px #0007`,
          border: "5px solid white",
        }}
      >
        <svg
          width="61"
          height="61"
          viewBox="0 0 64 64"
          strokeWidth={4}
          stroke="white"
          strokeLinejoin="round"
          fill="none"
          aria-hidden="true"
        >
          <path d="M5 18 32 5l27 13v29L32 60 5 47ZM5 18l27 14 27-14M32 32v28M18 11l28 14v12" />
        </svg>
      </div>
    </AbsoluteFill>
  );
}
function ArrivalLabel({
  before,
  after,
  progress,
}: {
  before: string;
  after: string;
  progress: number;
}) {
  return (
    <div
      style={{
        display: "grid",
        overflow: "hidden",
        padding: ".1em",
        margin: "-.1em",
      }}
    >
      {[before, after].map((text, i) => (
        <span
          key={i}
          style={{
            gridArea: "1 / 1",
            whiteSpace: "nowrap",
            transform: `translateY(${(i - progress) * 125}%)`,
            opacity: i ? progress : 1 - progress,
          }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}

function Tracking({ p, f }: { p: Shop; f: number; offset: number }) {
  const t = smooth(f, 10, 99),
    pull = ease(f, -5, 107),
    arrived = smooth(f, 109, 11);
  return (
    <AbsoluteFill style={{ color: "white" }}>
      <div style={{ ...backdrop, background: ink }} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `perspective(3200px) translate(${510 * (1 - pull)}px,${-230 * (1 - pull)}px) rotateX(${31 - 24 * pull}deg) rotateZ(${-22 + 14 * pull}deg) scale(${1.83 - 0.85 * pull})`,
        }}
      >
        <StreetMap p={p} t={t} />
      </div>
      <div
        style={{
          ...backdrop,
          background: "linear-gradient(145deg,#070c18dc,transparent 54%)",
        }}
      />
      <div style={{ position: "absolute", left: 118, top: 100 }}>
        <div
          style={{ fontSize: 35, letterSpacing: "-.04em", color: "#c8ccd5" }}
        >
          Order {p.orderId}
        </div>
        <div
          style={{
            fontSize: Math.min(
              fit(p.status, 99, 765),
              fit(p.arrivalStatus, 99, 765),
            ),
            fontWeight: 550,
            letterSpacing: "-.067em",
            marginTop: 8,
          }}
        >
          {/* The status that leaves must not reach the order number above. */}
          <Reveal f={f} above={0}>
            <ArrivalLabel
              before={p.status}
              after={p.arrivalStatus}
              progress={arrived}
            />
          </Reveal>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          right: 112,
          bottom: 100,
          background: "#111626ed",
          border: "1px solid #ffffff37",
          borderRadius: 32,
          padding: "38px 47px",
          fontSize: 32,
          width: 517,
          boxShadow: "0 16px 70px #0004",
        }}
      >
        <div style={{ ...row }}>
          <ArrivalLabel
            before="Estimated arrival"
            after="Arrived at"
            progress={arrived}
          />
          <span style={{ fontWeight: 600 }}>{p.eta}</span>
        </div>
        <div
          style={{
            height: 11,
            borderRadius: 12,
            marginTop: 26,
            background: "#ffffff24",
          }}
        >
          <div
            style={{
              borderRadius: 12,
              width: `${100 * t}%`,
              height: 11,
              background: p.accent,
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
}
