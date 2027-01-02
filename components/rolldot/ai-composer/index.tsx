"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type AIComposerId, aiComposerTimeline } from "./timeline";

export interface AIComposerProps extends ProductMotionProps {
  /** Draws only the input panel, without the stage background, to place it in your own layout. */
  inline?: boolean;
  /** Panel width in pixels, before scaling. A square or vertical frame caps it at 520, so the panel stays large. */
  width?: number;
  /** Content of the text area above the toolbar. It replaces the typed prompt and its caret. */
  children?: ReactNode;
  /** Question typed into the panel, with two lines visible. Ignored when you pass children. */
  prompt?: string;
  /** Name on the file chip next to the paperclip. An empty string hides the chip. */
  attachment?: string;
  /** Model name the picker changes to from "Auto". An empty string hides the picker. */
  model?: string;
  /** Time of sending, in frames at 30 fps. Below 75, the earlier steps run faster to fit. */
  submitAt?: number;
  /** Sets data-shot on the send button, so Camera Move can aim at it. */
  sendTarget?: string;
  /** Moves, trims or stretches single parts: "prompt", "attachment", "model", "submit". */
  timing?: Timing<AIComposerId>;
}

function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      {children}
    </svg>
  );
}

/**
 * The largest type size at which the prompt fits its lines. The widths are
 * estimates per character, a little wide, so nothing has to be measured and
 * the size is right from the first frame.
 */
function promptSize(
  prompt: string,
  sizes: readonly number[],
  room: number,
  height: number,
) {
  const words = prompt
    .split(/\s+/)
    .map((word) =>
      Array.from(word).reduce(
        (sum, letter) => sum + (letter > "\u2e7f" ? 1 : 0.48),
        0,
      ),
    );
  for (const size of sizes) {
    let lines = 1;
    let used = 0;
    for (const word of words) {
      const wide = word * size;
      if (used > 0 && used + 0.26 * size + wide > room) {
        lines += 1;
        used = 0;
      }
      used += (used > 0 ? 0.26 * size : 0) + wide;
      // A word longer than a line breaks inside.
      lines += Math.max(0, Math.ceil(used / room) - 1);
      used = used > room ? used % room : used;
    }
    if (lines * size * LEADING <= height) return size;
  }
  return sizes[sizes.length - 1];
}
const LEADING = 1.15;

/** The panel under the lamp of its own room, which hangs top left. The light slides over it as it turns. */
const lit = (dark: boolean, turn: number): CSSProperties =>
  dark
    ? {
        background: `linear-gradient(${118 + turn}deg, #55534f, #3b3937 ${30 - turn * 0.5}%, #2a2827 ${76 - turn * 0.5}%, #242322)`,
        border: "1px solid #0000",
        boxShadow:
          "inset 1.8px 2px 0 #ffffff66, inset 0 0 0 1px #ffffff1a, 3px 4px 0 #151413, 5px 7px 0 #0f0e0e, 12px 18px 24px -4px #000000a6, 44px 64px 80px -14px #000000d1",
      }
    : {
        background: `linear-gradient(${118 + turn}deg, #fff ${44 - turn * 0.5}%, #f1f0ee)`,
        border: "1px solid #0000",
        boxShadow:
          "inset 1.8px 2px 0 #fff, inset 0 0 0 1px #1616160f, 3px 4px 0 #c6c4c1, 5px 7px 0 #b1aeab, 12px 18px 24px -4px #24211e4d, 44px 64px 80px -14px #24211e80",
      };

/** Where the camera is: the point of the panel it looks at, how close, and the tilt in degrees. */
interface Shot {
  x: number;
  y: number;
  zoom: number;
  rx: number;
  ry: number;
  rz: number;
}
// Close on the first words, back as the line fills, then a swing toward the
// model and the send button. The question stays whole from the last letter on.
const WIDE: Shot[] = [
  { x: 0.37, y: 0.44, zoom: 1.44, rx: 13, ry: 18, rz: -5 },
  { x: 0.5, y: 0.5, zoom: 1.02, rx: 10, ry: 7, rz: -3 },
  { x: 0.52, y: 0.52, zoom: 1.06, rx: 6, ry: -13, rz: 1.5 },
  { x: 0.535, y: 0.54, zoom: 1.07, rx: 3, ry: -19, rz: 3 },
  { x: 0.512, y: 0.5, zoom: 1.05, rx: 6, ry: -7, rz: -1.5 },
];
const TALL: Shot[] = [
  { x: 0.42, y: 0.34, zoom: 1.32, rx: 13, ry: 14, rz: -8 },
  { x: 0.5, y: 0.48, zoom: 1.02, rx: 9, ry: 6, rz: -5 },
  { x: 0.515, y: 0.52, zoom: 1.01, rx: 6, ry: -10, rz: 1 },
  { x: 0.53, y: 0.54, zoom: 1.02, rx: 3, ry: -15, rz: 3 },
  { x: 0.5, y: 0.5, zoom: 1.02, rx: 7, ry: -7, rz: -3 },
];

