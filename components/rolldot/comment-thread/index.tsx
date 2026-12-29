"use client";
import type { ReactNode } from "react";
import { OrbitKnot } from "@/lib/rolldot/orbit-art";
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
import { type CommentThreadId, commentThreadTimeline } from "./timeline";

export interface CommentThreadProps extends ProductMotionProps {
  /** Name in the header of the comment panel. */
  project?: string;
  /** Title on the drawn preview image. Ignored when an attachment is given. */
  cover?: string;
  /** Name shown above the question. */
  author?: string;
  /** Name shown above the reply after it is posted. */
  reviewer?: string;
  /** Comment from the author that gets answered. */
  question?: string;
  /** Answer that is typed letter by letter and then posted. */
  reply?: string;
  /** Label of the top right button before the thread is resolved. */
  action?: string;
  /** Label of the top right button after the thread is resolved. */
  result?: string;
  /** Your own element in place of the preview image, in a 246 x 118 pixel box. */
  attachment?: ReactNode;
  /** Shows the mouse pointer that sends the reply and resolves the thread. */
  showPointer?: boolean;
  /** Draws only the 880 x 530 pixel panel, without the full-frame background. */
  inline?: boolean;
  /** Moves, trims or stretches single parts: "enter", "type", "send", "resolve", "hold". "hold" changes nothing visible. */
  timing?: Timing<CommentThreadId>;
}

