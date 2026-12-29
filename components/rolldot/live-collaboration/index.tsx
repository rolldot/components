"use client";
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
import {
  type LiveCollaborationId,
  liveCollaborationTimeline,
} from "./timeline";

export interface LiveCollaborationProps extends ProductMotionProps {
  /** Project name in the top bar of the editor. */
  project?: string;
  /** Large title on the poster. Longer text gets a smaller font. */
  headline?: string;
  /** Small line under the poster title. */
  caption?: string;
  /** Name on the cursor that moves the title. Its first letter fills the first avatar. */
  editor?: string;
  /** Name on the cursor that places the artwork. Its first letter fills the second avatar. */
  designer?: string;
  /** Color of the second person (cursor, avatar, outline) and second color of the artwork. */
  secondary?: string;
  /** Shows the pink alignment lines while the title and the artwork snap into place. */
  showGuides?: boolean;
  /** Draws only the 1040 x 590 pixel editor, without the full-frame background. */
  inline?: boolean;
  /** Moves, trims or stretches single parts: "enter", "type", "art", "snap", "release". */
  timing?: Timing<LiveCollaborationId>;
}

function Bounds({ color, opacity }: { color: string; opacity: number }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        border: `2px solid ${color}`,
        opacity,
      }}
    >
      {["0%", "100%"].flatMap((left) =>
        ["0%", "100%"].map((top) => (
          <div
            key={left + top}
            style={{
              position: "absolute",
              left,
              top,
              width: 12,
              height: 12,
              background: "#fff",
              border: `2px solid ${color}`,
              borderRadius: 2,
              transform: "translate(-50%,-50%)",
            }}
          />
        )),
      )}
    </div>
  );
}

