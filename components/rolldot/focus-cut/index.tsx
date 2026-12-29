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
import { type FocusCutId, focusCutTimeline } from "./timeline";

/**
 * A cut made of focus. The outgoing scene falls out of focus the way a lens
 * loses it, the frame is soft light for a moment, and the incoming scene is
 * pulled into focus. Both scenes are sharp and untouched outside the cut.
 */
export interface FocusCutProps {
  /** The outgoing scene. Leave it out for the sample, pass `null` to lay the cut over your own shots. */
  from?: ReactNode;
  /** The incoming scene. */
  to?: ReactNode;
  /** The frame the scene changes, in the middle of the soft moment. */
  at?: number;
  /** Frames from the first loss of focus to the sharp new scene. */
  duration?: number;
  /** How far out of focus the lens goes: blur radius in pixels of a 1080p frame. */
  blur?: number;
  /** Lens breathing: how much the picture grows while it is out of focus. 0.04 is four percent. */
  breathe?: number;
  /** How much the soft frame dims toward `dimColor`, from 0 to 1. */
  dim?: number;
  /** The colour the soft frame dims toward. Defaults to the room of the theme. */
  dimColor?: string;
  /** How much bright areas glow while they are soft, from 0 to 1. Defaults to 0.4, in the light theme to 0.1. Lower it for bright scenes. */
  bloom?: number;
  /** Look of the sample scenes. It also picks the standard `dimColor` and `bloom`. */
  theme?: SceneTheme;
  /** The accent of the sample scenes. */
  accent?: string;
  /** The typeface of the sample scenes. */
  fontFamily?: string;
  /** Frames at 30 fps before the clock of the cut starts, so the whole cut happens later. */
  delay?: number;
  /** 2 makes the cut come twice as early and run twice as fast. Your own scenes are not sped up. */
  speed?: number;
  /** Moves, trims or stretches single parts: "focus". */
  timing?: Timing<FocusCutId>;
}

const MAX_BLUR = 96;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Losing focus: nothing for a moment, then it goes, and it lands softly. */
const loseFocus = (t: number) => smooth(clamp01(t)) ** 1.35;
/** Finding focus: decisive at first, exact at the end, never past it. */
const findFocus = (t: number) => (1 - clamp01(t) ** 1.2) ** 3;

/**
 * Fine grain for the soft frame. A blur leaves a dark gradient in steps of
 * one grey level, which show as rings. The grain breaks them up.
 */
let grainImage: string | undefined;
function grainTile() {
  if (grainImage !== undefined || typeof document === "undefined")
    return grainImage;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    grainImage = "";
    return grainImage;
  }
  const image = context.createImageData(size, size);
  // Seeded, so every tab of a render draws the same grain.
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const value = seed / 4294967296;
    const tone = value > 0.5 ? 255 : 0;
    image.data[i] = tone;
    image.data[i + 1] = tone;
    image.data[i + 2] = tone;
    image.data[i + 3] = Math.round(Math.abs(value - 0.5) * 510);
  }
  context.putImageData(image, 0, 0);
  grainImage = canvas.toDataURL("image/png");
  return grainImage;
}

