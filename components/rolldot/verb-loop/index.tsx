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
import { phrasesOf, type VerbLoopId, verbLoopTimeline } from "./timeline";

export interface VerbLoopProps extends ProductMotionProps {
  /** Puts the mark and words in one row without backdrop, so they sit inside your own layout. */
  inline?: boolean;
  /** Words that stay in place before the changing phrase. An empty string leaves them out. */
  prefix?: string;
  /** Endings that roll by one after another and loop to the first. If all are empty, samples are used. */
  phrases?: string[];
  /** Set to false to hide the 3D ribbon knot. */
  mark?: boolean;
  /** Reading pause between two rolls, in frames at 30 fps. */
  hold?: number;
  /** Time one phrase takes to roll into the next, in frames at 30 fps. */
  roll?: number;
  /** Moves, trims or stretches single parts: "swap:0", "swap:1" and so on, one per phrase. */
  timing?: Timing<VerbLoopId>;
}

const degree = Math.PI / 180;
const { sin, cos } = Math;

// Project a closed trefoil strip. A third of a turn traces one lobe.
// Split each lobe near the low crossing so the next arc can pass over it.
function ribbonArc(
  start: number,
  end: number,
  yaw: number,
  pitch: number,
  phase: number,
) {
  const count = Math.ceil((end - start) / 2);
  const samples = Array.from({ length: count + 1 }, (_, i) => {
    const t = (start + ((end - start) * i) / count) * degree;
    const z = -sin(3 * t);
    const x = 100 * (sin(t) + 2 * sin(2 * t)) + yaw * z;
    const y = 100 * (cos(t) - 2 * cos(2 * t)) + pitch * z;
    const dx = 100 * (cos(t) + 4 * cos(2 * t)) - yaw * 3 * cos(3 * t);
    const dy = 100 * (-sin(t) + 4 * sin(2 * t)) - pitch * 3 * cos(3 * t);
    const twist = sin(t * 3 + phase);
    const w = (54 + 8 * twist + z * 5) / Math.hypot(dx, dy);
    return { x, y, nx: -dy * w, ny: dx * w, twist };
  });
  const point = (index: number, width: number) => {
    const { x, y, nx, ny, twist } = samples[index];
    const c = width + (1 - width * width) * 0.28 * twist;
    return `${(x + c * nx).toFixed(1)} ${(y + c * ny).toFixed(1)}`;
  };
  return (left: number, right: number) => {
    const outer = samples.map((_, i) => point(i, left));
    const inner = samples.map((_, i) => point(count - i, right));
    return `M${outer.join(" ")} ${inner.join(" ")}Z`;
  };
}

function lightMix(color: string, percent: number, other: string) {
  return `color-mix(in srgb, ${color} ${percent}%, ${other})`;
}

