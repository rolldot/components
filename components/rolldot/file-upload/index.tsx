"use client";
import type { ReactNode } from "react";
import {
  motionClip,
  motionEase,
  motionSpring,
  type ProductMotionProps,
  ProductPointer,
  ProductStage,
  useProductMotion,
} from "@/lib/rolldot/product-motion";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type FileUploadId, fileUploadTimeline } from "./timeline";

export interface FileUploadProps extends ProductMotionProps {
  /** Folder name at the top of the card. */
  folder?: string;
  /** Name of the dropped file. */
  fileName?: string;
  /** File size as text, for example "2 MB". */
  fileSize?: string;
  /** Text in the empty drop area. */
  prompt?: string;
  /** Label above the progress bar while uploading. */
  pending?: string;
  /** Label next to the check mark when the upload is done. */
  result?: string;
  /** Shows or hides the animated mouse pointer. */
  showPointer?: boolean;
  /** Your preview picture of the file, in a 280 by 210 pixel frame, instead of the sunset drawing. */
  thumbnail?: ReactNode;
  /** Draws only the card, without backdrop or fit to the frame, so it can sit inside your own layout. */
  inline?: boolean;
  /** Moves, trims or stretches single parts: "enter", "drag", "drop", "upload", "done". */
  timing?: Timing<FileUploadId>;
}

