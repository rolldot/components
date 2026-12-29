"use client";

import type { CSSProperties, ReactNode } from "react";
import { useSceneConfig, useSceneFrame } from "@/lib/rolldot/frame-rate";
import { useGlide } from "@/lib/rolldot/glide";
import { useSceneFont } from "@/lib/rolldot/scene-font";
import {
  SCENE_ACCENT,
  SCENE_RADIUS,
  type SceneTheme,
  sceneStyle,
} from "@/lib/rolldot/scene-style";
import { type Timing, useTimeline } from "@/lib/rolldot/timeline";
import { type CrossDissolveId, crossDissolveTimeline } from "./timeline";

/**
 * The plain soft change between two scenes, the way a film dissolve looks.
 * The incoming scene is exposed over the outgoing one, so the frame never
 * falls back to what lies behind it and keeps its light all the way. Half-way
 * both pictures go a little soft, so two sharp texts never sit on each other
 * at full contrast. Both scenes are untouched outside the dissolve.
 */
export interface CrossDissolveProps {
  /** The outgoing scene. Leave it out for the sample. */
  from?: ReactNode;
  /** The incoming scene. */
  to?: ReactNode;
  /** The frame both scenes are equally present, the middle of the dissolve. */
  at?: number;
  /** Frames from the first trace of the new scene to the new scene alone. */
  duration?: number;
  /** How soft both pictures go half-way: blur radius in pixels of a 1080p frame. 0 turns it off. */
  blur?: number;
  /** Extra light half-way, from 0 to 1, for dark scenes whose highlights should hold like on film. 0.15 suits two dark scenes. */
  lift?: number;
  /** Lens breathing: how much the picture grows half-way. 0.01 is one percent. */
  breathe?: number;
  /** Dark or light look of the two sample scenes. Your own scenes are not changed. */
  theme?: SceneTheme;
  /** The accent of the sample scenes. */
  accent?: string;
  /** The typeface of the sample scenes. */
  fontFamily?: string;
  /** Frames at 30 fps before the clock of the dissolve starts, so the whole dissolve happens later. */
  delay?: number;
  /** 2 makes the dissolve come twice as early and run twice as fast. Your own scenes are not sped up. */
  speed?: number;
  /** Moves, trims or stretches single parts: "dissolve". */
  timing?: Timing<CrossDissolveId>;
}

const MAX_BLUR = 24;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

