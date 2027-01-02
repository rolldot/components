import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDelayRender, useRemotionEnvironment } from "remotion";
import type { useProductMotion } from "@/lib/rolldot/product-motion";
import type { ResolvedElement } from "@/lib/rolldot/timeline";
import { clamp } from "./curve";
import { sheet } from "./glass";
import {
  type Art,
  build,
  draw,
  ground,
  ignite,
  type Stage,
  stepBack,
  toRgb,
} from "./paint";
import { layout, viewOf } from "./plan";
import { familyOf, useFaces } from "./print";
import { type Color, forgetWalls, prepare } from "./wall";

const NAME = "Trend Compare";
/** The picture reaches this far past the frame, for the moments in which it leans. */
const OVER = 0.03;

export interface NeonProps {
  scene: ReturnType<typeof useProductMotion>;
  current: number[];
  previous: number[];
  labels: string[];
  title: string;
  names: [string, string];
  value: string;
  tick: (v: number) => string;
  fontFamily: string;
  trace: ResolvedElement;
}

/** Last month burns in white. This month lights up beside it and ends in its value. */
export function Neon(props: NeonProps) {
  const { scene, trace: run, fontFamily } = props;
  const { width, height, dark, accent, background, color: ink, frame } = scene;
  const { isRendering } = useRemotionEnvironment();
  const { cancelRender } = useDelayRender();
  const host = useRef<HTMLCanvasElement>(null);
  const art = useRef<Art | null>(null);
  const stage = useRef<{ key: string; plan: unknown; made: Stage } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [lost, setLost] = useState(0);

  const font = familyOf(fontFamily);
  const ticks = `${props.tick(0)}${props.tick(-1234567.89)}0123456789KMBT`;
  const faces = useFaces(
    [
      { family: font, weight: 560, text: props.value },
      {
        family: font,
        weight: 600,
        text: `${props.title}${ticks}${props.labels.join("")}`,
      },
      { family: font, weight: 500, text: props.names.join("") },
    ],
    NAME,
  );
  const dpr =
    isRendering && typeof window !== "undefined" ? window.devicePixelRatio : 1;
  const [W, H] = [width, height].map((v) =>
    Math.round(v * (1 + 2 * OVER) * dpr),
  );
  const fit = clamp(scene.scale, 0.4, 1.15);
  const { ready } = faces;
  const key = JSON.stringify([
    width,
    height,
    fit,
    font,
    props.current,
    props.previous,
    props.labels,
    props.title,
    props.names,
    props.value,
    props.tick(1234567.89),
  ]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` holds every value the plan depends on.
  const plan = useMemo(() => {
    if (!ready || typeof document === "undefined") return null;
    const pen = sheet(1, 1);
    const measure = (text: string, weight: number) => {
      pen.font = `${weight} 100px ${font}`;
      return (
        pen.measureText(text).width / 100 +
        (weight === 560 ? 0.012 * Array.from(text).length : 0)
      );
    };
    return layout({
      ...props,
      aspect: width / height,
      fit: Math.max(1, fit),
      measure,
    });
  }, [key, ready]);

  const sharp = isRendering ? 2.1 : 1.6;
  // The wall does not wait for the typeface.
  useLayoutEffect(() => {
    try {
      const view = viewOf(width / height, Math.max(1, fit));
      const px = (width / view.vw) * dpr;
      prepare(ground(view, dark, px, sharp, Math.min(1, fit)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [width, height, fit, dpr, dark, sharp]);

  useLayoutEffect(() => {
    if (!plan) return;
    try {
      const unit = (width / plan.vw) * dpr;
      const light = toRgb(accent, [255, 88, 52]);
      // A color of your own tints the concrete and sets how bright it is.
      const stone = background
        ? toRgb(background, dark ? [43, 42, 42] : [214, 212, 208]).map((v) =>
            dark
              ? clamp((Math.max(v, 6) / 62) ** 1.25, 0.12, 4)
              : clamp((Math.max(v, 6) / 214) ** 1.8, 0.12, 1.25),
          )
        : [1, 0.99, dark ? 0.98 : 0.968];
      const look = { dark, ink, font, back: stepBack(light) };
      const key = JSON.stringify([look, unit, sharp, fit, lost]);
      // Another color only changes the light. What it falls on stays.
      if (stage.current?.key !== key || stage.current.plan !== plan)
        stage.current = {
          ...{ key, plan },
          made: build(plan, look, unit, sharp, Math.min(1, fit)),
        };
      art.current = ignite(stage.current.made, light, stone as Color);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [plan, lost, width, dpr, dark, accent, background, ink, font, sharp, fit]);

  const time = frame - run.start;
  const k = 105 * run.progress(frame);
  useLayoutEffect(() => {
    const pen = host.current?.getContext("2d");
    if (host.current && !pen && !error)
      setError("This browser has no canvas to draw on.");
    if (!pen || !art.current || art.current.plan !== plan) return;
    const shown = draw(
      pen,
      art.current,
      k,
      time,
      frame - run.end,
      Math.min(1, fit),
      (width / art.current.plan.vw) * dpr,
      dark,
    );
    // The camera leans. The picture is larger than the frame, so no edge shows.
    const lean = `perspective(${width * 1.7}px) rotateY(${shown.turn.toFixed(3)}deg) scale(${(1 + shown.turn * 0.011).toFixed(4)})`;
    pen.canvas.style.transform = shown.turn > 0.002 ? lean : "";
    faces.release();
  });

  // A graphics card that was taken away gives back empty pictures.
  useEffect(() => {
    const canvas = host.current;
    const again = () => {
      forgetWalls();
      setLost((n) => n + 1);
    };
    canvas?.addEventListener("contextrestored", again);
    return () => canvas?.removeEventListener("contextrestored", again);
  }, []);
  const problem = error || faces.error;
  if (problem && isRendering) cancelRender(new Error(`${NAME}: ${problem}`));
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: dark ? "#1b1b1b" : "#c9c7c3",
      }}
    >
      <canvas
        ref={host}
        width={W}
        height={H}
        role="img"
        aria-label={`${props.title}: ${props.names[0]} ${props.value}`}
        style={{
          position: "absolute",
          left: -width * OVER,
          top: -height * OVER,
          width: width * (1 + 2 * OVER),
          height: height * (1 + 2 * OVER),
        }}
      />
    </div>
  );
}
