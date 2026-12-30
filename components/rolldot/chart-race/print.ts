import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useDelayRender, useRemotionEnvironment } from "remotion";

const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
/** A family name as it is written in CSS. */
export const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

const pen = () => {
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

export type Printed = {
  text: string;
  font: (size: number) => string;
  /** Pixels of type size, and what stands between two letters as a share of it. */
  size: number;
  spacing: number;
  /** Where the middle, the left or the right edge of the ink stands. */
  x: number;
  hold: "left" | "middle" | "right";
  /** The line the letters stand on. */
  base: number;
};

/** How much room a text takes at a type size of 1: its ink from the left and to the right, and the height of a figure. */
export const measure = (
  text: string,
  font: (size: number) => string,
  spacing: number,
) => {
  const c = pen();
  c.font = font(1000);
  c.letterSpacing = `${spacing * 1000}px`;
  c.wordSpacing = `${-spacing * 3000}px`;
  c.fontKerning = "normal";
  const m = c.measureText(text);
  const cap = c.measureText("H0").actualBoundingBoxAscent / 1000;
  return {
    left: m.actualBoundingBoxLeft / 1000,
    right: m.actualBoundingBoxRight / 1000,
    cap,
    /** How far figures reach below the line, as they do in typefaces with old style figures. */
    low: Math.max(
      0,
      c.measureText("0123456789").actualBoundingBoxDescent / 1000 - 0.03,
    ),
  };
};

/** One page of print: white is ink. The canvas is used again and again. */
export const printPage = (
  canvas: HTMLCanvasElement,
  texts: readonly Printed[],
) => {
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("This browser has no canvas to print on.");
  c.fillStyle = "#000";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#fff";
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fontKerning = "normal";
  for (const t of texts) {
    if (!t.text) continue;
    c.font = t.font(t.size);
    c.letterSpacing = `${t.spacing * t.size}px`;
    // Letters set closer still need a clear gap between two words.
    c.wordSpacing = `${-t.spacing * 3 * t.size}px`;
    const m = c.measureText(t.text);
    const [l, r] = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight];
    // By the ink, not by the box around it: a 1 brings more air along than a 4.
    const x =
      t.hold === "left"
        ? t.x + l
        : t.hold === "right"
          ? t.x - r
          : t.x + (l - r) / 2;
    c.fillText(t.text, x, t.base);
  }
};
