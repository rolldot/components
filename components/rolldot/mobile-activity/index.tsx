"use client";
import type { ReactNode } from "react";
import { Alps } from "@/lib/rolldot/alpine-art";
import {
  abs,
  backdrop,
  center,
  depth,
  ease,
  fit,
  grey,
  Icon,
  ink,
  Mark,
  type MobileProps,
  MobileStage,
  RailLine,
  route,
  row,
  type Shot,
  smooth,
  title,
  useMobileFrame,
} from "@/lib/rolldot/mobile-scene";
import { type MobileActivityId, mobileActivityTimeline } from "./timeline";

export interface MobileActivityProps extends MobileProps<MobileActivityId> {
  /** App name in the top left of the activity card. */
  brand?: string;
  /** Status text in the top right, next to a pulsing green dot. */
  status?: string;
  /** Place name at the left end of the route line. */
  startLabel?: string;
  /** Place name at the right end of the route line. */
  endLabel?: string;
  /** Small text under the left place name, such as the departure time. */
  startDetail?: string;
  /** Small text under the right place name, such as the arrival time. */
  endDetail?: string;
  /** Small text in the middle, under the route line. */
  detail?: string;
  /** Where the marker starts on the route, in percent. Limited to 0 to 100. */
  fromProgress?: number;
  /** Where the marker ends on the route, in percent. Limited to 0 to 100. */
  toProgress?: number;
  /** Symbol inside the moving marker. Ignored when icon is given. */
  glyph?: "rail" | "arrow" | "ticket" | "clock" | "check";
  /** Your own element inside the moving marker. */
  icon?: ReactNode;
  /** Your own logo in place of the mark next to the app name. */
  logo?: ReactNode;
  /** Draws only the 960 x 271 pixel card, without the full-frame background. */
  inline?: boolean;
  /** Slides the card up and fades it out at the end. */
  exit?: boolean;
}

export function MobileActivity(props: MobileActivityProps) {
  const { f } = useMobileFrame(props, mobileActivityTimeline);
  if (props.inline)
    return (
      <div
        style={{
          position: "relative",
          width: 960,
          height: 271,
          color: ink,
          lineHeight: 1.12,
          letterSpacing: "-.025em",
          fontFamily: props.fontFamily,
          transform: `scale(${props.scale ?? 1})`,
          transformOrigin: "top left",
        }}
      >
        <ActivityPanel f={f} options={props} />
      </div>
    );
  return (
    <MobileStage fontFamily={props.fontFamily} scale={props.scale}>
      <ActivityScene f={f} options={props} />
    </MobileStage>
  );
}

function Journey({ p, f }: Shot) {
  return (
    <ActivityScene
      f={f}
      options={{
        brand: p.brand,
        accent: p.accent,
        startLabel: p.prompt,
        endLabel: p.reply,
        exit: true,
      }}
    />
  );
}

function ActivityScene({
  f,
  options,
}: {
  f: number;
  options: MobileActivityProps;
}) {
  return (
    <>
      {options.background ? (
        <div style={{ ...backdrop, background: options.background }} />
      ) : (
        <div
          style={{
            ...backdrop,
            transform: `scale(${1.05 - 0.05 * smooth(f, 0, 120)})`,
          }}
        >
          <Alps f={f} crossing warm />
        </div>
      )}
      <ActivityPanel f={f} options={options} />
    </>
  );
}

function activityPercent(value: number) {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) / 100 : 0;
}
function ActivityPanel({
  f,
  options,
}: {
  f: number;
  options: MobileActivityProps;
}) {
  const {
    brand = "Ostway",
    status = "On time",
    startLabel = "Zürich",
    endLabel = "Milan",
    startDetail = route.time,
    endDetail = route.arrival,
    detail = `${route.train} · Seat ${route.seat}`,
    fromProgress = 11,
    toProgress = 61,
    accent = "#ff572c",
    inline,
    glyph = "rail",
    icon,
    logo,
  } = options;
  const open = ease(f, 2, 27),
    leave = options.exit ? smooth(f, 88, 26) : 0,
    t = smooth(f, 0, 120);
  const from = activityPercent(fromProgress),
    at = from + (activityPercent(toProgress) - from) * t;
  return (
    <div
      style={{
        ...abs(
          inline ? 0 : 480,
          (inline ? 0 : 82) + (1 - open) * 140 - 85 * leave,
          960,
          271,
        ),
        borderRadius: 62,
        background: "#fffbf6f7",
        boxShadow: depth,
        padding: "38px 52px",
        opacity: open * (1 - leave),
        transform: `scale(${0.85 + 0.15 * open - 0.11 * leave})`,
      }}
    >
      <div style={{ ...row, marginBottom: 30 }}>
        <div
          style={{
            ...center,
            gap: 37 * 0.19,
            fontSize: fit(brand, 37, 37 * 4.6),
            ...title,
            fontWeight: 700,
            color: ink,
          }}
        >
          {logo ?? <Mark size={37} color={accent} />}
          {brand}
        </div>
        <div
          style={{
            ...center,
            gap: 12,
            fontSize: fit(status, 28, 420),
            fontWeight: 580,
            color: "#086d5b",
          }}
        >
          <div
            style={{
              height: 15,
              width: 15,
              background: "#09a281",
              borderRadius: 20,
              boxShadow: `0 0 0 ${4 + 3 * Math.sin(f * 0.14)}px #09a28122`,
            }}
          />
          {status}
        </div>
      </div>
      <div
        style={{
          ...row,
          ...title,
          fontSize: Math.min(fit(startLabel, 54, 300), fit(endLabel, 54, 300)),
        }}
      >
        {startLabel}
        <div style={{ ...center, flex: 1, position: "relative" }}>
          <RailLine accent={accent} progress={at} />
          <div
            style={{
              ...abs(0, -29, 62, 62),
              left: `clamp(10px, calc(${100 * at}% - 31px), calc(100% - 72px))`,
              ...center,
              background: accent,
              borderRadius: 50,
              color: "white",
              boxShadow: "0 3px 8px #0001",
            }}
          >
            {icon ?? <Icon kind={glyph} size={36} />}
          </div>
        </div>
        {endLabel}
      </div>
      <div
        style={{
          ...row,
          color: grey,
          fontSize: Math.min(
            fit(startDetail, 29, 177),
            fit(endDetail, 29, 177),
            fit(detail, 29, 430),
          ),
          fontWeight: 520,
          marginTop: 19,
        }}
      >
        {startDetail} <div style={{ color: ink }}>{detail}</div>
        {endDetail}
      </div>
    </div>
  );
}
export { Journey };