export function LiveCollaboration(props: LiveCollaborationProps) {
  const {
    project = "Launch kit",
    headline = "Orbit",
    caption = "Design in motion",
    editor = "Maya",
    designer = "Leo",
    secondary = "#f46730",
    accent = "#7051ed",
    showGuides = true,
  } = props;
  const scene = useProductMotion({
    ...props,
    accent,
    theme: props.theme ?? "light",
  });
  const { frame, length, dark, panel, muted, edge } = scene;
  const tl = useTimeline(
    liveCollaborationTimeline,
    props,
    length,
    props.timing,
  );
  const at = (id: LiveCollaborationId) => tl.get(id).progress(frame);
  const enter = at("enter"),
    type = at("type"),
    art = at("art"),
    snap = at("snap"),
    release = at("release");
  const intro = motionEase(enter * 1.22),
    out = motionEase(release * 1.28);
  const artScale = 0.7 + 0.3 * motionSpring(art * 0.79 + snap * 0.21);
  // Grab the lower edge so the name tag clears the poster caption.
  const grabOffset = 66;
  const first = samplePointer(
    [
      { frame: 0, x: 116, y: 437 },
      { frame: 26, x: 347, y: 278 + grabOffset, click: true, bend: -0.19 },
      { frame: 59, x: 290, y: 348 + grabOffset, bend: 0.18 },
      { frame: 66, x: 290, y: 348 + grabOffset },
      { frame: 90, x: 284, y: 396, bend: 0.25 },
      { frame: 114, x: 284, y: 396 },
      { frame: 150, x: 101, y: 394, bend: 0 },
    ],
    enter * 26 + type * 33 + art * 31 + snap * 24 + release * 36,
  );
  const second = samplePointer(
    [
      { frame: 0, x: 865, y: 177 },
      { frame: 35, x: 796, y: 245, bend: 0.18 },
      { frame: 59, x: 658, y: 383, click: true, bend: 0.09 },
      { frame: 90, x: 743, y: 345, bend: -0.17 },
      { frame: 114, x: 743, y: 345 },
      { frame: 150, x: 872, y: 376, bend: -0.17 },
    ],
    enter * 26 + type * 33 + art * 31 + snap * 24 + release * 36,
  );
  const x = type === 1 ? 290 : enter === 1 ? first.x : 347;
  const y = type === 1 ? 348 : enter === 1 ? first.y - grabOffset : 278;
  const artX = art === 1 ? 743 : type === 1 ? second.x : 658;
  const artY = art === 1 ? 345 : type === 1 ? second.y : 383;
  const align = motionEase((type - 0.62) * 2.65) * (1 - out);
  const line = motionEase((art - 0.62) * 2.65) * (1 - out);
  const names = [editor, designer];
  return (
    <ProductStage
      scene={scene}
      inline={props.inline}
      zoom={1 + 0.044 * motionEase(type + art) - 0.044 * out}
    >
      <div
        style={{
          ...panel,
          width: 1040,
          height: 590,
          position: "relative",
          borderRadius: 34,
          overflow: "hidden",
          transform: `perspective(1550px) rotateX(${(1 - intro) * 6}deg) translateY(${(1 - intro) * 32}px) scale(${0.946 + 0.054 * intro})`,
        }}
      >
        <div
          style={{
            height: 76,
            padding: "0 31px",
            display: "flex",
            alignItems: "center",
            gap: 18,
            borderBottom: `1px solid ${edge}`,
          }}
        >
          <svg viewBox="0 0 36 36" width={36} height={36} aria-hidden="true">
            <path
              d="M30.67 15.07A13 13 0 1 1 20.93 5.33"
              stroke={accent}
              strokeWidth={3.2}
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={27.19} cy={8.81} r={3.3} fill={accent} />
          </svg>
          <span
            style={{
              ...motionClip,
              maxWidth: 560,
              fontWeight: 650,
              fontSize: 28,
            }}
          >
            {project}
          </span>
          <span
            style={{
              marginLeft: "auto",
              fontSize: 20,
              color: muted,
              display: "flex",
              alignItems: "center",
              gap: 9,
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 10,
                background: "#0dba81",
                boxShadow: "0 0 0 5px #0dba8119",
              }}
            />
            2 online
          </span>
          <div style={{ display: "flex", marginLeft: 7 }}>
            {names.map((name, i) => (
              <div
                key={i}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: "50%",
                  fontSize: 22,
                  fontWeight: 650,
                  marginLeft: -6,
                  display: "grid",
                  placeItems: "center",
                  background: i ? secondary : accent,
                  color: "#fff",
                  border: `3px solid ${dark ? "#232535" : "#fff"}`,
                }}
              >
                {Array.from(name)[0]?.toUpperCase()}
              </div>
            ))}
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            inset: "76px 0 0",
            backgroundColor: dark ? "#13151e" : "#edf0f7",
            backgroundImage: `radial-gradient(${dark ? "#ffffff27" : "#28385c26"} 1.4px, transparent 1.6px)`,
            backgroundSize: "19px 19px",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 126,
            top: 136,
            width: 788,
            height: 388,
            overflow: "hidden",
            background: `radial-gradient(ellipse at 75% 40%,${accent},transparent 58%),linear-gradient(125deg,#18162e,#101021 65%,#231a3c)`,
            color: "white",
            boxShadow: "0 17px 30px -8px #11102850,0 2px 6px #16162225",
          }}
        >
          {Array.from({ length: 10 }, (_, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                width: 680 + i * 23,
                height: 680 + i * 23,
                border: "1px solid #fff1",
                borderRadius: "50%",
                left: 284 - i * 23,
                top: -131 - i * 11,
              }}
            />
          ))}
          <div
            style={{
              position: "absolute",
              top: 30,
              left: 44,
              display: "flex",
              gap: 8,
            }}
          >
            {[accent, secondary, "white"].map((c, i) => (
              <div
                key={i}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 18,
                  background: c,
                }}
              />
            ))}
          </div>
          <div
            style={{
              position: "absolute",
              bottom: 30,
              left: 44,
              display: "flex",
              gap: 4,
            }}
          >
            {Array.from({ length: 20 }, (_, i) => (
              <span
                key={i}
                style={{
                  width: i % 4 === 0 ? 5 : 1.5,
                  height: 18,
                  background: "white",
                  opacity: 0.78,
                }}
              />
            ))}
          </div>
        </div>
        {showGuides && (
          <>
            <div
              style={{
                position: "absolute",
                left: 70,
                top: 330,
                width: 900,
                height: 1.5,
                background: "#ec4c99",
                opacity: align * 0.8,
              }}
            />
            <div
              style={{
                position: "absolute",
                top: 98,
                left: 694,
                height: 464,
                width: 1.5,
                background: "#ec4c99",
                opacity: line * 0.8,
              }}
            />
          </>
        )}
        <div
          style={{
            position: "absolute",
            left: x - 131,
            top: y - 107,
            width: 310,
            height: 178,
            color: "#fff",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "0 12px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              ...motionClip,
              fontSize: Math.min(123, 482 / Math.max(1, headline.length)),
              fontWeight: 650,
              lineHeight: 1.06,
              letterSpacing: "-.075em",
            }}
          >
            {headline}
          </div>
          <div
            style={{
              ...motionClip,
              fontSize: 26,
              marginTop: 4,
              marginLeft: 5,
              letterSpacing: "-.02em",
              color: "#e6dffb",
            }}
          >
            {caption}
          </div>
          <Bounds
            color={accent}
            opacity={motionEase(type * 6) * (1 - motionEase(art * 2))}
          />
        </div>
        <div
          style={{
            position: "absolute",
            left: artX - 207,
            top: artY - 173,
            width: 316,
            height: 316,
            transform: `scale(${artScale})`,
          }}
        >
          <OrbitKnot
            accent={accent}
            secondary={secondary}
            turn={-25 + 45 * motionEase(art)}
          />
          <Bounds color={secondary} opacity={motionEase(art * 6) * (1 - out)} />
        </div>
        <ProductPointer
          {...first}
          color={accent}
          accent={accent}
          label={editor}
          size={45}
          opacity={motionEase(enter * 3)}
        />
        <ProductPointer
          {...second}
          color={secondary}
          accent={secondary}
          label={designer}
          size={45}
          opacity={motionEase(enter * 3)}
        />
      </div>
    </ProductStage>
  );
}
