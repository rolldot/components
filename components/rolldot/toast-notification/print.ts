import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useDelayRender, useRemotionEnvironment } from "remotion";

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
/** A family name as it is written in CSS. */
export const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

export const pen = () => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) throw new Error("This browser has no canvas to print on.");
  return c;
};

/** Whether the browser sets this text in this typeface by now, loaded or installed. */
const has = (family: string, weight: number, text = "iiiiiiii") => {
  const c = pen();
  const first = family.split(",")[0];
  const [a, b] = ["monospace", "serif"].map((rest) => {
    c.font = `${weight} 100px ${first}, ${rest}`;
    return c.measureText(text).width;
  });
  return a === b;
};

export type Face = { family: string; weight: number; text: string };

/**
 * Holds the render from the first moment until `release` is called, which is when the picture has been drawn.
 * `ready` changes once every typeface is there: the text has to be printed again with it.
 */
export const useFaces = (faces: readonly Face[], scene: string) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const waiting = useRef<number | null>(null);
  const [ready, setReady] = useState<{ key: string; whole: boolean } | null>(
    null,
  );
  const key = JSON.stringify(faces);
  useLayoutEffect(() => {
    let live = true;
    waiting.current ??= delayRender(
      `${scene} is waiting for its picture. Without a graphics card this takes minutes: render with --gl=angle`,
    );
    const wanted = JSON.parse(key) as Face[];
    const wait = async () => {
      const start = Date.now();
      let shown = false;
      while (live) {
        await Promise.race([
          Promise.all(
            wanted.map((f) =>
              document.fonts
                .load(`${f.weight} 100px ${f.family}`, f.text)
                .catch(() => []),
            ),
          ),
          new Promise((next) => setTimeout(next, 1000)),
        ]);
        if (!live) return;
        const late = Date.now() - start;
        // A sign the typeface does not have comes from another one. That is no reason to wait for ever.
        const missing = wanted.find(
          (f) =>
            !has(f.family, f.weight) ||
            (late < 3000 && !has(f.family, f.weight, f.text)),
        );
        if (!missing) return setReady({ key, whole: true });
        if (isRendering && late > 20_000)
          return cancelRender(
            new Error(
              `${scene}: the typeface ${missing.family} did not arrive. Load it before you use it and check how its name is written.`,
            ),
          );
        // The preview starts with whatever stands in for it and looks again.
        if (!isRendering && late > 1500 && !shown) {
          shown = true;
          setReady({ key, whole: false });
        }
        await new Promise((next) => setTimeout(next, shown ? 500 : 40));
      }
    };
    void wait();
    return () => {
      live = false;
    };
  }, [key, scene, isRendering, delayRender, cancelRender]);
  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);
  useLayoutEffect(() => release, [release]);
  return { ready: ready?.key === key ? ready : null, release };
};