function Portrait({ second = false }: { second?: boolean }) {
  const skin = second ? "#ffa475" : "#f9be87",
    hair = second ? "#3a1c30" : "#271940";
  return (
    <svg
      width="66"
      height="66"
      viewBox="0 0 80 80"
      style={{
        borderRadius: "50%",
        display: "block",
        background: second
          ? "linear-gradient(140deg,#ffe680,#ff7150)"
          : "linear-gradient(140deg,#d9ccff,#8866ff)",
      }}
      aria-hidden="true"
    >
      {!second && (
        <path
          d="M11 68C1 53 13 43 12 30Q13 7 38 6C61 1 71 24 68 35Q66 45 74 53Q77 69 62 76Z"
          fill={hair}
        />
      )}
      <path
        d="M10 82Q17 61 39 61T71 82"
        fill={second ? "#342658" : "#fc7540"}
      />
      <path d="M32 52L31 64Q41 75 49 64L48 52" fill={skin} />
      <path d="M32 52L48 52L48 60Q40 67 32 61Z" fill="#d55c37" />
      <path
        d="M22 34C14 26 12 46 23 46Q27 59 40 60Q54 59 57 47C67 44 66 29 58 34L56 20H23Z"
        fill={skin}
      />
      {second ? (
        <path
          fill={hair}
          d="M21 39Q13 35 15 23Q12 11 26 11C33 2 41 12 50 6Q66 1 62 18Q71 28 58 39L55 24Q35 33 25 25Z"
        />
      ) : (
        <path
          fill={hair}
          d="M19 38L17 23Q37 -5 61 19L60 37Q48 35 45 22Q39 34 19 36Z"
        />
      )}
      {[31, 49].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={39} rx={2} ry={2.8} fill={hair} />
          {second && (
            <circle
              cx={x}
              cy="39"
              r="7.5"
              stroke={hair}
              fill="none"
              strokeWidth="2"
            />
          )}
        </g>
      ))}
      {second && <path d="M38 38H42" stroke={hair} strokeWidth="2" />}
      <path
        d="M36 49Q40 53 45 49"
        stroke={hair}
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function CommentThread(props: CommentThreadProps) {
  const {
    author = "Maya",
    reviewer = "Leo",
    question = "Ready to ship this cover?",
    reply = "Looks great. Let’s ship it!",
    action = "Resolve",
    result = "Resolved",
    project = "Launch kit",
    cover = "Orbit",
    showPointer = true,
    accent = "#9885ff",
  } = props;
  // Fits the name beside the knot. Capitals are wider.
  const coverSize = Math.min(
    36,
    200 / (cover.length + 0.4 * (cover.match(/\p{Lu}/gu)?.length ?? 0)),
  );
  const scene = useProductMotion({ ...props, accent });
  const { dark, edge, frame, panel, color } = scene;
  const tl = useTimeline(
    commentThreadTimeline,
    props,
    scene.length,
    props.timing,
  );
  const entry = tl.get("enter"),
    typing = tl.get("type"),
    send = tl.get("send"),
    resolve = tl.get("resolve");
  const intro = motionEase(entry.progress(frame)),
    chars = Array.from(reply),
    progress = Math.min(1, typing.progress(frame) * 1.17);
  const post = motionEase(send.progress(frame) * 2.8),
    seal = motionEase(resolve.progress(frame) * 1.6),
    tick = motionSpring(resolve.progress(frame) * 1.3);
  const good = dark ? "#78ebc5" : "#09765b";
  const cursor = samplePointer(
    [
      { frame: typing.start, x: 875, y: 510 },
      { frame: typing.start + typing.length * 0.55, x: 851, y: 492 },
      { frame: send.start, x: 790, y: 432, click: true },
      { frame: send.start + send.length * 0.21, x: 790, y: 432 },
      { frame: resolve.start, x: 748, y: 63, click: true, bend: 0.2 },
      { frame: resolve.end, x: 838, y: 127, bend: -0.1 },
    ],
    frame,
  );
  const abs = { position: "absolute" as const };
  const row = { display: "flex", alignItems: "center" };
  return (
    <ProductStage
      scene={scene}
      inline={props.inline}
      zoom={1 + 0.022 * intro - 0.022 * seal}
    >
      <div
        style={{
          ...panel,
          position: "relative",
          width: 880,
          height: 530,
          borderRadius: 38,
          background: dark
            ? "linear-gradient(140deg,#242434,#12121e 76%)"
            : "linear-gradient(125deg,#fff,#faf9ff)",
          transform: `perspective(1400px) rotateX(${7 * (1 - intro)}deg) translateY(${28 * (1 - intro)}px) scale(${0.95 + intro * 0.05})`,
        }}
      >
        <div
          style={{
            ...row,
            ...abs,
            left: 42,
            right: 40,
            top: 0,
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div
            style={{
              ...row,
              height: 111,
              gap: 16,
              fontSize: 32,
              fontWeight: 640,
              minWidth: 0,
              maxWidth: 536,
            }}
          >
            <svg
              viewBox="0 0 40 40"
              width={39}
              height={39}
              aria-hidden="true"
              style={{ flexShrink: 0 }}
            >
              <path
                d="M8 5H31Q37 5 37 12V24Q37 30 30 30H18L8 37V30Q3 30 3 24V12Q3 5 8 5Z"
                fill={accent}
              />
              <path
                d="M12 14H28M12 21H22"
                stroke={dark ? "#19172e" : "white"}
                strokeWidth={3}
                strokeLinecap="round"
              />
            </svg>
            <span style={motionClip}>{project}</span>
          </div>
          <div
            style={{
              position: "relative",
              flexShrink: 0,
              marginTop: 27,
              marginLeft: 20,
              minWidth: 201,
              maxWidth: 420,
              height: 58,
              borderRadius: 30,
              color: seal > 0.5 ? good : color,
              background:
                seal > 0.5
                  ? dark
                    ? "#18382f"
                    : "#d9f9ee"
                  : dark
                    ? "#ffffff0d"
                    : "#eceefa",
              boxShadow: `inset 0 0 0 1px ${edge}`,
              transform: `scale(${1 - 0.058 * Math.sin(seal * Math.PI)})`,
            }}
          >
            {/* Unseen copies of both texts, so the button is as wide as the longer one. */}
            {[action, result].map((text, i) => (
              <div
                key={i}
                aria-hidden="true"
                style={{
                  height: 0,
                  visibility: "hidden",
                  whiteSpace: "nowrap",
                  padding: "0 20px 0 60px",
                  fontWeight: 620,
                  fontSize: 25,
                }}
              >
                {text}
              </div>
            ))}
            <div
              style={{
                ...row,
                ...abs,
                inset: 0,
                padding: "0 14px",
                justifyContent: "center",
                gap: 10,
              }}
            >
              <svg
                width={30}
                height={30}
                viewBox="0 0 32 32"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              >
                <circle
                  cx="16"
                  cy="16"
                  r="13"
                  fill={good}
                  fillOpacity={seal}
                  stroke="currentColor"
                  strokeWidth="2.4"
                />
                <path
                  d="M10 16L14 20L22 12"
                  stroke={
                    seal > 0.5 ? (dark ? "#163729" : "white") : "currentColor"
                  }
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={3}
                  fill="none"
                  style={{
                    transformOrigin: "center",
                    transform: `scale(${1 + 0.16 * Math.sin(tick * Math.PI)})`,
                  }}
                />
              </svg>
              <span
                style={{
                  ...motionClip,
                  fontWeight: 620,
                  fontSize: 25,
                  opacity: Math.abs(1 - 2 * seal),
                }}
              >
                {seal > 0.5 ? result : action}
              </span>
            </div>
          </div>
        </div>
        <div
          style={{
            ...abs,
            top: 109,
            left: 0,
            right: 0,
            height: 1,
            background: edge,
          }}
        />
        <div style={{ ...abs, left: 42, top: 146 }}>
          <Portrait />
        </div>
        <div
          style={{
            ...abs,
            top: 224,
            left: 74,
            width: 2,
            height: 161,
            background: edge,
          }}
        >
          <div
            style={{
              background: `linear-gradient(${accent},#ff8b4e)`,
              width: "100%",
              height: `${post * 100}%`,
            }}
          />
        </div>
        <div style={{ ...abs, top: 145, left: 132, right: 45 }}>
          <div style={{ ...motionClip, fontSize: 27, fontWeight: 660 }}>
            {author}
          </div>
          <div style={{ ...motionClip, fontSize: 31, marginTop: 8 }}>
            {question}
          </div>
          <div
            style={{
              marginTop: 16,
              width: 246,
              height: 118,
              borderRadius: 19,
              position: "relative",
              overflow: "hidden",
              background:
                "radial-gradient(ellipse at 75% 40%,#7051ed,transparent 58%),linear-gradient(125deg,#18162e,#101021 65%,#231a3c)",
              boxShadow: "0 6px 16px #0002",
              transform: `perspective(550px) rotateY(${-14 * (1 - intro)}deg)`,
            }}
          >
            {props.attachment ?? (
              <>
                <div
                  style={{
                    ...abs,
                    left: 132,
                    top: 11,
                    transform: "scale(.30)",
                    transformOrigin: "top left",
                  }}
                >
                  <OrbitKnot turn={20} accent="#7051ed" secondary="#f46730" />
                </div>
                <div
                  style={{
                    ...abs,
                    left: 20,
                    top: 38 + (36 - coverSize) * 0.6,
                    fontSize: coverSize,
                    fontWeight: 700,
                    color: "white",
                    letterSpacing: "-.06em",
                    maxWidth: 112,
                    ...motionClip,
                    textShadow: "0 2px 14px #250f5344",
                  }}
                >
                  {cover}
                </div>
              </>
            )}
          </div>
        </div>
        <div
          style={{
            ...abs,
            top: 399,
            left: 42,
            transform: `scale(${0.93 + 0.07 * intro + 0.07 * Math.sin(post * Math.PI)})`,
          }}
        >
          <Portrait second />
        </div>
        <div
          style={{
            ...abs,
            top: 387,
            height: 90,
            left: 128,
            right: 42,
            background: dark ? "#10101b" : "#fff",
            borderRadius: 24,
            border: `2px solid ${accent}`,
            boxShadow: `0 0 0 5px ${accent}20`,
            opacity: 1 - post,
          }}
        >
          <div
            style={{
              ...abs,
              ...row,
              justifyContent: "center",
              right: 13,
              top: 12,
              width: 60,
              height: 60,
              borderRadius: 17,
              background: accent,
              opacity: 0.36 + 0.64 * motionEase(progress * 3),
            }}
          >
            <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
              <path
                d="M18 29V7M7 18L18 7L29 18"
                fill="none"
                stroke={dark ? "#141425" : "white"}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
        <div
          style={{
            ...abs,
            left: 132,
            top: 388,
            fontSize: 27,
            fontWeight: 660,
            maxWidth: 640,
            ...motionClip,
            opacity: post,
            transform: `translateY(${12 * (1 - post)}px)`,
          }}
        >
          {reviewer}
        </div>
        <div
          style={{
            ...abs,
            left: 155 - 23 * post,
            top: 414 + 13 * post,
            maxWidth: 590 + 105 * post,
            fontSize: 30,
            ...motionClip,
          }}
        >
          {chars.slice(0, Math.floor(progress * chars.length)).join("")}
          <span
            style={{
              display: "inline-block",
              height: "1em",
              width: 3,
              marginLeft: 3,
              verticalAlign: "-.1em",
              background: accent,
              opacity: (1 - post) * (0.68 + 0.32 * Math.cos(frame * 0.27)),
            }}
          />
        </div>
        {showPointer && (
          <ProductPointer
            {...cursor}
            size={38}
            accent={accent}
            opacity={
              motionEase((progress - 0.52) * 3) *
              (1 - motionEase(resolve.progress(frame) * 1.8))
            }
          />
        )}
      </div>
    </ProductStage>
  );
}