export function FocusCut(props: FocusCutProps) {
  const {
    from,
    to,
    blur = 44,
    breathe = 0.04,
    dim = 0.2,
    theme = "dark",
    // A dark frame can take more glow than one that is bright already.
    bloom = theme === "light" ? 0.1 : 0.4,
    accent = SCENE_ACCENT,
    fontFamily = "Instrument Sans",
    delay = 0,
    speed = 1,
  } = props;
  const { width, height, durationInFrames } = useSceneConfig();
  const frame = Math.max(0, useSceneFrame() - delay) * speed;
  const length = Math.max(1, (durationInFrames - delay) * speed);
  const tl = useTimeline(focusCutTimeline, props, length, props.timing);
  const glide = useGlide();

  const focus = tl.get("focus");
  const soften = focus.beat("soften");
  const hold = focus.beat("hold");
  const local = frame - focus.start;
  const pull = Math.max(0.001, focus.length - soften - hold);
  const active = local > 0 && local < focus.length;

  // 0 is sharp, 1 is as soft as the lens gets.
  const soft = !active
    ? 0
    : local < soften
      ? loseFocus(local / Math.max(0.001, soften))
      : local < soften + hold
        ? 1
        : findFocus((local - soften - hold) / pull);

  // The scenes change hands inside the hold, while both are only light.
  const hand =
    hold > 0 ? clamp01((local - soften) / hold) : local < soften ? 0 : 1;
  const mix = smooth(hand);
  const showFrom = hand < 1;
  const showTo = hand > 0;

  const unit = Math.min(width / 1920, height / 1080);
  const radius = Math.min(MAX_BLUR, Math.max(0, blur)) * unit * soft;
  const lift = clamp01(bloom) * soft;
  const veil = clamp01(dim) * soft ** 1.5;
  const style = sceneStyle(theme);
  const dimColor = props.dimColor ?? style.room;
  const tile = active && radius > 0 ? grainTile() : undefined;
  // Drawn above and part of the address: there is no file a render could miss.
  const grain = tile && `url(${tile})`;
  const grow = 1 + Math.max(0, breathe) * soft;

  // One lens move: the picture grows as focus leaves the old scene and
  // settles back to its own size as the new scene comes sharp. Both scenes
  // carry the same scale while they change hands, and neither is ever
  // smaller than the frame.
  // Outside the cut a scene carries no transform at all, so it is drawn
  // exactly as it would be on its own.
  const layer = (scale: number, opacity?: number): CSSProperties => ({
    position: "absolute",
    inset: 0,
    transform: active ? `scale(${scale})${glide(true)}` : undefined,
    opacity,
  });
  // A blur spreads a highlight thin. The lift gives it its light back, so
  // what is bright glows instead of sinking into the grey around it.
  const lens =
    lift > 0
      ? `blur(${radius}px) brightness(${1 + lift * 0.9}) saturate(${1 + lift * 0.3})`
      : `blur(${radius}px)`;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
      }}
    >
      {showFrom && from !== null && (
        <div key="from" style={layer(grow)}>
          {from !== undefined ? (
            from
          ) : (
            <SampleScene
              kind="draft"
              theme={theme}
              accent={accent}
              fontFamily={fontFamily}
            />
          )}
        </div>
      )}
      {showTo && to !== null && (
        <div key="to" style={layer(grow, showFrom ? mix : undefined)}>
          {to !== undefined ? (
            to
          ) : (
            <SampleScene
              kind="published"
              theme={theme}
              accent={accent}
              fontFamily={fontFamily}
            />
          )}
        </div>
      )}
      {active && radius > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backdropFilter: lens,
            WebkitBackdropFilter: lens,
          }}
        />
      )}
      {active && veil > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: dimColor,
            opacity: veil,
          }}
        />
      )}
      {grain && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: grain,
            opacity: 0.014 * soft,
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------ sample scenes */

/**
 * Two stand-in shots, so the cut can be judged before your own scenes are in:
 * release notes waiting in a window, and the card that says they are out.
 * Both lie in the room of the shared scene style, lit from the upper left.
 */
function SampleScene({
  kind,
  theme,
  accent,
  fontFamily,
}: {
  kind: "draft" | "published";
  theme: SceneTheme;
  accent: string;
  fontFamily: string;
}) {
  useSceneFont(fontFamily);
  const { width, height } = useSceneConfig();
  const look = sceneStyle(theme);
  const dark = theme !== "light";
  const unit = Math.min(width / 1920, height / 1080);
  const font = `${/[,"']/.test(fontFamily) ? fontFamily : JSON.stringify(fontFamily)}, Arial, sans-serif`;
  const draft = kind === "draft";
  // The lamp: a soft pool of light in the room and a falloff across the surface.
  const roomLight = dark
    ? "radial-gradient(75% 85% at 22% 14%, rgba(250,248,243,.1), rgba(250,248,243,.03) 45%, transparent 75%)"
    : "radial-gradient(75% 85% at 22% 14%, rgba(255,255,255,.42), rgba(255,255,255,.12) 45%, transparent 75%)";
  const surfaceLight = dark
    ? "linear-gradient(140deg, rgba(250,248,243,.055), transparent 58%)"
    : "linear-gradient(140deg, transparent 42%, rgba(20,19,18,.05))";
  const surface: CSSProperties = {
    position: "absolute",
    backgroundColor: look.surface.base,
    backgroundImage: surfaceLight,
    border: `1px solid ${look.line.strong}`,
    borderRadius: SCENE_RADIUS.window,
    boxShadow: dark
      ? "70px 100px 170px rgba(0,0,0,.85), 16px 26px 44px rgba(0,0,0,.6)"
      : "70px 100px 170px rgba(20,19,18,.3), 16px 26px 44px rgba(20,19,18,.14)",
    boxSizing: "border-box",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
  };
  const bar = (share: number, top: number): CSSProperties => ({
    height: 18,
    width: `${share * 100}%`,
    marginTop: top,
    borderRadius: SCENE_RADIUS.small,
    background: look.line.strong,
  });
  const quietPill: CSSProperties = {
    fontSize: 24,
    fontWeight: 500,
    color: look.text.soft,
    padding: "9px 22px",
    borderRadius: SCENE_RADIUS.pill,
    border: `1px solid ${look.line.strong}`,
  };
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        backgroundColor: look.room,
        backgroundImage: roomLight,
        color: look.text.main,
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
            draft
              ? "rotateX(14deg) rotateY(-5deg) rotateZ(-0.6deg)"
              : "translate3d(-30px, 6px, 0) rotateX(11deg) rotateY(8deg) rotateZ(0.7deg)"
          }`,
          transformStyle: "preserve-3d",
        }}
      >
        {draft ? (
          <div
            style={{
              ...surface,
              width: 1460,
              height: 830,
              left: -730,
              top: -415,
            }}
          >
            <div
              style={{
                height: 92,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 40px",
                background: look.surface.raised,
                borderBottom: `1px solid ${look.line.fine}`,
              }}
            >
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 600,
                  letterSpacing: "-.02em",
                }}
              >
                Release notes
              </div>
              <div style={quietPill}>Draft</div>
            </div>
            <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
              <div
                style={{
                  width: 330,
                  flexShrink: 0,
                  padding: "28px 22px",
                  boxSizing: "border-box",
                  background: look.surface.sunken,
                  borderRight: `1px solid ${look.line.fine}`,
                }}
              >
                {[
                  "Version 2.4",
                  "Version 2.3",
                  "Version 2.2",
                  "Version 2.1",
                ].map((name, i) => (
                  <div
                    key={name}
                    style={{
                      padding: "18px 20px",
                      marginBottom: 8,
                      borderRadius: SCENE_RADIUS.small,
                      background: i === 0 ? look.surface.raised : undefined,
                      border: `1px solid ${i === 0 ? look.line.fine : "transparent"}`,
                      fontSize: 27,
                      fontWeight: i === 0 ? 600 : 500,
                      letterSpacing: "-.01em",
                      color: i === 0 ? look.text.main : look.text.quiet,
                    }}
                  >
                    {name}
                  </div>
                ))}
              </div>
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  flexDirection: "column",
                  padding: "48px 52px 40px",
                }}
              >
                <div
                  style={{
                    fontSize: 68,
                    fontWeight: 600,
                    letterSpacing: "-.04em",
                    lineHeight: 1.05,
                  }}
                >
                  Faster exports
                </div>
                <div
                  style={{
                    fontSize: 30,
                    fontWeight: 500,
                    letterSpacing: "-.01em",
                    color: look.text.soft,
                    marginTop: 18,
                  }}
                >
                  Large files now finish in half the time.
                </div>
                <div style={bar(0.94, 46)} />
                <div style={bar(0.82, 24)} />
                <div style={bar(0.88, 24)} />
                <div style={bar(0.46, 24)} />
                <div
                  style={{
                    marginTop: "auto",
                    paddingTop: 30,
                    borderTop: `1px solid ${look.line.fine}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div
                    style={{
                      fontSize: 26,
                      fontWeight: 500,
                      color: look.text.quiet,
                    }}
                  >
                    Edited 2 min ago
                  </div>
                  <div
                    style={{
                      fontSize: 30,
                      fontWeight: 600,
                      letterSpacing: "-.01em",
                      padding: "20px 46px",
                      borderRadius: SCENE_RADIUS.pill,
                      background: accent,
                      color: look.onAccent,
                    }}
                  >
                    Publish
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              ...surface,
              width: 1180,
              height: 740,
              left: -590,
              top: -370,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 44,
                padding: "64px 64px 56px",
              }}
            >
              <div
                style={{
                  width: 176,
                  height: 176,
                  flexShrink: 0,
                  borderRadius: "50%",
                  background: accent,
                  color: look.onAccent,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <svg
                  width="92"
                  height="92"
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
                    fontSize: 96,
                    fontWeight: 600,
                    letterSpacing: "-.045em",
                    lineHeight: 1,
                  }}
                >
                  Published
                </div>
                <div
                  style={{
                    fontSize: 34,
                    fontWeight: 500,
                    color: look.text.soft,
                    marginTop: 16,
                    letterSpacing: "-.01em",
                  }}
                >
                  Version 2.4 is live for everyone
                </div>
              </div>
            </div>
            <div
              style={{
                flex: 1,
                background: look.surface.raised,
                borderTop: `1px solid ${look.line.fine}`,
                padding: "10px 64px",
              }}
            >
              {[
                ["Changelog", "Updated"],
                ["Email to subscribers", "Sent"],
                ["Status page", "Live"],
              ].map(([name, state], i) => (
                <div
                  key={name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "30px 0",
                    borderTop:
                      i === 0 ? undefined : `1px solid ${look.line.fine}`,
                    fontSize: 32,
                    fontWeight: 500,
                    letterSpacing: "-.01em",
                  }}
                >
                  <div>{name}</div>
                  <div style={quietPill}>{state}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
