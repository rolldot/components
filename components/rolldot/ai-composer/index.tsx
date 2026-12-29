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
  /** Panel width in pixels, before scaling. */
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
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? "#ff5834",
    ink: props.ink ?? (dark ? "#faf8f3" : "#1a1918"),
    background:
      props.background ??
      (dark
        ? "radial-gradient(ellipse at 50% 20%, #282623,#0e0e0d 78%)"
        : "linear-gradient(155deg,#f9f8f6,#dfddd8)"),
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
  const text = Array.from(prompt);
  const soft = dark ? "#b5b2ab" : "#5f5c56";
  const line = dark ? "#faf8f323" : "#16161626";
  const pill: CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: 40,
    boxSizing: "border-box",
    borderRadius: 24,
    border: `1px solid ${line}`,
    gap: 8,
    color: soft,
  };
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={Math.max(1040, width + 150)}
      designHeight={560}
    >
      <div
        style={{
          position: "relative",
          boxSizing: "border-box",
          width,
          height: 166,
          borderRadius: 28,
          background: dark ? "#1a1918" : "#fff",
          border: `1px solid ${dark ? "#faf8f319" : "#1616161a"}`,
          boxShadow: inline
            ? "0 8px 26px #00000014"
            : dark
              ? "0 32px 72px -16px #000a,inset 0 1px 0 #ffffff09"
              : "0 30px 60px -16px #54473933,inset 0 1px 0 white",
          overflow: "hidden",
          letterSpacing: "-.014em",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 26,
            right: 26,
            top: 21,
            height: 64,
            overflow: "hidden",
            fontSize: 25,
            lineHeight: "32px",
            overflowWrap: "anywhere",
            letterSpacing: "-.014em",
          }}
        >
          {children ?? (
            <>
              {text.slice(0, Math.floor(type * text.length)).join("")}
              <span
                style={{
                  display: "inline-block",
                  height: 27,
                  width: 2.5,
                  marginLeft: 2,
                  borderRadius: 2,
                  verticalAlign: "-5px",
                  background: accent,
                  opacity:
                    send > 0
                      ? 0
                      : type < 1
                        ? 1
                        : Number(
                            Math.cos((frame - tl.get("prompt").end) * 0.32) > 0,
                          ),
                }}
              />
            </>
          )}
        </div>
        <div
          style={{
            position: "absolute",
            left: 20,
            right: 20,
            bottom: 20,
            height: 46,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 16,
          }}
        >
          <div
            style={{
              ...pill,
              width: 40,
              flexShrink: 0,
              transform: `rotate(${-14 * Math.sin(Math.PI * attach)}deg)`,
            }}
          >
            <Icon>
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
                padding: "0 15px 0 12px",
                opacity: motionEase(attach * 2),
                transform: `translateX(${(motionSpring(attach) - 1) * 18}px)`,
              }}
            >
              <Icon size={18}>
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
                padding: "0 12px",
                color,
                background: dark
                  ? `rgba(250,248,243,${0.025 + active * 0.09})`
                  : `rgba(22,22,22,${0.02 + active * 0.08})`,
                borderColor: `color-mix(in srgb, ${accent} ${highlight * 85}%, ${line})`,
                boxShadow: `0 0 0 3px color-mix(in srgb, ${accent} ${highlight * 14}%, transparent)`,
                transform: `scale(${1 - 0.04 * active})`,
              }}
            >
              <Icon size={18}>
                <path d="M12 2 15 9l7 3-7 3-3 7-3-7-7-3 7-3Z" />
              </Icon>
              <div
                style={{
                  minWidth: 0,
                  overflow: "hidden",
                  display: "grid",
                  lineHeight: "22px",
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
                <Icon size={16}>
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
              marginLeft: model ? 4 : "auto",
              flexShrink: 0,
              width: 46,
              height: 46,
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
                  transform: `translateY(${-38 * motionEase(send * 2.35)}px)`,
                }}
              >
                <Icon size={26}>
                  <path d="M12 20V4m-7 7 7-7 7 7" strokeWidth={2.2} />
                </Icon>
              </span>
              <span style={{ display: "flex", gridArea: "1/1" }}>
                <Icon size={26}>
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
