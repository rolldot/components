"use client";

import { useMemo } from "react";
import {
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type SmartInputId, smartInputTimeline } from "./timeline";

export interface SmartInputProps extends ProductMotionProps {
  /** Draws only the typed text and caret, without card, button or pointer, to use inside your own field. */
  inline?: boolean;
  /** Text that gets typed into the field. */
  text?: string;
  /** Time when typing starts, in frames at 30 fps. */
  typeAt?: number;
  /** Time when the last character is typed, in frames at 30 fps. Always after typeAt. */
  finishAt?: number;
  /** Time of the send click, in frames at 30 fps, when the caret disappears. Never before typing ends. */
  submitAt?: number;
  /** Types two neighboring letters in the wrong order once, then corrects them. */
  typo?: boolean;
  /** Moves, trims or stretches single parts: "typing", "submit". */
  timing?: Timing<SmartInputId>;
}

// Weight each keystroke, then fit the whole edit to the requested typing window.
function keystrokes(text: string, typo: boolean) {
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const chars = Array.from(segments.segment(text), (s) => s.segment);
  const keys: { at: number; value: string }[] = [];
  let tick = 0;
  let value = "";
  const add = (next: string, wait: number) => {
    tick += wait;
    keys.push({ at: tick, value: next });
  };
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (
      typo &&
      i >= Math.floor(chars.length / 4) &&
      i + 1 < chars.length &&
      c !== chars[i + 1] &&
      /^[a-z]{2}$/i.test(c + chars[i + 1])
    ) {
      const swapped = value + chars[i + 1];
      add(swapped, 1);
      add(swapped + c, 0.8);
      add(swapped, 3.8);
      add(value, 1);
      typo = false;
    }
    value += c;
    const previous = chars[i - 1] ?? "";
    const pause = /[.,!?]/.test(previous)
      ? 1.5
      : /\s/.test(previous)
        ? 0.55
        : 0;
    add(value, i === 0 ? 0 : pause + [1, 0.78, 0.9, 1.15, 0.84][i % 5]);
  }
  return { keys, total: tick };
}

export function SmartInput(props: SmartInputProps) {
  const {
    inline = false,
    text = "Find customers likely to churn this month.",
    typo = false,
    theme = "dark",
  } = props;
  const dark = theme === "dark";
  const scene = useProductMotion({
    ...props,
    accent: props.accent ?? "#ff5834",
    background: props.background ?? (dark ? "#121211" : "#efede8"),
    ink: props.ink ?? (dark ? "#faf8f3" : "#1a1918"),
  });
  const { frame, accent, edge } = scene;
  const tl = useTimeline(smartInputTimeline, props, scene.length, props.timing);
  const typing = tl.get("typing"),
    submit = tl.get("submit");
  const { keys, total } = useMemo(() => keystrokes(text, typo), [text, typo]);
  const tick = typing.progress(frame) * total;
  let value = "";
  if (frame >= typing.start) {
    for (const key of keys) {
      if (key.at > tick) break;
      value = key.value;
    }
  }
  const blink = frame < typing.start ? frame : Math.max(0, frame - typing.end);
  const caret = frame >= 0 && frame < submit.start && blink % 32 < 19;
  const content = (
    <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      {value}
      {caret && (
        <span
          aria-hidden="true"
          style={{
            display: "inline-block",
            width: ".085em",
            marginInlineStart: ".06em",
            marginInlineEnd: "-.145em",
            height: "1.08em",
            verticalAlign: "-.16em",
            borderRadius: "1em",
            background: accent,
          }}
        />
      )}
    </span>
  );
  if (inline) return content;

  const pointer = samplePointer(
    [
      { frame: submit.start - 20, x: 144, y: 102 },
      { frame: submit.start - 4, x: 6, y: 6, bend: 0.14, click: false },
      { frame: submit.start, x: 6, y: 6, click: true },
      { frame: submit.start + 16, x: 77, y: 48 },
    ],
    frame,
  );
  const sent = submit.progress(frame);
  const press =
    motionEase((frame - submit.start + 4) / 4) * (1 - motionSpring(sent * 1.6));
  const muted = dark ? "#b5b2ab" : "#635f59";
  return (
    <ProductStage scene={scene} zoom={1.35}>
      <div
        style={{
          ...scene.panel,
          width: 696,
          minHeight: 172,
          display: "flex",
          flexDirection: "column",
          gap: 28,
          padding: "25px 22px 18px",
          borderRadius: 32,
          background: dark ? "#1e1d1b" : "#fff",
          boxShadow: dark
            ? "0 24px 60px #0006, inset 0 1px #ffffff08"
            : "0 20px 50px #342f251c",
        }}
      >
        <div
          style={{
            fontSize: 27,
            lineHeight: 1.28,
            letterSpacing: "-.014em",
            paddingInline: 6,
            position: "relative",
          }}
        >
          {content}
          {!value && (
            <span style={{ position: "absolute", left: 12, color: muted }}>
              Ask a question
            </span>
          )}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: muted,
            marginTop: "auto",
          }}
        >
          <div
            style={{
              display: "grid",
              placeItems: "center",
              width: 40,
              height: 40,
              border: `1px solid ${edge}`,
              borderRadius: 20,
            }}
          >
            <svg
              aria-hidden="true"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 16,
              letterSpacing: "-.01em",
              padding: "0 16px",
              height: 40,
              border: `1px solid ${edge}`,
              borderRadius: 20,
            }}
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
            >
              <ellipse cx="12" cy="5.5" rx="8" ry="3.5" />
              <path d="M4 5.5v13c0 4.7 16 4.7 16 0v-13M4 12c0 4.7 16 4.7 16 0" />
            </svg>
            All sources
          </div>
          <div
            style={{
              position: "relative",
              marginLeft: "auto",
              width: 50,
              height: 50,
            }}
          >
            <div
              style={{
                display: "grid",
                placeItems: "center",
                height: "100%",
                background: dark ? "#494743" : "#dddcd8",
                borderRadius: "50%",
                transform: `scale(${1 - press * 0.12})`,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "50%",
                  background: accent,
                  opacity: value
                    ? motionEase((frame - typing.start + 1) / 6)
                    : 0,
                }}
              />
              <svg
                aria-hidden="true"
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#1a0b06"
                strokeWidth="2.35"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ position: "relative" }}
              >
                <path
                  d="M12 20V4m-7 7 7-7 7 7"
                  opacity={1 - motionEase(sent * 3)}
                />
                <path
                  d="m5 12 4.5 4.5L19 7"
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={1 - motionEase((sent - 0.2) * 1.6)}
                />
              </svg>
            </div>
            {value && (
              <ProductPointer
                x={25 + pointer.x}
                y={25 + pointer.y}
                size={36}
                age={pointer.age}
                accent={accent}
                opacity={
                  motionEase((frame - submit.start + 20) / 8) *
                  (1 - motionEase((sent - 0.45) * 2))
                }
              />
            )}
          </div>
        </div>
      </div>
    </ProductStage>
  );
}
