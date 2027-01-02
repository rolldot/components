"use client";

import {
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  samplePointer,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { DESK, Desk, initialsOf, SEALS } from "./desk";
import {
  type ApprovalActionId,
  approvalActionTimeline,
  defaultRecipients,
} from "./timeline";

export interface ApprovalActionProps extends ProductMotionProps {
  /** Draws only the panel, without stage background or pointer, to place it in your own layout. */
  inline?: boolean;
  /** Panel width in pixels, before scaling. The filmed card stays at 520 or more, the flat panel shows only first names below 660. */
  width?: number;
  /** Email recipient names, all counted but only three shown. An empty list shows example names. */
  recipients?: string[];
  /** Button that gets pressed, and the message after it: emails sent or no emails sent. */
  outcome?: "approve" | "reject";
  /** Time of the button press, in frames at 30 fps. The result follows 6 frames later. */
  clickAt?: number;
  /** Sets data-shot on the "Approve & Send" button, so Camera Move can aim at it. */
  approveTarget?: string;
  /** Moves, trims or stretches single parts: "click", "result". */
  timing?: Timing<ApprovalActionId>;
}

export function ApprovalAction(props: ApprovalActionProps) {
  const {
    inline = false,
    width = 840,
    accent = "#ff5834",
    outcome = "approve",
    approveTarget,
  } = props;
  const dark = props.theme !== "light";
  const scene = useProductMotion({
    ...props,
    accent,
    ink: props.ink ?? (dark ? "#faf8f3" : "#1a1918"),
    background: props.background ?? (inline ? undefined : DESK[dark ? 0 : 1]),
  });
  const { frame, length, color } = scene;
  const tl = useTimeline(approvalActionTimeline, props, length, props.timing);
  const click = tl.get("click");
  const result = tl.get("result");
  const approved = outcome === "approve";
  const press = Math.sin(Math.PI * click.progress(frame));
  const progress = result.progress(frame);
  const exit = motionEase(progress / 0.4);
  const enter = (progress - 0.4) / 0.6;
  const reveal = motionEase(enter);
  const compact = width < 660;
  const muted = dark ? "#b5b2ab" : "#615e59";
  const edge = dark ? "#faf8f31c" : "#1a19181f";
  const surface = dark ? "#1a1918" : "#fff";
  const recipients = props.recipients?.length
    ? props.recipients
    : defaultRecipients;
  const count = recipients.length;
  const noun = count === 1 ? "email" : "emails";
  const pad = compact ? 18 : 26;
  const sendWidth = compact ? 178 : 210;
  const rejectWidth = compact ? 90 : 108;
  const x =
    width -
    pad -
    (approved ? sendWidth * 0.28 : sendWidth + 12 + rejectWidth * 0.35);
  const tip = samplePointer(
    [
      { frame: click.start - 34, x: width * 0.23, y: 310 },
      { frame: click.start - 4, x, y: 207, bend: -0.08 },
      { frame: click.start, x, y: 207, click: true },
    ],
    frame,
  );
  const title = (
    <>
      <svg
        aria-hidden="true"
        width="1.08em"
        height="1.08em"
        viewBox="0 0 24 24"
        fill="none"
        stroke={accent}
        strokeWidth="1.8"
        strokeLinejoin="round"
        style={{ flexShrink: 0 }}
      >
        <rect x="2" y="4" width="20" height="16" rx="4" />
        <path d="m3 6 9 7 9-7" />
      </svg>
      <span style={motionClip}>
        {count} personalized {noun}
      </span>
    </>
  );
  const receipt = approved ? `${count} ${noun} sent` : "No emails sent";
  // Alone in its frame the request is a card on a desk. Inline or on a transparent background it is part of another
  // picture: the bare panel, flat and still.
  if (!inline && props.background !== "transparent")
    return (
      <Desk
        scene={scene}
        recipients={recipients}
        title={title}
        receipt={receipt}
        approved={approved}
        approveTarget={approveTarget}
        click={click}
        result={result}
        width={width}
      />
    );
  return (
    <ProductStage
      scene={scene}
      inline={inline}
      designWidth={Math.max(1080, width + 200)}
      designHeight={600}
    >
      <div
        style={{
          ...scene.panel,
          position: "relative",
          width,
          height: 250,
          padding: `0 ${pad}px`,
          borderColor: edge,
          borderRadius: 24,
          background: surface,
          boxShadow: inline
            ? "none"
            : dark
              ? "0 26px 60px #0007, inset 0 1px #ffffff0a"
              : "0 24px 60px #3325111a",
          letterSpacing: "-.016em",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: 76,
            gap: 13,
            fontSize: compact ? 22 : 26,
            fontWeight: 600,
          }}
        >
          <svg
            aria-hidden="true"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke={accent}
            strokeWidth="1.8"
            strokeLinejoin="round"
          >
            <rect x="2" y="4" width="20" height="16" rx="4" />
            <path d="m3 6 9 7 9-7" />
          </svg>
          <span style={motionClip}>
            {count} personalized {noun}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: 74,
            paddingBottom: 20,
            boxSizing: "border-box",
            gap: compact ? 10 : 20,
            color: muted,
            fontSize: compact ? 17 : 20,
          }}
        >
          <span>To</span>
          {recipients.slice(0, 3).map((name, i) => {
            const words = name.trim().split(/\s+/);
            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  minWidth: 0,
                  gap: compact ? 6 : 10,
                }}
              >
                <span
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: compact ? 30 : 38,
                    aspectRatio: "1",
                    flexShrink: 0,
                    borderRadius: "50%",
                    fontWeight: 650,
                    fontSize: compact ? 12 : 15,
                    color: "#27231f",
                    background: SEALS[i],
                  }}
                >
                  {initialsOf(name)}
                </span>
                <span style={motionClip}>{compact ? words[0] : name}</span>
              </div>
            );
          })}
          {count > 3 && <span>+{count - 3}</span>}
        </div>
        <div
          style={{
            position: "relative",
            height: 98,
            borderTop: `1px solid ${edge}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 12,
          }}
        >
          {([false, true] as const).map((send) => (
            <button
              key={String(send)}
              type="button"
              disabled
              data-shot={send ? approveTarget : undefined}
              style={{
                appearance: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: 0,
                height: 52,
                width: send ? sendWidth : rejectWidth,
                borderRadius: 13,
                border: send ? "none" : `1px solid ${edge}`,
                background: send ? accent : "transparent",
                color: send ? "#181310" : color,
                font: "inherit",
                letterSpacing: "inherit",
                fontSize: compact ? 17 : 20,
                fontWeight: 600,
                opacity: 1 - exit,
                transform: `scale(${1 - (send === approved ? 0.065 * press : 0)})`,
              }}
            >
              {send && (
                <svg
                  aria-hidden="true"
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                  strokeLinejoin="round"
                >
                  <path d="M21 3 2 10l8 4 4 8 7-19ZM10 14 21 3" />
                </svg>
              )}
              {send ? "Approve & Send" : "Reject"}
            </button>
          ))}
          {progress > 0 && (
            <div
              style={{
                display: "flex",
                position: "absolute",
                alignItems: "center",
                gap: 12,
                fontSize: compact ? 21 : 24,
                fontWeight: 600,
                opacity: reveal,
                transform: `translateY(${12 * (1 - motionSpring(enter))}px)${scene.glide(progress < 1)}`,
              }}
            >
              <svg
                aria-hidden="true"
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
              >
                <circle
                  cx="16"
                  cy="16"
                  r="15"
                  fill={approved ? accent : muted}
                />
                <path
                  d={approved ? "M9 16l5 5 9-10" : "m11 11 10 10m0-10L11 21"}
                  stroke="#181310"
                  strokeWidth="2.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={1 - reveal}
                />
              </svg>
              {receipt}
            </div>
          )}
        </div>
        {!inline && (
          <ProductPointer
            {...tip}
            accent={accent}
            opacity={motionEase((frame - click.start + 38) / 10) * (1 - exit)}
          />
        )}
      </div>
    </ProductStage>
  );
}