function Sunset() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background:
          "radial-gradient(ellipse at 63% 62%,#ffe297,transparent 56%),linear-gradient(180deg,#6058be,#f68d8f 44%,#ffb490 60%,#7d64bb)",
      }}
    >
      <svg viewBox="0 0 280 210" width="100%" height="100%" aria-hidden="true">
        <circle cx="174" cy="93" r="44" fill="#ffffec22" />
        <circle cx="174" cy="93" r="32" fill="#fff3c1" />
        <path
          fill="#cb657e"
          d="M0 81L28 75 82 106 120 86 166 122 210 96 242 100 280 74V136H0Z"
        />
        <path
          fill="#8d5083"
          d="M0 70L50 81 66 99 104 111 149 130 183 122 250 88 280 91V138H0Z"
        />
        <path
          fill="#573e83"
          d="M0 97L70 108 112 131 149 136 208 128 260 107 280 102V140H0Z"
        />
        <path fill="#ffb57e" d="M0 139H280V210H0Z" opacity=".4" />
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            d={`M${173 - 22 * Math.sin(2 * i) - i * 1.3} ${141 + i * 3.7}h${19 + 13 * Math.cos(i)}`}
            stroke="#ffe0a2"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        ))}
        <path
          fill="#382767"
          d="M0 105Q33 135 84 139L114 146 0 151ZM280 110L222 137 192 144 280 151Z"
        />
        <path
          fill="#24194f"
          d="M0 132L31 144 48 165 83 178 98 194 171 210H0ZM280 130L247 160 219 166 196 186 134 210H280Z"
        />
        <path
          d="M62 50q8 0 10 5q2-6 10-7m8 16q5-1 7 3q2-4 6-4"
          stroke="#382767"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function FileUpload(props: FileUploadProps) {
  const {
    folder = "Campaign assets",
    fileName = "Afterglow.png",
    fileSize = "8.4 MB",
    prompt = "Drop a file here",
    pending = "Uploading",
    result = "Uploaded",
    showPointer = true,
    thumbnail,
    inline = false,
  } = props;
  const scene = useProductMotion({
    ...props,
    theme: props.theme ?? "light",
    accent: props.accent ?? "#5879f4",
  });
  const { frame, accent, muted, dark, edge } = scene;
  const tl = useTimeline(fileUploadTimeline, props, scene.length, props.timing);
  const phase = (id: FileUploadId) => tl.get(id).progress(frame);
  const enter = motionEase(phase("enter"));
  const drag = motionEase(phase("drag"));
  const drop = phase("drop");
  const snap = motionEase(drop * 1.4);
  const place = motionEase((drop - 0.16) / 0.84);
  const lift = motionEase(phase("drag") * 3);
  const active = motionEase((drag - 0.2) * 2) * (1 - snap);
  const transfer = phase("upload");
  const progress = transfer * 0.45 + motionEase(transfer) * 0.55;
  const done = motionEase(phase("done") * 1.9);
  const check = motionSpring(phase("done") * 1.7);
  const cushion = Math.sin(Math.PI * motionEase(drop * 2));
  const x = 827 - 407 * drag;
  const y = 144 + 84 * drag - 57 * Math.sin(Math.PI * drag);
  const leave = motionEase(drop);
  const good = dark ? "#50dcb5" : "#008662";
  const row = { display: "flex", alignItems: "center" };
  const center = { ...row, justifyContent: "center" };
  return (
    <ProductStage scene={scene} inline={inline}>
      <div
        style={{
          ...scene.panel,
          position: "relative",
          width: 840,
          height: 460,
          borderRadius: 38,
          transform: `translateY(${22 * (1 - enter)}px) scale(${0.95 + 0.05 * enter - 0.012 * cushion})`,
        }}
      >
        <div style={{ ...row, height: 106, padding: "0 43px", gap: 17 }}>
          <svg
            width="40"
            height="40"
            viewBox="0 0 40 40"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M3 11q0-4 4-4h8l5 5h13q4 0 4 4v13q0 4-4 4H7q-4 0-4-4Z"
              fill={accent}
              fillOpacity=".15"
              stroke={accent}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path d="M4 17h32" stroke={accent} strokeWidth="2.6" />
          </svg>
          <span
            style={{ ...motionClip, fontSize: 32, fontWeight: 650, flex: 1 }}
          >
            {folder}
          </span>
          <div style={{ ...row, gap: 6 }}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  width: 6,
                  height: 6,
                  background: muted,
                  borderRadius: 8,
                }}
              />
            ))}
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            inset: "106px 34px 34px",
            borderRadius: 26,
            background: dark ? "#090c174d" : "#e7ebf870",
            border: `2px ${snap > 0.5 ? "solid" : "dashed"} ${active > 0.2 ? accent : edge}`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 24,
              background: accent,
              opacity: 0.08 * active,
            }}
          />
        </div>
        <div
          style={{
            position: "absolute",
            top: 156,
            left: 322,
            width: 196,
            height: 140,
            opacity: 1 - snap,
            transform: `scale(${1 + 0.09 * active - 0.12 * cushion})`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: "17px 0 0",
              background: accent,
              borderRadius: 16,
              boxShadow: "0 14px 26px -10px #172e734d",
            }}
          >
            <div
              style={{
                background: accent,
                width: 84,
                height: 29,
                borderRadius: "15px 20px 0 0",
                position: "absolute",
                top: -15,
              }}
            />
            {[0, 1].map((i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  inset: "3px 14px 20px",
                  borderRadius: 10,
                  background: i ? "white" : "#d8e6ff",
                  boxShadow: "0 1px 5px #172e732b",
                  transform: `translateY(${i * 8 - active * 12}px) rotate(${(i ? 1 : -1) * (3 + 5 * active)}deg)`,
                }}
              />
            ))}
            <div
              style={{
                ...center,
                position: "absolute",
                inset: "24px -4px 0",
                borderRadius: 16,
                backgroundColor: accent,
                backgroundImage: "linear-gradient(155deg,#ffffff88,#ffffff10)",
                boxShadow: "inset 0 1px 1px #ffffffbb,0 -1px 8px #132f7030",
                transformOrigin: "bottom",
                transform: `perspective(400px) rotateX(${-14 - 20 * active}deg)`,
              }}
            >
              <svg
                width={50}
                height={50}
                viewBox="0 0 50 50"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M25 42V8M10 23L25 8L40 23"
                  stroke="white"
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>
        <div
          style={{
            ...motionClip,
            position: "absolute",
            left: 55,
            right: 55,
            top: 333,
            fontSize: 33,
            fontWeight: 620,
            textAlign: "center",
            opacity: 1 - snap,
          }}
        >
          {prompt}
        </div>
        <div
          style={{
            position: "absolute",
            width: 280,
            height: 210,
            left: x - 140 - 210 * place,
            top: y - 105 + 37 * place,
            zIndex: 2,
            opacity: lift,
            transform: `rotate(${(10 - 16 * drag) * (1 - place)}deg) scale(${0.58 + 0.42 * place - 0.1 * cushion})`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: -6,
              background: dark ? "#313c58" : "#fff",
              borderRadius: 25,
              transform: `rotate(${-9 * (1 - place)}deg)`,
              boxShadow: "0 12px 26px -8px #1326534a",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              overflow: "hidden",
              borderRadius: 20,
              boxShadow: "0 0 0 5px white,0 6px 24px #152b6438",
            }}
          >
            {thumbnail ?? <Sunset />}
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 396,
            width: 369,
            top: 181,
            opacity: place,
            transform: `translateX(${28 * (1 - place)}px)`,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <div style={{ ...motionClip, fontSize: 38, fontWeight: 650 }}>
            {fileName}
          </div>
          <div
            style={{ ...motionClip, fontSize: 24, color: muted, marginTop: 8 }}
          >
            {fileSize}
          </div>
          <div style={{ position: "relative", marginTop: 32 }}>
            <div
              style={{
                opacity: 1 - motionEase(done * 2),
                transform: `translateY(${done * -12}px)`,
              }}
            >
              <div style={{ ...row, fontSize: 24, gap: 12, fontWeight: 600 }}>
                <div style={{ ...motionClip, flex: 1 }}>{pending}</div>
                {Math.floor(progress * 100)}%
              </div>
              <div
                style={{
                  marginTop: 14,
                  background: edge,
                  height: 12,
                  borderRadius: 14,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${progress * 100}%`,
                    height: "100%",
                    borderRadius: 14,
                    backgroundColor: accent,
                    backgroundImage:
                      "linear-gradient(90deg,transparent,#ffffff44)",
                  }}
                />
              </div>
            </div>
            <div
              style={{
                ...row,
                gap: 12,
                position: "absolute",
                inset: 0,
                opacity: motionEase(done * 2 - 1),
                color: good,
                transform: `translateY(${(1 - done) * 12}px)`,
              }}
            >
              <svg
                width="42"
                height="42"
                viewBox="0 0 42 42"
                style={{ flexShrink: 0, transform: `scale(${check})` }}
                aria-hidden="true"
              >
                <circle cx="21" cy="21" r="21" fill="currentColor" />
                <path
                  d="M11 21L18 28L31 14"
                  stroke={dark ? "#10382f" : "white"}
                  strokeWidth={4}
                  fill="none"
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={1 - done}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span style={{ ...motionClip, fontSize: 28, fontWeight: 640 }}>
                {result}
              </span>
            </div>
          </div>
        </div>
        {showPointer && (
          <ProductPointer
            x={x + 48 + 225 * leave}
            y={y + 25 + 125 * leave}
            age={frame - tl.get("drop").start}
            accent={accent}
            opacity={lift * (1 - motionEase((drop - 0.32) * 1.8))}
            size={56}
            color={dark ? "#fff" : "#111322"}
          />
        )}
      </div>
    </ProductStage>
  );
}