function Ribbon({
  index,
  phase,
  pulse,
  accent,
  section,
}: {
  index: number;
  phase: number;
  pulse: number;
  accent: string;
  section: number;
}) {
  const key = useId();
  const orientation = index * 120;
  const local = phase + orientation * degree;
  const [start, end] = [
    [14, 36.2],
    [116.8, 134.7],
    [36, 117],
  ][section];
  const tilt = 12 + 15 * pulse;
  const arc = ribbonArc(
    start,
    end,
    tilt * sin(local),
    tilt * cos(local),
    phase,
  );
  const shine = 0.53 + 0.15 * sin(local + 0.7);
  const pearl = lightMix(accent, 20, "white");
  const copper = lightMix(accent, 72, "#d11000");
  const wine = lightMix(accent, 30, "#21000c");
  const noir = lightMix(accent, 8, "#090614");
  const gradient = (name: string, colors: [number, string][], angle = 0) => (
    <linearGradient
      id={key + name}
      gradientUnits="userSpaceOnUse"
      x1="20"
      x2="195"
      y1="-148"
      y2="240"
      gradientTransform={`rotate(${angle} 140 70)`}
    >
      {colors.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </linearGradient>
  );
  const url = (name: string) => `url(#${key + name})`;
  return (
    <g transform={`rotate(${orientation})`}>
      <defs>
        {gradient("shell", [
          [0, copper],
          [0.12, wine],
          [0.26, noir],
          [0.38, wine],
          [0.5, copper],
          [0.66, accent],
          [0.79, pearl],
          [0.87, accent],
          [1, wine],
        ])}
        {gradient(
          "foil",
          [
            [0, accent],
            [0.13, copper],
            [0.25, wine],
            [shine - 0.1, copper],
            [shine - 0.04, accent],
            [shine, pearl],
            [shine + 0.018, "white"],
            [shine + 0.055, pearl],
            [shine + 0.14, accent],
            [0.95, copper],
            [1, wine],
          ],
          -18,
        )}
        {gradient(
          "edge",
          [
            [0, pearl],
            [0.2, noir],
            [0.37, accent],
            [0.43, pearl],
            [0.55, wine],
            [0.71, copper],
            [0.84, pearl],
            [0.95, "white"],
            [1, accent],
          ],
          21,
        )}
        <radialGradient
          id={`${key}shadow`}
          gradientUnits="userSpaceOnUse"
          cx={section === 1 ? -121 : 118}
          cy={section === 1 ? -65 : -74}
          r={section === 1 ? 73 : 151}
        >
          <stop stopColor={noir} stopOpacity=".96" />
          <stop offset=".46" stopColor={noir} stopOpacity=".77" />
          <stop offset="1" stopColor={noir} stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={arc(-1, 1)} fill={url("shell")} />
      <path d={arc(-1, -0.95)} fill={url("edge")} />
      <path d={arc(-0.94, -0.83)} fill={url("foil")} />
      <path d={arc(-0.84, -0.74)} fill={noir} opacity=".53" />
      <path d={arc(-0.75, 0.46)} fill={url("foil")} />
      <path d={arc(-0.74, -0.695)} fill={pearl} opacity=".54" />
      <path d={arc(-0.67, -0.56)} fill="white" opacity=".14" />
      <path d={arc(-0.46, 0.45)} fill={url("shell")} opacity=".38" />
      <path d={arc(0.19, 0.46)} fill={wine} opacity=".23" />
      <path d={arc(0.42, 0.51)} fill={url("edge")} />
      <path d={arc(0.52, 0.9)} fill={wine} opacity=".44" />
      <path d={arc(0.56, 0.62)} fill={noir} opacity=".54" />
      <path d={arc(0.71, 0.78)} fill={url("foil")} opacity=".75" />
      <path d={arc(0.9, 1)} fill={url("edge")} />
      <path d={arc(0.94, 0.97)} fill="white" opacity=".67" />
      <path d={arc(-1, 1)} fill={url("shadow")} />
    </g>
  );
}

function Knot({
  phase,
  pulse,
  accent,
  inline,
}: {
  phase: number;
  pulse: number;
  accent: string;
  inline: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="-390 -442 780 780"
      width={inline ? "1.3em" : 314}
      height={inline ? "1.3em" : 314}
      style={{
        flexShrink: 0,
        overflow: "visible",
        transform: `translateY(${inline ? 0 : -5 * sin(phase) - 10 * pulse}px) rotate(${-9 + 12 * sin(phase) + pulse * 14}deg) scale(${1 + 0.065 * pulse})`,
      }}
    >
      {[0, 1, 2].map((section) =>
        [0, 1, 2].map((index) => (
          <Ribbon
            key={`${section}-${index}`}
            index={index}
            phase={phase}
            pulse={pulse}
            section={section}
            accent={accent}
          />
        )),
      )}
    </svg>
  );
}

// All phrases occupy one intrinsic grid track, including the hidden lines.
// Layout and tracking stay fixed even when a glyph travels towards the camera.
function emWidth(line: string) {
  let width = 0;
  for (const char of line) {
    if (/[iltfj.,!:' ]/.test(char)) width += 0.24;
    else if (/[mwMW]/.test(char) || char.charCodeAt(0) > 127) width += 0.92;
    else width += 0.54;
  }
  return width;
}

function Phrase({
  text,
  visible,
  outgoing,
  progress,
  accent,
  ink,
  dark,
}: {
  text: string;
  visible: boolean;
  outgoing: boolean;
  progress: number;
  accent: string;
  ink: string;
  dark: boolean;
}) {
  // Keep long endings and connected writing systems intact.
  const glyphs =
    text.length <= 20 && /^[\p{Script=Latin}0-9 .,!?'-]+$/u.test(text)
      ? Array.from(text)
      : [text];
  return (
    <span
      aria-hidden={!visible}
      style={{
        ...motionClip,
        gridArea: "1 / 1",
        visibility: visible ? "visible" : "hidden",
        paddingRight: ".08em",
        whiteSpace: "pre",
      }}
    >
      {glyphs.map((glyph, i) => {
        const x = i / Math.max(1, glyphs.length - 1);
        const p = motionEase((progress - 0.33 * x) / 0.67);
        const travel = outgoing ? p : p - 1;
        const turn = Math.abs(travel);
        const angle = (travel * Math.PI) / 2;
        const flare = sin(Math.PI * turn);
        const hue = lightMix(accent, dark ? 62 + 27 * x : 55 + 13 * x, ink);
        const light = lightMix(
          hue,
          100 - 65 * flare,
          dark ? "white" : "#180920",
        );
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              verticalAlign: "top",
              maxWidth: "100%",
              ...(glyphs.length === 1 ? motionClip : {}),
              transform: `perspective(3em) translateY(${-1.09 * sin(angle)}em) translateZ(${-0.56 * (1 - cos(angle))}em) rotateX(${-travel * 88}deg) rotateY(${7 * flare}deg)`,
              opacity: 1 - turn ** 2,
              color: light,
              textShadow:
                flare > 0.02
                  ? `0 ${travel * 0.08}em .13em ${lightMix(accent, 39, "transparent")}`
                  : undefined,
            }}
          >
            {glyph}
          </span>
        );
      })}
    </span>
  );
}

// A narrow strip light grazes the floor below the floating knot. Reflected
// caustics follow the same orbit and disappear with the mark in inline mode.
function Footlight({
  accent,
  dark,
  phase,
  pulse,
}: {
  accent: string;
  dark: boolean;
  phase: number;
  pulse: number;
}) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="-520 -96 1040 192"
      width={1040}
      height={192}
      style={{
        position: "absolute",
        left: "50%",
        bottom: -87,
        transform: "translateX(-50%)",
        overflow: "visible",
      }}
    >
      <defs>
        <radialGradient id={`${id}cast`}>
          <stop stopColor={accent} stopOpacity=".5" />
          <stop offset=".54" stopColor={accent} stopOpacity=".16" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}shade`}>
          <stop stopColor="#0d0613" stopOpacity=".87" />
          <stop offset="1" stopColor="#0d0613" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}light`}>
          <stop stopColor={accent} stopOpacity="0" />
          <stop offset=".35" stopColor={accent} stopOpacity=".7" />
          <stop offset=".58" stopColor={dark ? "#ffd7bc" : accent} />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse
        rx="465"
        ry="78"
        fill={`url(#${id}cast)`}
        opacity={dark ? 0.41 : 0.23}
      />
      <ellipse
        rx="160"
        ry="17"
        fill={`url(#${id}cast)`}
        opacity={0.62 + pulse * 0.24}
      />
      <ellipse
        rx="131"
        ry="11"
        fill={`url(#${id}shade)`}
        opacity={dark ? 0.94 : 0.44}
      />
      {[-1, 1].map((side) => (
        <g
          key={side}
          transform={`translate(${side * 101 + 24 * sin(phase)} 3) scale(${side} 1)`}
        >
          <ellipse rx="92" ry="10" fill={`url(#${id}cast)`} />
          {Array.from({ length: 6 }, (_, i) => (
            <path
              key={i}
              d={`M-87 ${1 + i}Q${-35 + 10 * i} ${-4 - i} ${83 + 32 * cos(phase + i)} ${i - 5}`}
              fill="none"
              stroke={`url(#${id}light)`}
              opacity={0.14 + 0.09 * sin(i + phase)}
              strokeWidth={1.3 - i * 0.15}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function VerbLoop(props: VerbLoopProps) {
  const {
    prefix = "Let AI",
    inline = false,
    accent = "#ff703e",
    mark = true,
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    background:
      props.background ??
      (dark
        ? "radial-gradient(ellipse 66% 80% at 50% 34%,#292932 0%,#111116 52%,#060609 95%)"
        : "radial-gradient(ellipse 72% 80% at 50% 32%,#fff 0%,#f4f6fb 54%,#d1d6e0 100%)"),
    ink: props.ink ?? (dark ? "#fff" : "#12131a"),
  });
  const timeline = useTimeline(
    verbLoopTimeline,
    props,
    scene.length,
    props.timing,
  );
  const lines = phrasesOf(props.phrases);
  const next = timeline.elements.findIndex((step) => scene.frame < step.end);
  const from = next < 0 ? 0 : next;
  const to = (from + 1) % lines.length;
  const progress =
    next < 0 || lines.length === 1
      ? 0
      : timeline.get(`swap:${from}`).progress(scene.frame);
  const turn = motionEase(progress);
  const pulse = 4 * turn * (1 - turn);
  // Reserve part of the orbit for slow movement during the reading pauses.
  // Stop at the last roll so extending a sequence also extends its end hold.
  const orbit = motionEase(
    scene.frame / Math.max(1, timeline.elements[lines.length - 1].end),
  );
  const phase =
    next < 0 || lines.length === 1
      ? 0
      : 2 * Math.PI * ((0.73 * (from + turn)) / lines.length + 0.27 * orbit);
  const width =
    emWidth(prefix) +
    Math.max(...lines.map(emWidth)) +
    (inline && mark ? 1.5 : 0) +
    0.3;
  const size = Math.max(32, Math.min(115, 1000 / width));

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={1200}
      designHeight={675}
    >
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: inline ? "row" : "column",
          alignItems: "center",
          fontSize: size,
          maxWidth: 1050,
          width: "max-content",
          gap: inline ? ".18em" : 24,
        }}
      >
        {mark && (
          <div style={{ position: "relative", display: "flex", flexShrink: 0 }}>
            {!inline && (
              <Footlight
                accent={accent}
                dark={dark}
                phase={phase}
                pulse={pulse}
              />
            )}
            <Knot phase={phase} pulse={pulse} accent={accent} inline={inline} />
          </div>
        )}
        <div
          style={{
            display: "flex",
            width: "max-content",
            maxWidth: "100%",
            minWidth: 0,
            alignItems: "center",
            fontWeight: 500,
            letterSpacing: "-.052em",
            lineHeight: 1.45,
            whiteSpace: "nowrap",
            position: "relative",
          }}
        >
          {prefix && (
            <span
              style={{
                ...motionClip,
                flexShrink: 0,
                maxWidth: 510,
                fontWeight: 600,
                paddingRight: ".07em",
                marginRight: ".14em",
              }}
            >
              {prefix}
            </span>
          )}
          <span
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1fr)",
              minWidth: 0,
              overflow: "hidden",
              maskImage:
                "linear-gradient(transparent,#000 17%,#000 85%,transparent)",
            }}
          >
            {lines.map((text, i) => (
              <Phrase
                key={i}
                text={text}
                visible={i === from || (progress > 0 && i === to)}
                outgoing={i === from}
                progress={progress}
                accent={accent}
                ink={scene.color}
                dark={dark}
              />
            ))}
          </span>
        </div>
      </div>
    </ProductStage>
  );
}
