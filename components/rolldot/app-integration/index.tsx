"use client";
import { type ReactNode, useId } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type AppIntegrationId, appIntegrationTimeline } from "./timeline";

export interface AppIntegrationProps extends ProductMotionProps {
  /** Name under the left app tile. */
  source?: string;
  /** Name under the right app tile. */
  target?: string;
  /** Shown only in the final green label, in front of the result text. */
  project?: string;
  /** Label of the button before the apps connect. */
  action?: string;
  /** Label while data moves. A rising percent number is added after it. */
  pending?: string;
  /** Words after the project name in the final green label. */
  result?: string;
  /** Your own icon in place of the drawing in the left tile, in a 128 x 128 pixel area. */
  sourceIcon?: ReactNode;
  /** Your own icon in place of the drawing in the right tile, in a 128 x 128 pixel area. */
  targetIcon?: ReactNode;
  /** Color of the right tile and of its side of the cable. */
  secondary?: string;
  /** Shows the mouse pointer that clicks to connect the apps. */
  showPointer?: boolean;
  /** Draws only the 1000 x 520 pixel panel, without the full-frame background. */
  inline?: boolean;
  /** Moves, trims or stretches single parts: "enter", "connect", "transfer", "confirm", "hold". */
  timing?: Timing<AppIntegrationId>;
}