export function CrossDissolve(props: CrossDissolveProps) {
  const {
    from,
    to,
    blur = 4,
    breathe = 0.01,
    // Off by default: on two bright scenes any lift would show as a flash.
    lift = 0,
    theme = "dark",
    accent = SCENE_ACCENT,
    fontFamily = "Instrument Sans",
    delay = 0,
    speed = 1,
  } = props;
  const { width, height, durationInFrames } = useSceneConfig();
  const frame = Math.max(0, useSceneFrame() - delay) * speed;
  const length = Math.max(1, (durationInFrames - delay) * speed);
  const tl = useTimeline(crossDissolveTimeline, props, length, props.timing);
  const glide = useGlide();

  const dissolve = tl.get("dissolve");
  const local = frame - dissolve.start;
  const active = local > 0 && local < dissolve.length;
  const showFrom = local < dissolve.length;
  const showTo = local > 0;

  // 0 is the outgoing scene alone, 1 the incoming one.
  const mix = smooth(clamp01(local / dissolve.length));
  // 0 at both ends of the dissolve, 1 half-way.
  const mid = active ? 4 * mix * (1 - mix) : 0;

  const unit = Math.min(width / 1920, height / 1080);
  // The softness keeps to the middle: the ends of a dissolve stay sharp.
  const radius = Math.min(MAX_BLUR, Math.max(0, blur)) * unit * mid ** 1.5;
  // What is bright in one picture is halved against the dark of the other.
  // Film keeps more of it. The lift gives that light back to dark scenes.
  const gain = clamp01(lift) * mid;
  const grow = 1 + Math.max(0, breathe) * mid;

  // Outside the dissolve a scene carries no transform, opacity or filter, so
  // it is drawn exactly as it would be on its own.
  const layer = (opacity?: number): CSSProperties => ({
    position: "absolute",
    inset: 0,
    transform: active && grow > 1 ? `scale(${grow})${glide(true)}` : undefined,
    opacity,
  });
  const lens = [
    radius > 0 ? `blur(${radius}px)` : "",
    gain > 0 ? `brightness(${1 + gain})` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {showFrom && from !== null && (
        <div key="from" style={layer()}>
          {from !== undefined ? (
            from
          ) : (
            <SampleScene
              kind="list"
              theme={theme}
              accent={accent}
              fontFamily={fontFamily}
            />
          )}
        </div>
      )}
      {/* The outgoing scene stays whole underneath and only the incoming one
          fades, so nothing behind the two ever shows through. */}
      {showTo && to !== null && (
        <div key="to" style={layer(showFrom ? mix : undefined)}>
          {to !== undefined ? (
            to
          ) : (
            <SampleScene
              kind="total"
              theme={theme}
              accent={accent}
              fontFamily={fontFamily}
            />
          )}
        </div>
      )}
      {active && lens !== "" && (from !== null || to !== null) && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backdropFilter: lens,
            WebkitBackdropFilter: lens,
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------ sample scenes */

const INVOICES = [
  ["Design retainer", "Due Friday"],
  ["Hosting, annual", "Due Friday"],
  ["Workshop day", "Due in 9 days"],
  ["Support plan", "Due in 12 days"],
];

/**
 * Two stand-in shots, so the dissolve can be judged before your own scenes
 * are in: a dark window with a list of open invoices on the left, and a
 * bright card on the right that says they are paid.
 */
function SampleScene({
  kind,
  theme,
  accent,
  fontFamily,
}: {
  kind: "list" | "total";
  theme: SceneTheme;
  accent: string;
  fontFamily: string;
}) {
  useSceneFont(fontFamily);
  const { width, height } = useSceneConfig();
  const dark = theme !== "light";
  const list = kind === "list";
  const room = sceneStyle(theme);
  // The card of the second shot takes the surface of the other theme, so the
  // two shots differ in brightness as well as in composition.
  const look = list ? room : sceneStyle(dark ? "light" : "dark");
  const unit = Math.min(width / 1920, height / 1080);
  const font = `${/[,"']/.test(fontFamily) ? fontFamily : JSON.stringify(fontFamily)}, Arial, sans-serif`;
  const surface: CSSProperties = {
    position: "absolute",
    backgroundColor: look.surface.base,
    border: `1px solid ${look.line.strong}`,
    borderRadius: SCENE_RADIUS.window,
    boxShadow: dark
      ? "70px 100px 170px rgba(0,0,0,.85), 16px 26px 44px rgba(0,0,0,.6)"
      : "70px 100px 170px rgba(20,19,18,.3), 16px 26px 44px rgba(20,19,18,.14)",
    boxSizing: "border-box",
    overflow: "hidden",
    color: look.text.main,
  };
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        backgroundColor: room.room,
        // The lamp: a soft pool of light from the upper left.
        backgroundImage: dark
          ? "radial-gradient(75% 85% at 22% 14%, rgba(250,248,243,.1), rgba(250,248,243,.03) 45%, transparent 75%)"
          : "radial-gradient(75% 85% at 22% 14%, rgba(255,255,255,.42), rgba(255,255,255,.12) 45%, transparent 75%)",
        fontFamily: font,
        // Stated here, or the base styles of a project with Tailwind would change it.
        lineHeight: "normal",
        perspective: 2400 * unit,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 0,
          height: 0,
          transform: `scale(${unit}) ${
            list
              ? "translate3d(-150px, 0, 0) rotateX(12deg) rotateY(9deg) rotateZ(0.8deg)"
              : "translate3d(210px, 10px, 0) rotateX(9deg) rotateY(-11deg) rotateZ(-0.7deg)"
          }`,
          transformStyle: "preserve-3d",
        }}
      >
        {list ? (
          <div
            style={{
              ...surface,
              width: 1240,
              height: 800,
              left: -620,
              top: -400,
            }}
          >
            <div
              style={{
                height: 112,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 48px",
                background: look.surface.raised,
                borderBottom: `1px solid ${look.line.fine}`,
                fontSize: 38,
                fontWeight: 600,
                letterSpacing: "-.02em",
              }}
            >
              <div>Invoices</div>
              <div
                style={{
                  fontSize: 26,
                  fontWeight: 500,
                  color: look.text.soft,
                  padding: "10px 24px",
                  borderRadius: SCENE_RADIUS.pill,
                  border: `1px solid ${look.line.strong}`,
                }}
              >
                4 open
              </div>
            </div>
            {INVOICES.map(([name, due], i) => (
              <div
                key={name}
                style={{
                  height: 172,
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 48px",
                  borderTop:
                    i === 0 ? undefined : `1px solid ${look.line.fine}`,
                  fontSize: 44,
                  fontWeight: 600,
                  letterSpacing: "-.025em",
                }}
              >
                <div>{name}</div>
                <div
                  style={{
                    fontSize: 30,
                    fontWeight: 500,
                    letterSpacing: "-.01em",
                    color: look.text.quiet,
                  }}
                >
                  {due}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            style={{
              ...surface,
              width: 900,
              height: 620,
              left: -450,
              top: -310,
              padding: "72px 76px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                width: 132,
                height: 132,
                borderRadius: "50%",
                background: accent,
                color: sceneStyle(theme).onAccent,
                display: "grid",
                placeItems: "center",
              }}
            >
              <svg
                width="70"
                height="70"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 10.5l4 4 8-9" />
              </svg>
            </div>
            <div>
              <div
                style={{
                  fontSize: 150,
                  fontWeight: 600,
                  letterSpacing: "-.05em",
                  lineHeight: 1,
                }}
              >
                All paid
              </div>
              <div
                style={{
                  fontSize: 38,
                  fontWeight: 500,
                  letterSpacing: "-.01em",
                  color: look.text.soft,
                  marginTop: 22,
                }}
              >
                Four invoices settled this week
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
