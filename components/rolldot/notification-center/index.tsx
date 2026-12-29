"use client";
import type { CSSProperties } from "react";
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
import {
  type NotificationCenterId,
  notificationCenterTimeline,
} from "./timeline";

export interface NotificationCenterProps extends ProductMotionProps {
  /** Name in the top bar, next to the bell. */
  project?: string;
  /** Title above the list of notifications. */
  heading?: string;
  /** Text of the first notification, which gets opened and read. */
  update?: string;
  /** Line with a green check that appears under the first notification when it opens. */
  detail?: string;
  /** Text of the second notification. */
  second?: string;
  /** Text of the third notification, already marked as read. */
  third?: string;
  /** Label of the button that marks everything as read. */
  action?: string;
  /** Label that replaces the button label after everything is marked as read. */
  result?: string;
  /** Shows the mouse pointer that clicks through the inbox. */
  showPointer?: boolean;
  /** Draws only the 780 x 572 pixel inbox, without the full-frame background. */
  inline?: boolean;
  /** Moves, trims or stretches single parts: "enter", "open", "read", "clear", "hold". "hold" changes nothing visible. */
  timing?: Timing<NotificationCenterId>;
}

const center: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
const abs: CSSProperties = { position: "absolute", boxSizing: "border-box" };

function InboxTile({ index, accent }: { index: number; accent: string }) {
  const tint = [accent, "#ff733f", "#238bc3"][index];
  return (
    <div
      style={{
        ...center,
        width: 66,
        height: 66,
        borderRadius: 21,
        background: `linear-gradient(155deg,#ffffff61,transparent 58%,#12084035),${tint}`,
        boxShadow:
          "inset 0 2px 3px #ffffff61,inset 0 -3px 4px #1e0a4929,0 6px 12px -5px " +
          tint,
      }}
    >
      <svg
        width="51"
        height="51"
        viewBox="0 0 48 48"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {index === 0 ? (
          <g transform="rotate(-12 24 24)">
            <rect
              x="8"
              y="12"
              width="30"
              height="25"
              rx="6"
              fill="#ffffff38"
              stroke="#ffffff75"
            />
            <rect
              x="11"
              y="9"
              width="30"
              height="25"
              rx="6"
              fill="white"
              transform="rotate(15 26 22)"
            />
            <path d="m19 21 5 5 9-9" stroke={tint} />
          </g>
        ) : index === 1 ? (
          <g>
            <path
              d="M17 33q-8-4-8-12C9 4 39 4 39 21Q39 34 24 34l-11 5Z"
              fill="white"
              strokeWidth="1"
            />
            {[17, 24, 31].map((x) => (
              <circle
                key={x}
                cx={x}
                cy="21"
                r="2.1"
                fill={tint}
                stroke="none"
              />
            ))}
          </g>
        ) : (
          <g>
            <circle cx="19" cy="16" r="7" fill="white" />
            <path d="M5 36c1-14 27-14 28 0Z" fill="white" />
            <path d="M36 16v12M30 22h12" />
          </g>
        )}
      </svg>
    </div>
  );
}