const centered = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
function IntegrationTile({
  destination,
  tone,
  arrival,
  spin,
  pulse,
  children,
}: {
  destination: boolean;
  tone: string;
  arrival: number;
  spin: number;
  pulse: number;
  children?: ReactNode;
}) {
  const sign = destination ? 1 : -1;
  return (
    <div
      style={{
        ...centered,
        position: "absolute",
        left: 410 + sign * 276,
        top: 98,
        width: 180,
        height: 180,
        borderRadius: 47,
        background: `linear-gradient(148deg,#ffffff8a,transparent 42%,#210c5559),${tone}`,
        boxShadow: `inset 0 2px 3px #ffffffaa,inset 0 -3px 4px #210e4740,0 5px 0 ${tone},0 8px 0 #09082457,0 23px 34px -7px #08071866,0 0 ${32 + pulse * 55}px -18px ${tone}`,
        transform: `perspective(680px) translateX(${sign * (1 - arrival) * 42}px) rotateY(${sign * (1 - arrival) * 38}deg) rotateZ(${sign * (1 - arrival) * 8}deg) scale(${0.83 + 0.17 * arrival + pulse * 0.047})`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 6,
          borderRadius: 42,
          border: "1px solid #ffffff50",
          background:
            "linear-gradient(157deg,#ffffff29,transparent 44%,#08031812)",
        }}
      />
      <div
        style={{
          ...centered,
          position: "relative",
          width: 128,
          height: 128,
          filter: "drop-shadow(0 6px 6px #10072b33)",
        }}
      >
        {children ?? (
          <svg
            viewBox="0 0 128 128"
            width="128"
            height="128"
            aria-hidden="true"
          >
            {destination ? (
              <g transform="rotate(-32 64 64)">
                {[0, 1, 2].map((n) => (
                  <g
                    key={n}
                    transform={`translate(${(n - 1) * 12 + Math.sin(spin * Math.PI) * 9 * (1 - n)} ${n * 30})`}
                  >
                    <rect
                      x="25"
                      y="26"
                      width="78"
                      height="22"
                      rx="11"
                      fill="#701e0029"
                    />
                    <rect
                      x="25"
                      y="22"
                      width="78"
                      height="22"
                      rx="11"
                      fill="white"
                      opacity={0.62 + 0.19 * n}
                    />
                  </g>
                ))}
              </g>
            ) : (
              <g transform={`rotate(${spin * 85} 64 64)`}>
                <path
                  d="M108.82 53.65A46 46 0 1 1 74.35 19.18"
                  stroke="white"
                  strokeWidth={11}
                  strokeLinecap="round"
                  opacity={0.9}
                  fill="none"
                />
                <circle cx={96.53} cy={31.47} r={11} fill="white" />
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}

export function AppIntegration(props: AppIntegrationProps) {
  const {
    source = "Orbit",
    target = "Fennock",
    project = "Launch kit",
    action = "Connect apps",
    pending = "Syncing",
    result = "synced",
    secondary = "#ff692c",
    showPointer = true,
  } = props;
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? "#9170ff",
  });
  const { dark, frame, accent, edge, color } = scene;
  const tl = useTimeline(
    appIntegrationTimeline,
    props,
    scene.length,
    props.timing,
  );
  const enter = tl.get("enter").progress(frame);
  const connect = tl.get("connect").progress(frame);
  const transfer = tl.get("transfer").progress(frame);
  const confirm = tl.get("confirm").progress(frame);
  const hold = tl.get("hold").progress(frame);
  const approach = motionEase(enter),
    join = motionEase(connect),
    done = motionEase(confirm),
    open = motionEase(enter * 1.6);
  const cable = useId().replace(/:/g, "");
  const good = dark ? "#72efbc" : "#06744d";
  const status = motionEase(connect * 2.2) + done;
  const radius = motionSpring(confirm);
  const beam = Math.sin(transfer * Math.PI);
  const track = dark ? "#161620" : "#f5f6fb";
  return (
    <ProductStage
      scene={scene}
      inline={props.inline}
      zoom={1 + 0.045 * join + 0.033 * beam - 0.045 * done}
    >
      <div
        style={{
          ...scene.panel,
          width: 1000,
          height: 520,
          position: "relative",
          borderRadius: 44,
          overflow: "hidden",
          background: dark
            ? "linear-gradient(155deg,#252533,#0d0e17 70%)"
            : "linear-gradient(140deg,#fff,#f8f8ff)",
          transform: `translateY(${(1 - open) * 19}px) scale(${0.96 + open * 0.04})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(circle at 22% 30%,${accent},transparent 41%),radial-gradient(circle at 78% 30%,${secondary},transparent 41%)`,
            opacity: (dark ? 0.24 : 0.14) + beam * 0.07,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: 0.16,
            backgroundImage: `radial-gradient(${color} 1px, transparent 1.4px)`,
            backgroundSize: "21px 21px",
            maskImage: "linear-gradient(black,transparent 81%)",
          }}
        />
        <svg
          width={1000}
          height={390}
          viewBox="0 0 1000 390"
          style={{ position: "absolute", left: 0, top: 0 }}
          aria-hidden="true"
        >
          <defs>
            {/* The horizontal cable has zero bounding-box height. */}
            <linearGradient
              id={cable}
              gradientUnits="userSpaceOnUse"
              x1={302}
              y1={188}
              x2={698}
              y2={188}
            >
              <stop stopColor={accent} />
              <stop offset="0.5" stopColor={dark ? "#fbe0ff" : "#c071e2"} />
              <stop offset="1" stopColor={secondary} />
            </linearGradient>
          </defs>
          <path
            d="M302 188 H698"
            stroke={color}
            opacity={0.24 * (1 - join)}
            strokeWidth={6}
            strokeDasharray="1 17"
            strokeLinecap="round"
          />
          {[-1, 1, 0].map((lane, i) => {
            const h = lane * (84 * join + beam * 37 - 70 * done);
            const curve = `M302 188 C400 188 409 ${188 + h} 500 ${188 + h} S600 188 698 188`;
            const pulse = motionClamp(transfer * 1.52 - 0.23 * i);
            const path = {
              d: curve,
              fill: "none",
              pathLength: 1,
              strokeLinecap: "round" as const,
            };
            return (
              <g key={lane} opacity={lane ? 0.69 - 0.55 * done : 1}>
                <path
                  {...path}
                  stroke={`url(#${cable})`}
                  strokeWidth={lane ? 7 : 13}
                  opacity={0.19 * join}
                  strokeDasharray="1"
                  strokeDashoffset={1 - join}
                />
                <path
                  {...path}
                  stroke={`url(#${cable})`}
                  strokeWidth={lane ? 2.5 : 5}
                  strokeDasharray="1"
                  strokeDashoffset={1 - join}
                  opacity={join}
                />
                {[24, 11, 5].map((w) => (
                  <path
                    key={w}
                    {...path}
                    stroke={w === 5 ? "white" : `url(#${cable})`}
                    opacity={
                      Math.min(1, pulse * 10, (1 - pulse) * 10) *
                      (w === 24 ? 0.27 : 1)
                    }
                    strokeWidth={w}
                    strokeDasharray="0.055 1.1"
                    strokeDashoffset={-pulse * 0.945}
                  />
                ))}
              </g>
            );
          })}
        </svg>
        {[source, target].map((label, i) => (
          <div key={i}>
            <IntegrationTile
              destination={i === 1}
              tone={i ? secondary : accent}
              arrival={motionSpring((enter - i * 0.09) * 1.61)}
              spin={join + transfer + 0.05 * hold}
              pulse={
                i
                  ? Math.sin(Math.PI * motionClamp((transfer - 0.6) * 2.5))
                  : Math.sin(Math.PI * connect)
              }
            >
              {i ? props.targetIcon : props.sourceIcon}
            </IntegrationTile>
            <div
              style={{
                ...motionClip,
                position: "absolute",
                top: 310,
                left: 67 + i * 552,
                width: 314,
                textAlign: "center",
                fontSize: Math.min(
                  38,
                  Math.max(23, 510 / Math.max(1, label.length)),
                ),
                fontWeight: 650,
                letterSpacing: "-.045em",
              }}
            >
              {label}
            </div>
          </div>
        ))}
        <div
          style={{
            ...centered,
            position: "absolute",
            left: 461,
            top: 149,
            width: 78,
            height: 78,
            borderRadius: 50,
            background: track,
            border: `1px solid ${edge}`,
            boxShadow: "0 6px 18px #13143933",
            transform: `scale(${1 - join + radius})`,
          }}
        >
          <svg
            viewBox="0 0 50 50"
            width={48}
            height={48}
            fill="none"
            stroke={done ? good : color}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={4.5}
            aria-hidden="true"
          >
            <path
              d={confirm > 0 ? "M10 26 21 36 41 14" : "M11 25H39 M25 11V39"}
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={confirm > 0 ? 1 - motionEase(confirm * 1.5) : 0}
            />
          </svg>
        </div>
        <div
          style={{
            position: "absolute",
            top: 399,
            left: 250,
            width: 500,
            height: 78,
            ...centered,
          }}
        >
          {[
            action,
            `${pending} ${Math.floor(transfer * 100)}%`,
            `${project} ${result}`,
          ].map((label, i) => (
            <div
              key={i}
              style={{
                ...centered,
                position: "absolute",
                padding: "0 42px",
                height: 76,
                maxWidth: 486,
                minWidth: 285,
                borderRadius: 26,
                fontSize: 30,
                fontWeight: 620,
                letterSpacing: "-.04em",
                color:
                  i === 2
                    ? good
                    : i === 0
                      ? dark
                        ? "#171722"
                        : "white"
                      : color,
                background:
                  i === 0
                    ? color
                    : i === 1
                      ? track
                      : dark
                        ? "#12342f"
                        : "#dcf8ef",
                boxShadow: i === 0 ? "0 8px 22px #08081826" : "none",
                opacity: motionEase(1 - Math.abs(i - status) * 2),
                transform: `translateY(${(i - status) * 35}px) scale(${1 - 0.05 * Math.sin(Math.PI * motionClamp(connect * 3))})`,
              }}
            >
              <span style={motionClip}>{label}</span>
            </div>
          ))}
        </div>
        {showPointer && (
          <ProductPointer
            x={823 - 249 * approach + 112 * join}
            y={
              522 -
              75 * approach -
              103 * Math.sin(approach * Math.PI) +
              75 * join
            }
            age={frame - tl.get("connect").start}
            accent={accent}
            opacity={open * (1 - motionEase(connect * 1.6))}
          />
        )}
      </div>
    </ProductStage>
  );
}
