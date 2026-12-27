"use client";
import { MotionCursor } from "@/components/rolldot/motion-cursor";
import { Check, center, ease, fit, smooth } from "@/lib/rolldot/commerce-scene";
export function Action({
  f,
  offset,
  p,
  at,
  x,
  y,
  width,
  label,
  paid = false,
  cursorExitFrames = 33,
}: {
  f: number;
  offset: number;
  p: { accent: string; showCursor: boolean; success?: string };
  at: number;
  x: number;
  y: number;
  width: number;
  label: string;
  paid?: boolean;
  cursorExitFrames?: number;
}) {
  const press = smooth(f, at - 4, 4) - smooth(f, at, 7),
    done = smooth(f, at + 15, 9);
  return (
    <>
      <div
        style={{
          ...center,
          position: "absolute",
          left: x,
          top: y,
          width,
          height: 98,
          background: paid && done > 0.5 ? "#117b56" : p.accent,
          borderRadius: 26,
          color: "white",
          fontSize: fit(
            paid && done > 0.5 ? (p.success ?? "Paid") : label,
            38,
            width - 128,
          ),
          fontWeight: 560,
          letterSpacing: "-.03em",
          gap: 25,
          transform: `scale(${1 - press * 0.047})`,
        }}
      >
        {paid && done > 0.5 ? (
          <>
            <Check size={42} t={ease(f, at + 20, 10)} />
            {p.success ?? "Paid"}
          </>
        ) : paid && f > at ? (
          <div
            style={{
              width: 45,
              height: 45,
              borderRadius: "50%",
              border: "5px solid #fff4",
              borderTopColor: "white",
              transform: `rotate(${f * 24}deg)`,
            }}
          />
        ) : (
          <>
            {label} {!paid && <span>→</span>}
          </>
        )}
      </div>
      {p.showCursor && (
        <MotionCursor
          delay={offset}
          units="px"
          size={53}
          accent={p.accent}
          pointerColor="#141621"
          path={[
            { frame: 0, x: x + width + 390, y: y + 452 },
            { frame: at - 39, x: x + width + 100, y: y + 230, bend: 0.08 },
            { frame: at - 6, x: x + width * 0.73, y: y + 53, bend: -0.14 },
            { frame: at, x: x + width * 0.73, y: y + 53, click: true },
            { frame: at + 13, x: x + width * 0.73, y: y + 53 },
            {
              frame: at + 13 + cursorExitFrames,
              x: x + width + 180,
              y: y + 245,
              bend: 0.12,
            },
          ]}
        />
      )}
    </>
  );
}