export function NotificationCenter(props: NotificationCenterProps) {
  const {
    project = "Launch kit",
    heading = "Notifications",
    update = "Leo approved the Orbit cover",
    detail = "Ready for handoff",
    second = "Maya resolved a comment",
    third = "Leo joined as an editor",
    action = "Mark all read",
    result = "All caught up",
    showPointer = true,
  } = props;
  const scene = useProductMotion({
    ...props,
    theme: props.theme ?? "light",
    accent: props.accent ?? "#7051ed",
  });
  const { dark, frame, panel, edge, muted, accent } = scene;
  const tl = useTimeline(
    notificationCenterTimeline,
    props,
    scene.length,
    props.timing,
  );
  const at = (id: NotificationCenterId) => tl.get(id).progress(frame);
  const enter = at("enter"),
    open = at("open"),
    read = at("read"),
    clear = at("clear");
  const unfold = motionEase(open * 2.7),
    extend = motionEase(read * 2.8),
    seen = motionEase(read * 5),
    cleared = motionEase(clear * 1.6);
  const green = dark ? "#63e1bd" : "#078462";
  const tint = dark ? "#ad9bff" : accent;
  const surface = dark ? "#1b1c29" : "#fff";
  const pointer = samplePointer(
    [
      { frame: 0, x: 444, y: 112 },
      { frame: 21, x: 716, y: 54 },
      { frame: 24, x: 716, y: 54, click: true },
      { frame: 40, x: 716, y: 54 },
      { frame: 63, x: 493, y: 263, bend: -0.12 },
      { frame: 66, x: 493, y: 263, click: true },
      { frame: 80, x: 493, y: 263 },
      { frame: 103, x: 650, y: 161, bend: -0.14 },
      { frame: 106, x: 650, y: 161, click: true },
      { frame: 118, x: 747, y: 205 },
    ],
    24 * enter + 42 * open + 40 * read + 21 * clear + 23 * at("hold"),
  );
  const sway = (t: number) => Math.sin(t * 4 * Math.PI) * (1 - t) ** 2 * 27;
  return (
    <ProductStage
      scene={scene}
      inline={props.inline}
      zoom={1.21 - 0.21 * unfold}
    >
      <div
        style={{
          position: "relative",
          width: 780,
          height: 572,
          transform: `translateY(${239 * (1 - unfold)}px) scale(${0.96 + 0.04 * motionSpring(enter)})`,
        }}
      >
        <div
          style={{
            ...panel,
            ...abs,
            left: 0,
            top: 0,
            width: 780,
            height: 94,
            borderRadius: 29,
            background: surface,
          }}
        >
          <div
            style={{
              ...abs,
              left: 26,
              top: 20,
              width: 54,
              height: 54,
              borderRadius: 17,
              background: `linear-gradient(125deg,#ffffff45,transparent),${accent}`,
              ...center,
            }}
          >
            <svg
              aria-hidden="true"
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              stroke="white"
              strokeWidth="3.3"
            >
              <path
                d="M37.1 18.51A15.5 15.5 0 1 1 25.49 6.9"
                strokeWidth="3.9"
                strokeLinecap="round"
              />
              <circle cx="32.96" cy="11.04" r="4" fill="white" stroke="none" />
            </svg>
          </div>
          <div
            style={{
              ...abs,
              ...motionClip,
              left: 98,
              top: 28,
              fontSize: 32,
              fontWeight: 660,
              width: 520,
            }}
          >
            {project}
          </div>
          <div
            style={{
              ...abs,
              ...center,
              left: 676,
              top: 13,
              width: 67,
              height: 67,
              borderRadius: 22,
              background: dark ? "#ffffff0d" : "#f2f1f8",
              transform: `scale(${1 - 0.08 * Math.sin(Math.PI * motionEase(open * 5))})`,
            }}
          >
            <svg
              aria-hidden="true"
              width="42"
              height="42"
              viewBox="0 0 40 40"
              style={{
                transform: `rotate(${sway(enter) + sway(open)}deg)`,
                transformOrigin: "50% 20%",
              }}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.7"
              strokeLinecap="round"
            >
              <path d="M6 26c6-7 0-19 14-20 14 1 8 13 14 20q2 3-3 3H9q-5 0-3-3ZM16 33q4 5 8 0" />
            </svg>
            <div
              style={{
                ...abs,
                ...center,
                border: `3px solid ${surface}`,
                top: -5,
                right: -6,
                height: 34,
                width: 34,
                borderRadius: 22,
                color: "white",
                fontSize: 18,
                fontWeight: 700,
                background: "#f66231",
                opacity: 1 - cleared,
                transform: `scale(${(1 + 0.22 * Math.sin(Math.PI * seen)) * (1 - cleared)})`,
              }}
            >
              {seen < 0.5 ? 2 : 1}
            </div>
          </div>
        </div>
        <div
          style={{
            ...panel,
            ...abs,
            top: 112,
            left: 0,
            width: 780,
            height: 460,
            borderRadius: 36,
            background: surface,
            overflow: "hidden",
            opacity: motionEase(open * 4),
            transformOrigin: "91% 0%",
            transform: `perspective(1200px) rotateX(${-18 * (1 - unfold)}deg) scale(${0.67 + 0.33 * motionSpring(open * 2.1)})`,
          }}
        >
          <div
            style={{
              ...abs,
              ...motionClip,
              left: 35,
              top: 28,
              width: 438,
              fontSize: 36,
              fontWeight: 660,
              letterSpacing: "-.05em",
            }}
          >
            {heading}
          </div>
          <div
            style={{
              ...abs,
              ...center,
              right: 29,
              top: 24,
              width: 209,
              height: 49,
              borderRadius: 18,
              background: cleared < 0.5 ? `${accent}18` : `${green}18`,
              color: cleared < 0.5 ? tint : green,
              fontWeight: 620,
              fontSize: 22,
              gap: 9,
              transform: `scale(${1 - 0.04 * Math.sin(Math.PI * cleared)})`,
            }}
          >
            <svg
              aria-hidden="true"
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m2 12 4 4 9-10m-5 8 3 3 9-10" />
            </svg>
            <span style={{ ...motionClip, maxWidth: 152 }}>
              {cleared < 0.5 ? action : result}
            </span>
          </div>
          {[update, second, third].map((label, i) => {
            const start = motionEase((open - 0.1 - i * 0.11) * 2.65);
            const unread = [1 - seen, 1 - cleared, 0][i];
            return (
              <div
                key={i}
                style={{
                  ...abs,
                  top: 92 + 100 * i + (i ? 48 * extend : 0),
                  left: 17,
                  right: 17,
                  height: 98 + (i === 0 ? 48 * extend : 0),
                  opacity: start,
                  transform: `translateY(${(1 - start) * 30}px)`,
                  borderRadius: 24,
                  background: i === 0 ? `${accent}11` : "transparent",
                  borderTop: i === 2 ? `1px solid ${edge}` : undefined,
                }}
              >
                <div
                  style={{
                    ...abs,
                    left: 18,
                    top: 16,
                    transform: `rotate(${(1 - start) * -12}deg)`,
                  }}
                >
                  <InboxTile index={i} accent={accent} />
                </div>
                <div
                  style={{
                    ...abs,
                    ...motionClip,
                    left: 106,
                    top: 34,
                    width: 495,
                    fontSize: 28,
                    fontWeight: unread > 0.5 ? 640 : 530,
                    letterSpacing: "-.035em",
                  }}
                >
                  {label}
                </div>
                <div
                  style={{
                    ...abs,
                    right: 48,
                    top: 37,
                    fontSize: 21,
                    color: muted,
                  }}
                >
                  {["Now", "4m", "1h"][i]}
                </div>
                <div
                  style={{
                    ...abs,
                    right: 20,
                    top: 42,
                    width: 14,
                    height: 14,
                    borderRadius: 10,
                    background: accent,
                    transform: `scale(${unread})`,
                  }}
                />
                {i === 0 && (
                  <div
                    style={{
                      ...abs,
                      left: 107,
                      top: 83,
                      opacity: extend,
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      color: green,
                      fontSize: 22,
                      fontWeight: 620,
                      transform: `translateY(${-14 * (1 - extend)}px)`,
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      width="26"
                      height="26"
                      viewBox="0 0 28 28"
                    >
                      <circle cx="14" cy="14" r="13" fill="currentColor" />
                      <path
                        d="m8 14 4 4 8-8"
                        stroke={dark ? "#132527" : "#fff"}
                        strokeWidth="2.7"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                    <span style={{ ...motionClip, maxWidth: 510 }}>
                      {detail}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {showPointer && (
          <ProductPointer
            {...pointer}
            size={39}
            accent={accent}
            opacity={motionEase(enter * 4) * (1 - motionEase(clear))}
          />
        )}
      </div>
    </ProductStage>
  );
}
