import type { CSSProperties } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  ProductPointer,
  ProductStage,
  samplePointer,
  type useProductMotion,
} from "@/lib/rolldot/product-motion";
import type { ResolvedElement } from "@/lib/rolldot/timeline";
import { textUnits } from "./timeline";

/** Dark and light: the room behind the bar. */
export const ROOM = [
  "radial-gradient(ellipse 90% 110% at 50% 0%, #3f3f3e, #222222 46%, #101010)",
  "radial-gradient(ellipse 90% 110% at 50% 0%, #fbfbfa, #dcdbd9 48%, #b3b2b0)",
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function Loupe({
  scene,
  labels,
  initial,
  selected,
  slide,
  fade,
  pointer,
}: {
  scene: ReturnType<typeof useProductMotion>;
  labels: string[];
  initial: number;
  selected: number;
  slide: ResolvedElement;
  fade: ResolvedElement;
  pointer: boolean;
}) {
  const { frame, dark, color, accent } = scene;
  const tall = scene.width < scene.height * 1.2;
  const high = tall ? 210 : 150;
  const size = tall ? 70 : 60;
  const count = labels.length;
  const longest = Math.max(...labels.map(textUnits));
  /** How much bigger the glass shows what lies under it. Long texts leave it less room. */
  const power = Math.max(1.16, Math.min(1.5 - longest * 0.05, 1.36));
  const seg = Math.max(
    high * 1.2,
    longest * size * power * 0.93 + (tall ? 36 : 54),
  );
  const track = seg * count;
  const distance = selected - initial;
  const ahead = distance < 0 ? -1 : 1;

  const travel = (at: number) => motionEase(slide.progress(at));
  const position = initial + distance * travel(frame);
  const pace = Math.abs(distance * (travel(frame + 0.5) - travel(frame - 0.5)));
  // The glass runs ahead and the camera catches up with it.
  let follow = 0;
  for (let i = 0; i < 12; i++) follow += travel(frame + 1 - i) / 12;
  const back = motionEase((frame - slide.end - 4) / 27);

  // First both the glass and its goal are in the picture, then only the glass, and in the end the whole switch.
  const whole =
    track / Math.min(0.92, (tall ? 0.8 : 0.71) + (track / high) * 0.024);
  const deep = high * 2.1;
  const unit = Math.min(scene.width / whole, (scene.height * 0.7) / deep);
  const push = 1.07 - 0.07 * motionEase(frame / Math.max(1, slide.start));
  const start =
    Math.min(whole, Math.max(2.25, Math.abs(distance) + 1.7) * seg) * push;
  const close = Math.min(whole, 2 * seg) ** follow * start ** (1 - follow);
  const view = close ** (1 - back) * whole ** back;
  const zoom = Math.min(
    whole / view,
    Math.max(1, scene.height / (unit * high * 1.5)),
  );
  const middle = mix(
    mix(initial + distance * 0.42, selected, follow),
    (count - 1) / 2,
    back,
  );
  const yaw = ahead * mix(mix(19, -15, follow), 4, back);
  const pitch = mix(15, 8, back);
  const at = (index: number) => (index + 0.5) * seg;

  // The glass stretches by a transform, which moves in fractions of a pixel, and its ends stay round.
  const [wide, tallness] = [seg * 1.02, high + 30];
  const pull = 1 + Math.min(0.41, pace * 2.25);
  const flat = 1 - Math.min(0.1, pace * 0.5);
  const round = tallness / 2;
  const glass: CSSProperties = {
    position: "absolute",
    left: -wide / 2,
    top: -tallness / 2,
    width: wide,
    height: tallness,
    borderRadius: `${(round * flat) / pull}px / ${round}px`,
  };
  const landed = motionClamp((frame - slide.end) / 14);
  const flash = frame >= slide.end ? (1 - landed) ** 2 : 0;

  const ticks = Array.from({ length: count * 8 + 1 }, (_, i) => {
    const x = (i * seg) / 8;
    return i % 8 ? `M${x} 0v${i % 4 ? 9 : 15}` : `M${x} 0v22`;
  }).join("");
  /** What is printed on the floor of the groove, once as it is and once under the glass. */
  const print = (lens: boolean) => (
    <>
      <svg
        aria-hidden="true"
        width={track}
        height={high}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          opacity: lens ? 0.5 : 0.24,
        }}
      >
        <path d={ticks} transform="translate(0 7)" />
        <path d={ticks} transform={`translate(0 ${high - 7}) scale(1 -1)`} />
      </svg>
      {labels.map((label, i) => {
        // Away from the glass the lens of the camera is out of focus.
        const off = Math.max(0, Math.abs(i - middle) - 0.75);
        const blur = lens ? 0 : Math.min(4, off * 4.5) * (1 - back);
        return (
          <span
            key={i}
            style={{
              ...motionClip,
              position: "absolute",
              left: i * seg,
              top: 0,
              boxSizing: "border-box",
              width: seg,
              padding: "0 10px",
              textAlign: "center",
              lineHeight: `${high}px`,
              fontSize: size,
              fontWeight: lens ? 600 : 550,
              opacity: lens ? 1 : 0.5,
              filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
            }}
          >
            {label}
          </span>
        );
      })}
    </>
  );

  const goal = { x: at(selected) + seg * 0.2, y: high * 0.16 };
  const tip = samplePointer(
    [
      {
        frame: slide.start - 27,
        x: goal.x - ahead * seg * 0.55,
        y: goal.y + high * 1.5,
      },
      { frame: slide.start - 3, ...goal, bend: ahead * 0.13 },
      { frame: slide.start, ...goal, click: true },
    ],
    frame,
  );
  const seen =
    motionEase((frame - slide.start + 27) / 7) *
    (1 - motionEase(fade.progress(frame)));
  const fill: CSSProperties = { position: "absolute", inset: 0 };

  return (
    <ProductStage
      scene={scene}
      zoom={zoom}
      designWidth={whole}
      designHeight={deep / 0.7}
    >
      <div
        style={{
          position: "relative",
          width: whole,
          height: deep,
          perspective: (whole / zoom) * 1.5,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transformStyle: "preserve-3d",
            letterSpacing: "-.025em",
            transform: `rotateX(${pitch}deg) rotateY(${yaw}deg) translateX(${-at(middle)}px)`,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: -track - 2000,
              top: -deep / 2,
              width: track * 3 + 4000,
              height: deep,
              borderRadius: 12,
              background: dark
                ? "linear-gradient(#4a4a49, #343434 18%, #2b2b2b 70%, #202020)"
                : "linear-gradient(#fff, #f4f3f2 18%, #e9e8e6 70%, #dbdad7)",
              boxShadow: dark
                ? "inset 0 3px 0 #ffffff59, inset 0 -3px 0 #00000080, 0 40px 60px #000000a6"
                : "inset 0 3px 0 #fff, inset 0 -3px 0 #0000001f, 0 40px 60px #00000038",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: -14,
              top: -high / 2,
              width: track + 28,
              height: high,
              borderRadius: high / 2,
              overflow: "hidden",
              background: dark
                ? "linear-gradient(#0d0d0d, #191919 40%, #202020)"
                : "linear-gradient(#bdbbb8, #d2d0ce 40%, #dad9d7)",
              boxShadow: dark
                ? "inset 0 12px 20px #000000d9, inset 0 2px 3px #000, 0 2.5px 0 #ffffff47, 0 -2px 0 #00000080"
                : "inset 0 12px 20px #00000040, inset 0 2px 3px #00000038, 0 2.5px 0 #fff, 0 -2px 0 #0000001a",
            }}
          >
            <div style={{ position: "absolute", left: 14, top: 0 }}>
              {print(false)}
            </div>
          </div>
          <div
            style={{
              ...glass,
              background: dark ? "#00000066" : "#00000024",
              boxShadow: `0 0 34px 16px ${dark ? "#00000066" : "#00000024"}`,
              transform: `translate(${at(position)}px,${tallness * 0.15}px) scale(${pull * 0.86},${flat * 0.8})`,
            }}
          />
          <div
            style={{
              ...glass,
              overflow: "hidden",
              background: dark
                ? "linear-gradient(#565655, #3a3a3a 45%, #4a4a49)"
                : "linear-gradient(#fff, #f3f2f1 45%, #fff)",
              transform: `translate3d(${at(position)}px,0,24px) scale(${pull},${flat})`,
            }}
          >
            <div
              style={{
                ...fill,
                background: `radial-gradient(ellipse 46% 60% at 50% 104%, ${accent}, transparent)`,
                opacity: (dark ? 0.55 : 0.32) + 0.4 * flash,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                transform: `scale(${1 / pull},${1 / flat})`,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  width: track,
                  height: high,
                  transformOrigin: "0 0",
                  transform: `scale(${power}) translate(${-at(position)}px,${-high / 2}px)`,
                }}
              >
                {print(true)}
              </div>
              <div
                style={{
                  position: "absolute",
                  left: -23,
                  top: tallness * 0.34,
                  width: 46,
                  height: 7,
                  borderRadius: 4,
                  background: accent,
                  boxShadow: `0 0 18px 2px ${accent}`,
                }}
              />
            </div>
            <div
              style={{
                position: "absolute",
                inset: `4% ${tallness * 0.24}px ${dark ? 58 : 70}%`,
                borderRadius: round,
                background: "linear-gradient(#ffffff, #ffffff00)",
                opacity: dark ? 0.24 : 0.7,
              }}
            />
            <div
              style={{
                ...fill,
                borderRadius: "inherit",
                boxShadow: dark
                  ? "inset 0 0 0 2px #ffffff4d, inset 0 5px 6px #ffffff73, inset 0 -5px 9px #ffffff40, inset 0 0 26px #00000073"
                  : "inset 0 0 0 2px #ffffff, inset 0 5px 6px #fff, inset 0 -4px 10px #0000002b, inset 0 0 24px #00000024",
              }}
            />
          </div>
          {pointer && frame >= 0 && seen > 0 && (
            <div
              style={{
                position: "absolute",
                transform: `translate3d(${tip.x}px,${tip.y}px,40px) rotateY(${-yaw}deg) rotateX(${-pitch}deg)`,
              }}
            >
              <ProductPointer
                x={0}
                y={0}
                age={tip.age < 0 ? Infinity : tip.age}
                size={
                  (Math.min(scene.width, scene.height * 1.78) * 0.085) /
                  (unit * zoom)
                }
                accent={accent}
                color={dark ? "#fff" : "#111322"}
                opacity={seen}
              />
            </div>
          )}
        </div>
      </div>
    </ProductStage>
  );
}
