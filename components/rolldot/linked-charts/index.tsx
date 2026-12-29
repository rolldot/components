"use client";

import { useId } from "react";
import {
  motionClip,
  motionEase,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import {
  type LinkedChartsId,
  leftSamples,
  linkedChartsTimeline,
  rightSamples,
} from "./timeline";

export interface LinkedChartsProps extends ProductMotionProps {
  /** Heading at the top of the dashboard. */
  title?: string;
  /** Month name used in the date labels, for example next to each day number. */
  month?: string;
  /** Name above the left chart. */
  leftLabel?: string;
  /** Name above the right chart. */
  rightLabel?: string;
  /** Daily numbers as a list or comma-separated text, up to 31. Under two, or any non-number, shows sample data. */
  leftValues?: number[] | string;
  /** Like `leftValues`, for the right chart. Both charts are cut to the length of the shorter list. */
  rightValues?: number[] | string;
  /** Color of the right chart. The left chart uses `accent`. */
  secondary?: string;
  /** Day of the month where the two tooltips stop. Rounded and kept within the data. */
  day?: number;
  /** Set to false to stop the camera from pushing in and tilting. */
  camera?: boolean;
  /** Length of the whole animation in frames at 30 fps. All parts stretch to fit it. */
  duration?: number;
  /** Moves, trims or stretches single parts: "draw", "focus", "inspect", "track". */
  timing?: Timing<LinkedChartsId>;
}

function samples(input: number[] | string | undefined, fallback: number[]) {
  const values =
    typeof input === "string"
      ? input.split(",").map((token) => (token.trim() ? Number(token) : NaN))
      : input;
  return values && values.length >= 2 && values.every(Number.isFinite)
    ? values.slice(0, 31)
    : fallback;
}

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const plotWidth = 414;

function Chart({
  scene,
  label,
  values,
  color,
  month,
  draw,
  inspect,
  position,
  pointer,
}: {
  scene: ReturnType<typeof useProductMotion>;
  label: string;
  values: number[];
  color: string;
  month: string;
  draw: number;
  inspect: number;
  position: number;
  pointer: boolean;
}) {
  const gradient = useId();
  const { dark, muted, edge } = scene;
  const last = values.length - 1;
  const latest = values[last];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const x = (i: number) => (plotWidth * i) / last;
  const y = (value: number) =>
    high === low ? 106 : 164 - ((value - low) / (high - low)) * 110;
  // Ease between observed samples without overshooting an extremum.
  const path = values
    .map((value, i) => {
      if (!i) return `M0 ${y(value)}`;
      const mid = x(i - 0.5);
      return `C${mid} ${y(values[i - 1])} ${mid} ${y(value)} ${x(i)} ${y(value)}`;
    })
    .join(" ");
  const delta =
    values[0] === 0 ? null : ((latest - values[0]) / Math.abs(values[0])) * 100;
  const ticks = Math.min(5, values.length);
  const index = Math.round(position);
  const cx = x(index);
  const cy = y(values[index]);
  const value = format.format(latest);
  const tooltip = format.format(values[index]);
  const surface = dark ? "#101421" : "#ffffff";
  const chipWidth = Math.min(210, Math.max(98, tooltip.length * 13 + 34));
  return (
    <div
      style={{
        boxSizing: "border-box",
        position: "relative",
        width: 468,
        padding: 26,
        border: `1px solid ${edge}`,
        borderRadius: 17,
        background: `linear-gradient(155deg,${dark ? "#1f263a" : "#f5f8ff"},${surface} 75%)`,
        boxShadow: dark
          ? "inset 0 1px #ffffff12,0 6px 12px #0001"
          : "inset 0 1px white,0 3px 14px #272c5b0d",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          fontSize: 21,
          fontWeight: 550,
        }}
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {pointer ? (
            <path d="M12 2 22 7 12 12 2 7ZM2 12 12 17 22 12M2 17 12 22 22 17" />
          ) : (
            <>
              <circle cx="9" cy="8" r="4" />
              <path d="M2 20a7 6 0 0 1 14 0M16 4q6 4 0 8M18 15q4 1 4 5" />
            </>
          )}
        </svg>
        <span style={{ ...motionClip, flex: 1 }}>{label}</span>
        <svg width="22" height="8" fill={muted}>
          {[3, 11, 19].map((x) => (
            <circle key={x} cx={x} cy="4" r="1.7" />
          ))}
        </svg>
      </div>
      <div
        style={{ display: "flex", height: 68, gap: 16, alignItems: "center" }}
      >
        <span
          style={{
            ...motionClip,
            fontWeight: 600,
            fontSize: Math.min(54, 400 / value.length),
            letterSpacing: "-.055em",
          }}
        >
          {value}
        </span>
        {delta !== null && (
          <span
            style={{
              ...motionClip,
              fontSize: 16,
              borderRadius: 8,
              padding: "5px 9px",
              background: `color-mix(in srgb,${color} 12%,transparent)`,
              color,
              letterSpacing: "-.01em",
            }}
          >
            {delta > 0 ? "+" : ""}
            {format.format(delta)}% since {month} 1
          </span>
        )}
      </div>
      <div style={{ position: "relative", height: 210 }}>
        <svg
          aria-hidden="true"
          width={plotWidth}
          height={180}
          style={{ display: "block", overflow: "visible" }}
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor={color} stopOpacity=".42" />
              <stop offset="1" stopColor={color} stopOpacity=".01" />
            </linearGradient>
            <pattern
              id={`${gradient}hatch`}
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
            >
              <path d="M2 0V6" stroke={color} strokeWidth="1" opacity=".22" />
            </pattern>
          </defs>
          <path
            d="M0 54H414M0 92H414M0 130H414M0 168H414"
            fill="none"
            stroke={edge}
            strokeDasharray="3 4"
          />
          <g style={{ clipPath: `inset(-5px ${(1 - draw) * 100}% -5px -5px)` }}>
            <path d={`${path} V177 H0 Z`} fill={`url(#${gradient})`} />
            <path d={`${path} V177 H0 Z`} fill={`url(#${gradient}hatch)`} />
            <path
              d={path}
              fill="none"
              stroke={color}
              opacity=".09"
              strokeWidth="11"
            />
            <path
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={3.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
          <g opacity={inspect}>
            <rect
              x={cx - 13}
              y="32"
              width="26"
              height="145"
              fill={color}
              opacity=".095"
              rx="4"
            />
            <path d={`M${cx - 6} 179h12l-6 -6Z`} fill={color} />
            <path
              d={`M${cx} 26V178`}
              stroke={color}
              opacity={0.8}
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
            <circle cx={cx} cy={cy} r={14} fill={color} opacity={0.23} />
            <circle
              cx={cx}
              cy={cy}
              r={7}
              fill={color}
              stroke={surface}
              strokeWidth={3}
            />
          </g>
        </svg>
        {Array.from({ length: ticks }, (_, i) => {
          const dayIndex = Math.round((last * i) / (ticks - 1));
          return (
            <span
              key={dayIndex}
              style={{
                position: "absolute",
                left: x(dayIndex),
                top: 187,
                color: muted,
                fontSize: 16,
                letterSpacing: 0,
                whiteSpace: "nowrap",
                transform: `translateX(${i === 0 ? 0 : i === ticks - 1 ? -100 : -50}%)`,
              }}
            >
              {month} {dayIndex + 1}
            </span>
          );
        })}
        <div
          style={{
            ...motionClip,
            boxSizing: "border-box",
            position: "absolute",
            left: Math.max(
              0,
              Math.min(plotWidth - chipWidth, cx - chipWidth / 2),
            ),
            top: cy - 72 + 10 * (1 - inspect),
            width: chipWidth,
            padding: "7px 10px",
            textAlign: "center",
            borderRadius: 10,
            opacity: inspect,
            background: dark ? "#f8f9fa" : "#15161b",
            color: dark ? "#141619" : "#fcfdff",
            boxShadow: "0 6px 15px #05081832, inset 0 1px #ffffff60",
            transform: `scale(${0.92 + inspect * 0.08})`,
            transformOrigin: "bottom",
            fontSize: 21,
            fontWeight: 650,
          }}
        >
          <div
            style={{
              fontSize: 15,
              fontWeight: 500,
              opacity: 0.72,
              letterSpacing: 0,
            }}
          >
            {month} {index + 1}
          </div>
          {tooltip}
        </div>
        {pointer && (
          <ProductPointer
            x={x(position) + 5}
            y={147 - 110 * (1 - inspect)}
            age={Infinity}
            size={34}
            opacity={inspect}
            color={dark ? "#fff" : "#111322"}
          />
        )}
      </div>
    </div>
  );
}

export function LinkedCharts(props: LinkedChartsProps) {
  const {
    title = "Activity overview",
    month = "Mar",
    leftLabel = "Active users",
    rightLabel = "Projects created",
    day = 22,
    camera = true,
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? (dark ? "#72e7f2" : "#01789b"),
    background: props.background ?? (dark ? "#090e23" : "#c7d9fa"),
    ink: props.ink ?? (dark ? "#f7f8fa" : "#171920"),
  });
  const timeline = useTimeline(
    linkedChartsTimeline,
    props,
    scene.length,
    props.timing,
  );
  const progress = (id: LinkedChartsId) =>
    motionEase(timeline.get(id).progress(scene.frame));
  const draw = progress("draw");
  const focus = camera ? progress("focus") : 0;
  const inspect = progress("inspect");
  const track = progress("track");
  const left = samples(props.leftValues, leftSamples);
  const right = samples(props.rightValues, rightSamples);
  const count = Math.min(left.length, right.length);
  const end = Math.max(0, Math.min(count - 1, Math.round(day) - 1));
  // Keep the first linked tooltip in view during the push toward the right card.
  const start =
    end < (count - 1) / 2
      ? Math.round((count - 1) * 0.8)
      : Math.floor((count - 1) * 0.4);
  const position = start + (end - start) * track;
  const shared = { scene, month, draw, inspect, position };
  // Keep both KPI labels inside the 1200 px stage, even at peak zoom.
  const zoom = 0.94 + focus * (0.184 - 0.056 * track);
  const pan =
    focus * (-12 * (1 - track) + (0.5 - position / (count - 1)) * 40 * track);
  const secondary = props.secondary ?? (dark ? "#ba9cff" : "#6f40bb");
  const dial = position / (count - 1);
  const tilt = camera ? 1 - focus + 0.17 * Math.sin(track * Math.PI) : 0;
  // The waves are drawn for a wide frame. Grow them to cover a tall or square one.
  const unit = Math.min(scene.width / 1200, scene.height / 675) * scene.scale;
  const cover = Math.max(
    1,
    scene.width / unit / 1600,
    scene.height / unit / 900,
  );
  return (
    <ProductStage scene={scene} designWidth={1200} designHeight={675}>
      {props.background === undefined && (
        <svg
          aria-hidden="true"
          width="1600"
          height="900"
          viewBox="0 0 1600 900"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: `translate(-50%,-50%) scale(${cover * (1 + focus * 0.13)})`,
            opacity: dark ? 0.38 : 0.28,
          }}
        >
          <g transform={`rotate(-38,800,450) translate(0,${-40 * track})`}>
            {Array.from({ length: 42 }, (_, i) => {
              const t = i / 41;
              const pos = t * 1750 - 600;
              return (
                <path
                  key={pos}
                  d={`M-300 ${pos + 400}Q410 ${pos - 500} 1070 ${pos + 30}T2100 ${pos - 340}`}
                  fill="none"
                  stroke={i < 16 ? scene.accent : secondary}
                  strokeWidth={1 + 41 * (1 - t)}
                  opacity={0.055 + 0.16 * (0.5 + 0.5 * Math.cos(t * 38))}
                />
              );
            })}
          </g>
        </svg>
      )}
      <div
        style={{
          ...scene.panel,
          width: 1000,
          padding: "0 23px 23px",
          borderRadius: 27,
          background: dark
            ? "linear-gradient(128deg,#22293d 0%,#111628 39%,#0d1120 75%,#1d2030)"
            : "linear-gradient(145deg,#fff,#e9eefa)",
          border: dark ? "1px solid #ffffff3b" : "1px solid white",
          boxShadow:
            "0 42px 75px -14px #03072460,0 9px 16px #07113724,inset 0 1px 0 #ffffff32,0 0 0 6px #ffffff12",
          fontVariantNumeric: "tabular-nums",
          transform: `perspective(2200px) translate(${pan}px,${focus * (7 - 12 * track)}px) rotateY(${-12 * tilt}deg) rotateX(${7 * tilt}deg) rotateZ(${-2 * tilt}deg) scale(${zoom})`,
        }}
      >
        <div
          style={{
            display: "flex",
            height: 86,
            alignItems: "center",
            gap: 14,
            padding: "0 7px",
          }}
        >
          <svg aria-hidden="true" width={29} height={29} viewBox="0 0 30 30">
            <path
              d="M4 23V16M11 23V9M18 23V13M25 23V5"
              stroke="currentColor"
              strokeWidth={4}
              strokeLinecap="round"
            />
          </svg>
          <span
            style={{ ...motionClip, flex: 1, fontSize: 27, fontWeight: 600 }}
          >
            {title}
          </span>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "4px",
              gap: 3,
              borderRadius: 12,
              background: dark ? "#080b1688" : "#1518380a",
              fontSize: 16,
            }}
          >
            {["Day", "Week", "Month"].map((item, i) => (
              <span
                key={item}
                style={{
                  padding: "7px 14px",
                  borderRadius: 9,
                  background: i ? "none" : dark ? "#32384a" : "#fff",
                  color: i ? scene.muted : scene.color,
                  boxShadow: i
                    ? "none"
                    : "0 1px 4px #0002,inset 0 1px #ffffff22",
                }}
              >
                {item}
              </span>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              fontSize: 18,
              padding: "10px 15px",
              border: `1px solid ${scene.edge}`,
              borderRadius: 10,
              background: dark ? "#22273a" : "white",
            }}
          >
            <svg
              aria-hidden="true"
              width={20}
              height={20}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
            >
              <rect x={2} y={4} width={16} height={14} rx={3} />
              <path d="M6 2V6M14 2V6M2 9H18" />
            </svg>
            {month} 1 – {count}
            <svg aria-hidden="true" width={12} height={8}>
              <path
                d="M1 1L6 6L11 1"
                stroke="currentColor"
                fill="none"
                strokeWidth={1.6}
              />
            </svg>
          </div>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          <Chart
            {...shared}
            label={leftLabel}
            values={left.slice(0, count)}
            color={scene.accent}
            pointer={false}
          />
          <Chart
            {...shared}
            label={rightLabel}
            values={right.slice(0, count)}
            color={secondary}
            pointer
          />
        </div>
        <div
          style={{
            display: "flex",
            gap: 20,
            alignItems: "center",
            padding: "21px 8px 0",
          }}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            stroke={scene.muted}
            fill="none"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M9 15 15 9M9 9 14 4A4.2 4.2 0 0 1 20 10L16 14M8 10 4 14A4.2 4.2 0 0 0 10 20L14 16" />
          </svg>
          <svg
            width="760"
            height="46"
            viewBox="0 0 760 46"
            style={{ overflow: "visible" }}
          >
            {[left, right].map((row, band) => {
              const sample = row.slice(0, count);
              const lo = Math.min(...sample),
                hi = Math.max(...sample);
              return sample.map((v, i) => {
                const k = i / (count - 1),
                  h = 4 + (15 * (v - lo)) / (hi - lo || 1);
                return (
                  <rect
                    key={band * 100 + k}
                    x={12 + 736 * k - 6}
                    y={band ? 24 : 22 - h}
                    width="12"
                    rx="2"
                    height={h}
                    fill={band ? secondary : scene.accent}
                    opacity={
                      (k <= draw ? 0.57 : 0.16) +
                      0.4 * inspect * Number(i === Math.round(position))
                    }
                  />
                );
              });
            })}
            <g transform={`translate(${12 + dial * 736} 0)`} opacity={inspect}>
              <rect
                x="-11"
                y="-3"
                width="22"
                height="52"
                rx="7"
                stroke={scene.color}
                fill={scene.color}
                fillOpacity=".08"
              />
              <rect
                x="-4"
                y="-5"
                width="8"
                height="3"
                rx="1"
                fill={scene.color}
              />
            </g>
          </svg>
          <span
            style={{
              ...motionClip,
              textAlign: "right",
              fontSize: 17,
              flex: 1,
              color: scene.color,
            }}
          >
            {month} {inspect > 0 ? Math.round(position) + 1 : `1 – ${count}`}
          </span>
        </div>
      </div>
    </ProductStage>
  );
}
