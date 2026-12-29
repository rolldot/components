"use client";
import { useId } from "react";
import {
  motionClamp,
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
import { type TeamInviteId, teamInviteTimeline } from "./timeline";

export interface TeamInviteProps extends ProductMotionProps {
  /** Project name above the form. */
  project?: string;
  /** Heading of the invite form. */
  heading?: string;
  /** Address that is typed in and shown again after sending. If empty, the send button stays faded. */
  email?: string;
  /** Label of the editor role. */
  editor?: string;
  /** Label of the viewer role. */
  viewer?: string;
  /** Role that gets picked from the menu. */
  role?: "viewer" | "editor";
  /** Label of the send button. */
  action?: string;
  /** Heading of the confirmation after sending. */
  result?: string;
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Shows or hides the animated mouse pointer. */
  showPointer?: boolean;
  /** Moves, trims or stretches single parts: "enter", "type", "menu", "select", "send", "sent". */
  timing?: Timing<TeamInviteId>;
}

function Letter({
  accent,
  open,
  send,
  sent,
}: {
  accent: string;
  open: number;
  send: number;
  sent: number;
}) {
  const id = useId().replace(/:/g, "");
  const tuck = motionEase(send * 2.15),
    flap = motionEase((send - 0.35) / 0.65);
  const angle = Math.cos(flap * Math.PI);
  const seal = motionSpring(sent * 1.9);
  return (
    <div
      style={{
        position: "absolute",
        left: 16,
        top: 16,
        width: 360,
        height: 502,
        borderRadius: 28,
        overflow: "hidden",
        background: `radial-gradient(ellipse at 86% 90%,#ffb986,transparent 58%),radial-gradient(ellipse at 0% 10%,#ffffffaa,transparent 70%),linear-gradient(155deg,${accent},#ddd6ff)`,
      }}
    >
      <svg viewBox="0 0 360 502" width="360" height="502" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}fold`} x1="0" x2="0.8" y1="0" y2="1">
            <stop stopColor="#fff" stopOpacity=".6" />
            <stop offset=".45" stopColor="#fff" stopOpacity=".06" />
            <stop offset="1" stopColor="#16134b" stopOpacity=".32" />
          </linearGradient>
          <linearGradient id={`${id}base`} x1="0" x2=".2" y1="0" y2="1">
            <stop stopColor="#fff" stopOpacity=".42" />
            <stop offset="1" stopColor="#fff" stopOpacity=".04" />
          </linearGradient>
          {/* Shadows as filter elements: Safari draws no CSS filter inside an SVG. */}
          <filter
            id={`${id}cast`}
            filterUnits="userSpaceOnUse"
            x="-180"
            y="-220"
            width="360"
            height="410"
            colorInterpolationFilters="sRGB"
          >
            <feDropShadow
              dx="0"
              dy="16"
              stdDeviation="14"
              floodColor="#2c146858"
            />
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="3"
              floodColor="#37165844"
            />
          </filter>
          <filter
            id={`${id}flap`}
            filterUnits="userSpaceOnUse"
            x="-155"
            y="-30"
            width="310"
            height="165"
            colorInterpolationFilters="sRGB"
          >
            <feDropShadow
              dx="0"
              dy="6"
              stdDeviation="6"
              floodColor="#16103755"
            />
          </filter>
        </defs>
        {[180, 220, 260, 300, 340].map((r) => (
          <circle
            key={r}
            cx="30"
            cy="10"
            r={r}
            fill="none"
            stroke="#fff"
            strokeOpacity=".22"
          />
        ))}
        <path
          d="M-25 151C68 210 83 92 44 99S91 219 184 177S307 97 394 144M-15 420C148 430 316 353 304 408S234 408 390 315"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeDasharray="7 7"
          strokeDashoffset={-100 * (open + send)}
          opacity=".92"
        />
        <g
          transform={`translate(180 ${277 + 22 * (1 - open) - 29 * tuck}) rotate(${-9 * open + 14 * tuck - 4 * sent})`}
        >
          <g filter={`url(#${id}cast)`}>
            <rect
              x="-126"
              y="-75"
              width="252"
              height="169"
              rx="14"
              fill={accent}
            />
            <rect
              x="-126"
              y="-75"
              width="252"
              height="169"
              rx="14"
              fill="#171035"
              fillOpacity=".43"
            />
            {angle > 0 && (
              <path
                d="M-126 0L-10 -90Q0 -97 10 -90L126 0Z"
                fill={accent}
                transform={`translate(0 -68) scale(1 ${angle})`}
              />
            )}
            <g transform={`translate(0 ${100 * tuck + 39 * (1 - open)})`}>
              <rect
                x="-108"
                y="-153"
                width="216"
                height="130"
                rx="12"
                fill="#fffdfc"
                stroke="#edeaf7"
                strokeWidth="2"
              />
              <rect
                x="-89"
                y="-132"
                width="45"
                height="45"
                rx="12"
                fill="#ff8559"
              />
              <circle cx="-66" cy="-116" r="8" fill="#fff" />
              <path
                d="M-80 -95Q-78 -108 -66 -108Q-54 -108 -52 -95"
                fill="#fff"
              />
              {[79, 107, 57].map((w, i) => (
                <rect
                  key={w}
                  x="-28"
                  y={-130 + i * 15}
                  width={w}
                  height="8"
                  rx="4"
                  fill={i ? "#d9d7ed" : "#353060"}
                />
              ))}
            </g>
            <path
              d="M-126 -69L0 24L126 -69V81Q126 94 112 94H-112Q-126 94 -126 81Z"
              fill={accent}
            />
            <path
              d="M-126 -69L0 24L126 -69V81Q126 94 112 94H-112Q-126 94 -126 81Z"
              fill={`url(#${id}fold)`}
            />
            <path
              d="M-123 88L-11 0Q0 -8 11 0L123 88Q120 94 112 94H-112Q-120 94 -123 88Z"
              fill={accent}
            />
            <path
              d="M-123 88L-11 0Q0 -8 11 0L123 88Q120 94 112 94H-112Q-120 94 -123 88Z"
              fill={`url(#${id}base)`}
              stroke="#fff3"
              strokeWidth="1.5"
            />
            {angle <= 0 && (
              <g
                transform={`translate(0 -72) scale(1 ${-angle})`}
                filter={`url(#${id}flap)`}
              >
                <path
                  d="M-125 2Q-123 -3 -114 -3H114Q123 -3 125 2L12 94Q0 104 -12 94Z"
                  fill={accent}
                />
                <path
                  d="M-125 2Q-123 -3 -114 -3H114Q123 -3 125 2L12 94Q0 104 -12 94Z"
                  fill={`url(#${id}base)`}
                  stroke="#fff5"
                />
              </g>
            )}
          </g>
          <g transform={`translate(0 12) scale(${seal})`}>
            <circle r="31" fill="#25146844" cy="4" />
            <circle r="30" fill="#fff" />
            <path
              d="M-12 0L-3 9L13 -10"
              stroke={accent}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </g>
        </g>
        {[
          [297, 104],
          [50, 320],
          [286, 365],
          [86, 69],
        ].map(([x, y], i) => (
          <path
            key={x}
            transform={`translate(${x} ${y}) scale(${(0.55 + 0.35 * (i % 2)) * (open + Math.sin(sent * Math.PI) * 0.7)})`}
            d="M0 -19Q2 -2 16 0Q2 2 0 19Q-2 2 -16 0Q-2 -2 0 -19"
            fill="white"
          />
        ))}
      </svg>
    </div>
  );
}

export function TeamInvite(props: TeamInviteProps) {
  const {
    project = "Launch kit",
    heading = "Invite a teammate",
    email = "leo@example.com",
    role = "editor",
    viewer = "Viewer",
    editor = "Editor",
    action = "Send invite",
    result = "Invitation sent",
    inline = false,
    showPointer = true,
  } = props;
  const scene = useProductMotion({
    ...props,
    theme: props.theme ?? "light",
    accent: props.accent ?? "#6951ec",
  });
  const { frame, length, dark, muted, edge, accent } = scene;
  const tl = useTimeline(teamInviteTimeline, props, length, props.timing);
  const at = (id: TeamInviteId) => tl.get(id).progress(frame);
  const enter = at("enter"),
    type = at("type"),
    menu = at("menu"),
    select = at("select"),
    send = at("send"),
    sent = at("sent");
  const pop = motionEase(menu * 3) * (1 - motionEase((select - 0.14) * 3.2));
  const ready = motionEase(sent * 1.65),
    hide = motionEase((send - 0.16) * 1.6);
  const idx = role === "editor" ? 1 : 0;
  const roles = [viewer, editor];
  const target = 415 + idx * 56;
  const pointer = samplePointer(
    [
      { frame: 0, x: 557, y: 242 },
      { frame: 32, x: 653, y: 231 },
      { frame: 49, x: 880, y: 331, click: true },
      { frame: 55, x: 880, y: 331 },
      { frame: 73, x: 845, y: target, click: true },
      { frame: 80, x: 845, y: target },
      { frame: 94, x: 726, y: 440, click: true, bend: 0.15 },
      { frame: 103, x: 726, y: 440 },
      { frame: 120, x: 808, y: 502 },
    ],
    14 * enter + 35 * type + 24 * menu + 21 * select + 29 * send + 27 * sent,
  );
  const abs = { position: "absolute" as const };
  const row = { display: "flex", alignItems: "center" };
  const centered = { ...row, justifyContent: "center" };
  const field = {
    ...row,
    ...abs,
    left: 0,
    width: 482,
    height: 78,
    borderRadius: 18,
    boxSizing: "border-box" as const,
    padding: "0 24px",
    fontSize: 29,
    border: `2px solid ${edge}`,
    background: dark ? "#1d1d2b" : "#fafafd",
  };
  const characters = Array.from(email);
  const typingEnd = 0.84;
  const typed = characters
    .slice(0, Math.floor(motionClamp(type / typingEnd) * characters.length))
    .join("");
  const enableSend = email.trim()
    ? motionEase((type - typingEnd) / (1 - typingEnd))
    : 0;
  return (
    <ProductStage scene={scene} inline={inline}>
      <div
        style={{
          ...scene.panel,
          width: 980,
          height: 536,
          position: "relative",
          borderRadius: 42,
          background: dark ? "#151522" : "white",
          transform: `scale(${0.95 + 0.05 * motionSpring(enter) + 0.018 * pop})`,
        }}
      >
        <Letter
          accent={accent}
          open={motionEase(enter)}
          send={send}
          sent={sent}
        />
        <div style={{ ...abs, left: 432, top: 60, width: 482 }}>
          <div
            style={{
              ...row,
              gap: 12,
              fontSize: 26,
              fontWeight: 620,
              color: muted,
            }}
          >
            <svg
              width="35"
              height="35"
              viewBox="0 0 36 36"
              aria-hidden="true"
              style={{ flexShrink: 0 }}
            >
              <rect x="1" y="2" width="34" height="32" rx="10" fill={accent} />
              <path
                d="M9 21L18 10L27 21M10 26L18 17L26 26"
                stroke="#fff"
                opacity=".96"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
            <span style={motionClip}>{project}</span>
          </div>
          <div
            style={{
              opacity: 1 - hide,
              transform: `translateY(${-25 * hide}px)`,
            }}
          >
            <div
              style={{
                ...abs,
                ...motionClip,
                top: 55,
                width: 482,
                fontWeight: 660,
                letterSpacing: "-.055em",
                fontSize: Math.min(49, 920 / Math.max(1, heading.length)),
              }}
            >
              {heading}
            </div>
            <div
              style={{
                ...field,
                top: 137,
                borderColor: menu > 0 ? edge : accent,
                boxShadow: menu > 0 ? "none" : `0 0 0 5px ${accent}1b`,
              }}
            >
              <span
                style={{
                  ...motionClip,
                  textOverflow: "clip",
                  fontSize: Math.min(29, 740 / Math.max(1, email.length)),
                }}
              >
                {typed}
              </span>
              <div
                style={{
                  width: 2,
                  height: 33,
                  background: accent,
                  marginLeft: 2,
                  opacity: menu > 0 ? 0 : 1,
                }}
              />
            </div>
            <div
              style={{
                ...field,
                top: 232,
                justifyContent: "space-between",
                borderColor: pop > 0.4 ? accent : edge,
              }}
            >
              <span style={motionClip}>
                {roles[select > 0 ? idx : 1 - idx]}
              </span>
              <svg
                width="30"
                height="30"
                viewBox="0 0 30 30"
                aria-hidden="true"
                style={{ transform: `rotate(${180 * pop}deg)` }}
              >
                <path
                  d="M7 12L15 20L23 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div
              style={{
                ...abs,
                ...centered,
                top: 335,
                left: 0,
                width: 482,
                height: 80,
                borderRadius: 19,
                background: accent,
                color: "white",
                fontSize: 30,
                fontWeight: 600,
                opacity: 0.4 + 0.6 * enableSend,
                boxShadow: `inset 0 2px 4px #fff3,0 6px 14px ${accent}36`,
                transform: `scale(${1 - 0.045 * Math.sin(Math.PI * Math.min(1, send * 3))})`,
              }}
            >
              <span style={{ ...motionClip, maxWidth: 425 }}>{action}</span>
            </div>
            <div
              style={{
                ...scene.panel,
                ...abs,
                top: 318,
                left: 0,
                width: 482,
                background: dark ? "#262637" : "#fff",
                padding: 8,
                opacity: pop,
                transformOrigin: "top",
                transform: `scale(${0.92 + 0.08 * pop}) translateY(${-8 * (1 - pop)}px)`,
              }}
            >
              {roles.map((name, i) => (
                <div
                  key={i}
                  style={{
                    ...row,
                    height: 56,
                    padding: "0 18px",
                    borderRadius: 12,
                    fontSize: 26,
                    justifyContent: "space-between",
                    background:
                      i === idx && pointer.y >= target - 28 && menu > 0
                        ? `${accent}24`
                        : "transparent",
                    fontWeight: 550,
                  }}
                >
                  <span style={motionClip}>{name}</span>
                  {i === (select > 0 ? idx : 1 - idx) && (
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 28 28"
                      aria-hidden="true"
                    >
                      <path
                        d="M5 14L11 20L23 7"
                        stroke={dark ? "#bdbaff" : accent}
                        strokeWidth="3"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div
            style={{
              ...abs,
              left: 0,
              width: 482,
              top: 135,
              opacity: motionEase((send - 0.79) * 5),
              transform: `translateY(${20 * (1 - ready)}px)`,
            }}
          >
            <div
              style={{
                ...motionClip,
                fontSize: Math.min(54, 920 / Math.max(1, result.length)),
                fontWeight: 670,
                letterSpacing: "-.06em",
              }}
            >
              {result}
            </div>
            <div
              style={{
                ...motionClip,
                color: muted,
                fontSize: 30,
                marginTop: 16,
              }}
            >
              {email}
            </div>
            <div
              style={{
                ...motionClip,
                // The padding holds the last letter. As `clip`, an inline
                // block would stand on its text and move.
                overflowX: "hidden",
                overflowY: "hidden",
                display: "inline-block",
                maxWidth: 427,
                padding: "11px 22px",
                borderRadius: 60,
                background: `${accent}22`,
                color: dark ? "#fff" : accent,
                fontSize: 26,
                fontWeight: 620,
                marginTop: 29,
                opacity: ready,
              }}
            >
              {roles[idx]}
            </div>
          </div>
        </div>
        {showPointer && (
          <ProductPointer
            {...pointer}
            size={40}
            accent={accent}
            opacity={motionEase(type * 2) * (1 - hide)}
          />
        )}
      </div>
    </ProductStage>
  );
}
