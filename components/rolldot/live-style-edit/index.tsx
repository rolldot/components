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
import { type LiveStyleEditId, liveStyleEditTimeline } from "./timeline";

export interface LiveStyleEditProps extends ProductMotionProps {
  /** Draws only the editor window, without backdrop, shadow or zoom, so it sits inside your own layout. */
  inline?: boolean;
  /** Brand name at the top left of the page in the window. */
  studio?: string;
  /** First line of the large headline. Long text gets smaller. */
  headline?: string;
  /** Second headline line, which is selected and then colored with `accent`. */
  selection?: string;
  /** Extra time in frames at 30 fps after the color is applied, before the editing tools hide. */
  hold?: number;
  /** Moves, trims or stretches single parts: "approach", "select", "palette", "choose", "preview". */
  timing?: Timing<LiveStyleEditId>;
}

const slot = 40;
const target = 4;
const toolsWidth = 64;
const swatchCount = 6;
const tipOffset = toolsWidth / 2 + (target + 0.5 - swatchCount / 2) * slot;

function sizeFor(text: string) {
  const units = Array.from(text).reduce(
    (sum, char) =>
      sum + (/[il.,! ']/.test(char) ? 0.28 : /[a-z]/.test(char) ? 0.53 : 0.87),
    0,
  );
  return Math.max(34, Math.min(77, 382 / units));
}

// A stack of machined loops projected onto an oblique axis. Each face
// catches a different part of the strip light as the tooling twists.
function FormStudy({
  progress,
  tint,
  accent,
  dark,
}: {
  progress: number;
  tint: number;
  accent: string;
  dark: boolean;
}) {
  const id = useId();
  const count = 34;
  const shell =
    "M-91 -127 H91 Q132 -127 132 -86 V86 Q132 127 91 127 H-91 Q-132 127 -132 86 V-86 Q-132 -127 -91 -127 Z M-49 -76 Q-78 -76 -78 -47 V47 Q-78 76 -49 76 H49 Q78 76 78 47 V-47 Q78 -76 49 -76 Z";
  const offset = progress * 0.68;
  return (
    <svg
      aria-hidden="true"
      viewBox="-244 -230 488 460"
      width="506"
      height="477"
      style={{ position: "absolute", right: -41, top: 2, overflow: "visible" }}
    >
      <defs>
        <path id={`${id}shell`} d={shell} fillRule="evenodd" />
        <linearGradient id={`${id}rim`} x1="0" x2="0.85" y1="0" y2="1">
          <stop stopColor="#8793ad" />
          <stop offset=".18" stopColor="#141725" />
          <stop offset=".24" stopColor="white" />
          <stop offset=".47" stopColor="#434854" />
          <stop offset=".57" stopColor="#141521" />
          <stop offset=".75" stopColor="#eff3ff" />
          <stop offset="1" stopColor="#5d6676" />
        </linearGradient>
        <radialGradient id={`${id}shade`}>
          <stop stopColor="#080915" stopOpacity=".55" />
          <stop offset="1" stopColor="#161826" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse
        cx="9"
        cy="176"
        rx="162"
        ry="17"
        opacity={dark ? 0.78 : 0.4}
        fill={`url(#${id}shade)`}
      />
      <g transform={`rotate(-28) translate(0 1) scale(.836)`}>
        {Array.from({ length: count }, (_, i) => {
          const t = i / (count - 1),
            angle = (t - 0.5) * 2.22 + offset - 0.2;
          const a = 0.5 + 0.5 * Math.sin(angle * 2.35);
          const x = t * 196 - 98;
          const g = `${id}face${i}`;
          return (
            <g
              key={g}
              transform={`translate(${x} 0) scale(.57 1) rotate(${(angle * 180) / Math.PI})`}
            >
              <defs>
                <linearGradient id={g} x1={a} x2={1 - a} y1="0" y2="1">
                  <stop stopColor="#232638" />
                  <stop offset=".07" stopColor="#929bab" />
                  <stop offset=".16" stopColor="#fff" />
                  <stop offset=".187" stopColor="#dee1f0" />
                  <stop offset=".27" stopColor="#53596b" />
                  <stop offset=".38" stopColor="#0d0e17" />
                  <stop offset=".42" stopColor="#191c26" />
                  <stop offset=".53" stopColor="#a8afc2" />
                  <stop offset=".69" stopColor="#edf1ff" />
                  <stop offset=".75" stopColor="#888d98" />
                  <stop offset=".83" stopColor="#252836" />
                  <stop offset="1" stopColor="#0a0c12" />
                </linearGradient>
              </defs>
              <use
                href={`#${id}shell`}
                fill="#101119"
                stroke="#1b1c21"
                strokeWidth="5"
              />
              <use
                href={`#${id}shell`}
                stroke={`url(#${id}rim)`}
                strokeWidth="3"
                fill={`url(#${g})`}
              />
              <use
                href={`#${id}shell`}
                stroke="white"
                strokeWidth="0.65"
                strokeOpacity=".8"
                fill={accent}
                fillOpacity={tint * (0.08 + 0.68 * Math.sin(Math.PI * t) ** 4)}
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

export function LiveStyleEdit(props: LiveStyleEditProps) {
  const {
    inline = false,
    studio = "Plenra",
    headline = "Shape the",
    selection = "unexpected.",
    accent = "#ff6542",
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#f6f7fa" : "#161921"),
    background:
      props.background ??
      (dark
        ? "linear-gradient(125deg,#151621,#3a404d 28%,#171922 56%,#08090c)"
        : "linear-gradient(125deg,#ced3df,#edf1ff,#bac0cd)"),
  });
  const { frame, color } = scene;
  const tl = useTimeline(
    liveStyleEditTimeline,
    props,
    scene.length,
    props.timing,
  );
  const ease = (id: LiveStyleEditId) => motionEase(tl.get(id).progress(frame));
  const approach = ease("approach");
  const drag = ease("select");
  const reveal = ease("palette");
  const move = ease("choose");
  const visible = 1 - ease("preview");
  const age = frame - tl.get("choose").end;
  const applied = age >= 0;
  const tools = reveal * visible;
  const focus = dark ? "#8cb4ff" : "#3676eb";
  const paper = dark ? "#101115" : "#fafbff";
  const tint = motionEase(age / 22);
  const close = inline
    ? 0
    : motionEase(frame / 32) *
      (1 - motionEase((frame - tl.get("preview").start + 4) / 25));
  const chromeOpacity = 1 - motionEase(close * 2.75);
  const spin = motionEase(frame / 48) * 0.3 + tint * 0.7;
  const swatches = [color, "#6890ff", "#b182fc", "#35b692", accent, "#ffbd42"];
  // The cursor lives inside the text's actual box. Its destination is fixed
  // relative to the center of that box no matter how wide the phrase is.
  const x = drag * (1 - move) * 100 + 50 * move;
  const offset = -55 * (1 - approach) + tipOffset * move;
  const y =
    45 + 56 * (1 - approach) + 118 * move - 12 * Math.sin(Math.PI * move);
  const selecting =
    frame >= tl.get("select").start && frame < tl.get("select").end;

  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={960}
      designHeight={540}
    >
      <div
        style={{
          ...scene.panel,
          position: "relative",
          width: 824,
          height: 450,
          background: `radial-gradient(ellipse at 86% 30%, ${dark ? "#434958" : "#dce2ed"},transparent 62%),${paper}`,
          overflow: "hidden",
          transformOrigin: "16% 64%",
          transform: `scale(${1 + 0.38 * close})`,
          borderRadius: 15,
          boxShadow: inline
            ? "none"
            : "0 30px 60px -10px #05060e65,0 6px 14px #0002,inset 0 1px 0 #ffffff38",
        }}
      >
        <div
          style={{
            position: "relative",
            zIndex: 3,
            opacity: chromeOpacity,
            margin: "0 34px",
            height: 64,
            display: "flex",
            alignItems: "center",
            gap: 25,
            borderBottom: `1px solid ${scene.edge}`,
            fontSize: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              marginRight: "auto",
              minWidth: 0,
            }}
          >
            <svg
              aria-hidden="true"
              width="30"
              height="30"
              viewBox="-16 -16 32 32"
              style={{ flexShrink: 0 }}
            >
              {Array.from({ length: 10 }, (_, i) => (
                <ellipse
                  key={i * 36}
                  rx="3.3"
                  ry="8"
                  cy="-7.5"
                  transform={`rotate(${i * 36})`}
                  fill="currentColor"
                />
              ))}
            </svg>
            <span
              style={{
                ...motionClip,
                fontWeight: 700,
                fontSize: 25,
                letterSpacing: "-.055em",
              }}
            >
              {studio}
            </span>
          </div>
          <span>Work</span>
          <span>About</span>
          <span style={{ display: "flex", gap: 7, alignItems: "center" }}>
            Contact
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <path d="M2 14 14 2M3 2h11v11" />
            </svg>
          </span>
        </div>

        <FormStudy progress={spin} tint={tint} accent={accent} dark={dark} />
        <div
          style={{
            position: "absolute",
            bottom: 25,
            opacity: chromeOpacity,
            right: 34,
            display: "flex",
            gap: 12,
            alignItems: "center",
            fontSize: 13,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          01
          <div style={{ height: 1, width: 90, background: scene.edge }}>
            <div style={{ width: "33%", height: 1, background: color }} />
          </div>
          03
        </div>
        <div
          style={{
            position: "absolute",
            left: 36,
            bottom: 29,
            fontSize: 15,
            display: "flex",
            alignItems: "center",
            gap: 13,
            opacity: (1 - tools) * chromeOpacity,
          }}
        >
          <span
            style={{
              borderRadius: 32,
              border: `1px solid ${scene.edge}`,
              display: "grid",
              placeItems: "center",
              width: 36,
              height: 36,
              fontSize: 20,
            }}
          >
            ↓
          </span>{" "}
          Selected work
        </div>
        <div
          style={{
            position: "absolute",
            top: 105,
            left: 34,
            width: 402,
            textAlign: "left",
          }}
        >
          <div
            style={{
              ...motionClip,
              marginLeft: 1,
              fontSize: sizeFor(headline),
              fontWeight: 600,
              lineHeight: "90px",
              letterSpacing: "-.065em",
            }}
          >
            {headline}
          </div>
          <div
            style={{
              position: "relative",
              width: "fit-content",
              maxWidth: 402,
              margin: "-14px 0 0 -7px",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 5,
                bottom: 0,
                width: `${drag * 100}%`,
                background: focus,
                opacity: (0.3 - 0.25 * reveal) * visible,
              }}
            />
            <div
              style={{
                ...motionClip,
                padding: "0 9px",
                fontSize: sizeFor(selection),
                lineHeight: "88px",
                fontFamily: 'Georgia,"Times New Roman",serif',
                fontStyle: "italic",
                fontWeight: 400,
                letterSpacing: "-.058em",
                color: applied ? accent : color,
              }}
            >
              {selection}
            </div>
            <div
              style={{
                position: "absolute",
                inset: "5px 0 0",
                border: `1.5px solid ${focus}`,
                opacity: tools,
              }}
            >
              {["0%", "100%"].map((left) =>
                ["0%", "100%"].map((top) => (
                  <div
                    key={left + top}
                    style={{
                      position: "absolute",
                      top,
                      left,
                      width: 8,
                      height: 8,
                      background: paper,
                      border: `1.5px solid ${focus}`,
                      transform: "translate(-50%,-50%)",
                    }}
                  />
                )),
              )}
            </div>
            <div
              style={{
                position: "absolute",
                top: 132,
                left: "max(50%, 158px)",
                height: 62,
                width: "max-content",
                padding: "0 12px",
                display: "flex",
                alignItems: "center",
                background: dark ? "linear-gradient(#333641,#1c1e26)" : "#fff",
                borderRadius: 18,
                boxShadow:
                  "0 14px 29px -3px #0004,0 1px 5px #0002, inset 0 1px 0 #ffffff36",
                outline: `1px solid ${scene.edge}`,
                opacity: tools,
                transform: `translate(-50%,${(1 - reveal) * -9}px) scale(${0.94 + 0.06 * reveal})`,
              }}
            >
              <div
                style={{
                  width: toolsWidth,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg
                  aria-hidden="true"
                  width="26"
                  height="30"
                  viewBox="0 0 26 30"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                >
                  <path d="M5 21 12 4h2l7 17M8 15h10" />
                  <path
                    d="M2 26h22"
                    stroke={applied ? accent : color}
                    strokeWidth="4"
                  />
                </svg>
                <div
                  style={{
                    height: 26,
                    width: 1,
                    marginLeft: 16,
                    background: scene.edge,
                  }}
                />
              </div>
              {swatches.map((swatch, i) => (
                <div
                  key={i * slot}
                  style={{
                    width: slot,
                    height: slot,
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <div
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: "50%",
                      background: swatch,
                      outline:
                        i === (applied ? target : 0)
                          ? `2px solid ${swatch}`
                          : "none",
                      outlineOffset: 3,
                      transform: `scale(${i === target ? 1 - 0.16 * Math.max(0, 1 - Math.abs(age) / 5) : 1})`,
                    }}
                  />
                </div>
              ))}
            </div>

            {selecting ? (
              <div
                style={{
                  position: "absolute",
                  top: 5,
                  bottom: 0,
                  left: `${x}%`,
                  width: 2,
                  background: focus,
                }}
              />
            ) : (
              <ProductPointer
                x={`calc(${x}% + ${offset}px + max(0px, ${158 * move}px - ${50 * move}%))`}
                y={y}
                age={age}
                size={34}
                accent={accent}
                color={dark ? "#fff" : "#111322"}
                opacity={
                  visible * motionEase(tl.get("approach").progress(frame) * 3)
                }
              />
            )}
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