export function AIComposer(props: AIComposerProps) {
  const {
    inline = false,
    width = 840,
    children,
    prompt = "Find customers likely to churn this month.",
    attachment = "January renewals",
    model = "Atlas Pro",
    sendTarget,
    theme = "dark",
  } = props;
  const dark = theme === "dark";
  // The scene films the panel in a room of its own. Inline or on a transparent
  // background it is part of another picture: the bare panel, flat and still.
  const filmed = !inline && props.background !== "transparent";
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? "#ff5834",
    ink: props.ink ?? (dark ? "#faf8f3" : "#1a1918"),
    background:
      props.background ??
      (dark
        ? "radial-gradient(ellipse 105% 130% at 18% -12%, #8d8a86, #605d5a 30%, #3a3836 64%, #232221)"
        : "radial-gradient(ellipse 105% 130% at 18% -12%, #fbfaf9, #dddbd8 45%, #aeaca9)"),
  });
  const { frame, accent, color } = scene;
  const tl = useTimeline(aiComposerTimeline, props, scene.length, props.timing);
  const type = tl.get("prompt").progress(frame);
  const attach = tl.get("attachment").progress(frame);
  const select = tl.get("model").progress(frame);
  const send = tl.get("submit").progress(frame);
  const change = motionEase((select - 0.18) / 0.58);
  const active = Math.sin(Math.PI * select) ** 2;
  const highlight =
    motionEase((select - 0.18) / 0.6) * (1 - motionEase(send * 3));
  const press = motionEase(send * 6) * (1 - motionSpring((send - 0.16) / 0.65));
  const check = motionEase((send - 0.24) / 0.76);
  const caret =
    send > 0
      ? 0
      : type < 1
        ? 1
        : Number(Math.cos((frame - tl.get("prompt").end) * 0.32) > 0);
  const text = Array.from(prompt);
  const typed = Math.floor(type * text.length);
  const tall = filmed && scene.width < scene.height * 1.2;
  // The built-in prompt is set large. A child keeps the size it was made for.
  const large = filmed && !children;
  const wide = large && tall ? Math.min(width, 520) : width;
  const k = large ? Math.min(1.5, wide / 495) : 1;
  const slot = large ? (tall ? 208 : 125) : 64;
  const side = large ? 32 : 26;
  const size = large
    ? promptSize(
        prompt,
        tall ? [60, 50, 42, 36, 30, 25] : [54, 46, 40, 34, 29, 25],
        wide - 2 * side,
        slot,
      )
    : 25;
  const high = large ? 44 + slot + 66 * k : 166;
  const soft = dark ? "#b5b2ab" : "#5f5c56";
  const line = dark ? "#faf8f323" : "#16161626";
  const pill: CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: 40 * k,
    boxSizing: "border-box",
    borderRadius: 24 * k,
    border: `${filmed ? 1.5 : 1}px solid ${line}`,
    gap: 8 * k,
    color: soft,
  };
  const prompted = tl.get("prompt");
  const picked = tl.get("model");
  const sent = tl.get("submit");
  // Each leg starts before the last one has landed, so the camera never stops.
  const legs: [number, number][] = [
    [prompted.start + prompted.length * 0.25, prompted.end + 6],
    [prompted.start + prompted.length * 0.8, picked.end],
    [picked.start + picked.length * 0.6, sent.start + 4],
    [sent.start + 4, sent.end + 12],
  ];
  const shots = tall ? TALL : WIDE;
  const at = (key: keyof Shot) =>
    legs.reduce(
      (value, [from, to], i) =>
        value +
        (shots[i + 1][key] - shots[i][key]) *
          motionEase((frame - from) / Math.max(1, to - from)),
      shots[0][key],
    );
  // The press lands on the send button, so that corner of the panel gives way.
  const film = filmed
    ? {
        zoom: at("zoom"),
        turn: at("ry"),
        transform: `perspective(${wide * 2.4}px) rotateX(${at("rx") - 2.6 * press}deg) rotateY(${at("ry") + 3.4 * press}deg) rotateZ(${at("rz")}deg) translate(${(0.5 - at("x")) * wide}px,${(0.5 - at("y")) * high}px)`,
      }
    : null;
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      zoom={film?.zoom}
      designWidth={film ? wide / 0.92 : Math.max(1040, width + 150)}
      designHeight={film ? high / 0.8 : 560}
    >
      <div
        style={{
          position: "relative",
          boxSizing: "border-box",
          width: wide,
          height: high,
          borderRadius: 28 * k,
          background: dark ? "#1a1918" : "#fff",
          border: `1px solid ${dark ? "#faf8f319" : "#1616161a"}`,
          boxShadow: inline
            ? "0 8px 26px #00000014"
            : dark
              ? "0 32px 72px -16px #000a,inset 0 1px 0 #ffffff09"
              : "0 30px 60px -16px #54473933,inset 0 1px 0 white",
          ...(film && lit(dark, film.turn)),
          transform: film?.transform,
          overflow: "hidden",
          letterSpacing: "-.014em",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: side,
            right: side,
            top: large ? 28 : 21,
            height: slot,
            overflow: "hidden",
            fontSize: size,
            lineHeight: large ? LEADING : "32px",
            overflowWrap: "anywhere",
            letterSpacing: "-.014em",
          }}
        >
          {children ?? (
            <>
              {text.slice(0, typed).join("")}
              {large ? (
                // An empty inline box, so a word never breaks at the caret.
                <span style={{ position: "relative" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: size * 0.05,
                      top: size * 0.12,
                      height: size,
                      width: size * 0.07,
                      borderRadius: 2,
                      background: accent,
                      opacity: caret,
                    }}
                  />
                </span>
              ) : (
                <span
                  style={{
                    display: "inline-block",
                    height: 27,
                    width: 2.5,
                    marginLeft: 2,
                    borderRadius: 2,
                    verticalAlign: "-5px",
                    background: accent,
                    opacity: caret,
                  }}
                />
              )}
              {/* The rest is there but not seen: no word jumps to the next line while it is typed. */}
              {large && (
                <span style={{ visibility: "hidden" }}>
                  {text.slice(typed).join("")}
                </span>
              )}
            </>
          )}
        </div>
        <div
          style={{
            position: "absolute",
            left: 20 * k,
            right: 20 * k,
            bottom: 20 * k,
            height: 46 * k,
            display: "flex",
            alignItems: "center",
            gap: 10 * k,
            fontSize: 16 * k,
          }}
        >
          <div
            style={{
              ...pill,
              width: 40 * k,
              flexShrink: 0,
              transform: `rotate(${-14 * Math.sin(Math.PI * attach)}deg)`,
            }}
          >
            <Icon size={20 * k}>
              <path
                d="M20 11 11 20a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.4-8.4"
                transform="translate(1 0)"
              />
            </Icon>
          </div>
          {attachment && (
            <div
              style={{
                ...pill,
                minWidth: 0,
                maxWidth: "44%",
                padding: `0 ${15 * k}px 0 ${12 * k}px`,
                opacity: motionEase(attach * 2),
                transform: `translateX(${(motionSpring(attach) - 1) * 18 * k}px)`,
              }}
            >
              <Icon size={18 * k}>
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <path d="M3 10h18M10 10v10M3 15h18" />
              </Icon>
              <span style={motionClip}>{attachment}</span>
            </div>
          )}
          {model && (
            <div
              style={{
                ...pill,
                marginLeft: "auto",
                minWidth: 0,
                maxWidth: "38%",
                padding: `0 ${12 * k}px`,
                color,
                background: dark
                  ? `rgba(250,248,243,${0.025 + active * 0.09})`
                  : `rgba(22,22,22,${0.02 + active * 0.08})`,
                borderColor: `color-mix(in srgb, ${accent} ${highlight * 85}%, ${line})`,
                boxShadow: `0 0 0 ${3 * k}px color-mix(in srgb, ${accent} ${highlight * 14}%, transparent)`,
                transform: `scale(${1 - 0.04 * active})`,
              }}
            >
              <Icon size={18 * k}>
                <path d="M12 2 15 9l7 3-7 3-3 7-3-7-7-3 7-3Z" />
              </Icon>
              <div
                style={{
                  minWidth: 0,
                  overflow: "hidden",
                  display: "grid",
                  lineHeight: `${22 * k}px`,
                }}
              >
                {["Auto", model].map((label, i) => (
                  <span
                    key={i}
                    style={{
                      ...motionClip,
                      gridArea: "1/1",
                      transform: `translateY(${(i - change) * 100}%)`,
                      opacity: i ? change : 1 - change,
                    }}
                  >
                    {label}
                  </span>
                ))}
              </div>
              <span
                style={{
                  display: "flex",
                  color: soft,
                  transform: `rotate(${180 * active}deg)`,
                }}
              >
                <Icon size={16 * k}>
                  <path d="m6 9 6 6 6-6" />
                </Icon>
              </span>
            </div>
          )}
          <button
            type="button"
            aria-label="Send prompt"
            tabIndex={-1}
            data-shot={sendTarget}
            style={{
              position: "relative",
              marginLeft: model ? 4 * k : "auto",
              flexShrink: 0,
              width: 46 * k,
              height: 46 * k,
              padding: 0,
              border: 0,
              borderRadius: "50%",
              background: "transparent",
            }}
          >
            <span
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                background: accent,
                color: "#1a0b06",
                display: "grid",
                placeItems: "center",
                overflow: "hidden",
                transform: `scale(${1 - 0.13 * press})`,
              }}
            >
              <span
                style={{
                  display: "flex",
                  gridArea: "1/1",
                  transform: `translateY(${-38 * k * motionEase(send * 2.35)}px)`,
                }}
              >
                <Icon size={26 * k}>
                  <path d="M12 20V4m-7 7 7-7 7 7" strokeWidth={2.2} />
                </Icon>
              </span>
              <span style={{ display: "flex", gridArea: "1/1" }}>
                <Icon size={26 * k}>
                  <path
                    d="m4 12 5 5L20 6"
                    strokeWidth={2.4}
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1 - check}
                  />
                </Icon>
              </span>
            </span>
          </button>
        </div>
      </div>
    </ProductStage>
  );
}
