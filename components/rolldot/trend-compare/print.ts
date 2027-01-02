import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useDelayRender, useRemotionEnvironment } from "remotion";

const graphemes = (text: string) => Array.from(text);
const GENERIC = /^(system-ui|(ui-)?(sans-serif|serif|monospace))$/;
/** A family name as it is written in CSS. */
export const familyOf = (name: string) =>
  /[,"']/.test(name) || GENERIC.test(name) ? name : JSON.stringify(name);

export const pen = () => {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) throw new Error("This browser has no canvas to print on.");
  return c;
};

export type Face = { family: string; weight: number; text: string };

const bare = (name: string) => name.trim().replace(/^["']|["']$/g, "");

/**
 * Whether the family itself is there: registered by a stylesheet, or installed on this computer.
 * An installed one sets a letter alike in front of two fallbacks that disagree about it.
 */
const arrived = (c: CanvasRenderingContext2D, face: Face) => {
  const first = face.family.split(",")[0].trim();
  const named = Array.from(document.fonts).some(
    (f) => bare(f.family) === bare(first),
  );
  if (named || GENERIC.test(first)) return true;
  const widths = (stack: string) => {
    c.font = `${face.weight} 100px ${stack}`;
    return graphemes(face.text).map((letter) => c.measureText(letter).width);
  };
  const [mono, serif] = [widths("monospace"), widths("serif")];
  const [a, b] = [widths(`${first}, monospace`), widths(`${first}, serif`)];
  const telling = mono.flatMap((w, i) => (w === serif[i] ? [] : [i]));
  return !telling.length || telling.some((i) => a[i] === b[i]);
};

/**
 * Load the files these letters need: all of them are there, some, or none because a request failed.
 * "some" means a plain letter is without a file, which may be on its second attempt. An emoji no
 * file covers is set in a fallback, and that is the same one every time.
 */
const load = async (faces: readonly Face[]) => {
  const whole = async ({ family, weight, text }: Face) => {
    const font = `${weight} 100px ${family}`;
    await document.fonts.load(font, text);
    const first = bare(family.split(",")[0]);
    if (!Array.from(document.fonts).some((f) => bare(f.family) === first))
      return true;
    const plain = graphemes(text).filter((l) => /[!-\u024f]/.test(l));
    const found = await Promise.all(
      plain.map((l) => document.fonts.load(font, l)),
    );
    return found.every((files) => files.length > 0);
  };
  try {
    return (await Promise.all(faces.map(whole))).every(Boolean)
      ? "all"
      : "some";
  } catch {
    return "none";
  }
};

const LIMIT = 20_000;
const sleep = (ms: number) => new Promise((next) => setTimeout(next, ms));

/** Hold the export until both the type and the first picture are ready. */
export const useFaces = (faces: readonly Face[], scene: string) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  const waiting = useRef<number | null>(null);
  const hold = useCallback(() => {
    waiting.current ??= delayRender(
      `${scene} is preparing its type and its wall.`,
    );
  }, [delayRender, scene]);
  const release = useCallback(() => {
    if (waiting.current !== null) continueRender(waiting.current);
    waiting.current = null;
  }, [continueRender]);
  const holding = useCallback(() => waiting.current !== null, []);
  // A new object prints the text again when the typeface replaces its fallback.
  const [result, setResult] = useState<{ key: string; error?: string } | null>(
    null,
  );
  const key = JSON.stringify(faces);
  useLayoutEffect(() => {
    let live = true;
    hold();
    const wait = async () => {
      const wanted = JSON.parse(key) as Face[];
      const start = Date.now();
      const c = pen();
      let shown = false;
      while (live) {
        const age = Date.now() - start;
        const missing = wanted.find((f) => !arrived(c, f));
        // A request that hangs may hold the picture only so long.
        const patience = (isRendering ? LIMIT : 1500) - age;
        const files = missing
          ? "none"
          : await Promise.race([
              load(wanted),
              sleep(Math.max(patience, 500)).then(() => "none"),
            ]);
        if (!live) return;
        const late = Date.now() - start;
        if (files === "all" || (files === "some" && late >= LIMIT))
          return setResult({ key });
        if (isRendering && late >= LIMIT)
          throw new Error(
            `The typeface ${(missing ?? wanted[0]).family} did not arrive within 20 seconds. Load it before the scene renders, or check the name in fontFamily.`,
          );
        // The preview shows the fallback and prints again once the typeface is there.
        if (!isRendering && late >= 1500 && !shown) {
          shown = true;
          setResult({ key });
        }
        await sleep(shown ? 500 : 40);
      }
    };
    wait().catch((error) => {
      if (live)
        setResult({
          key,
          error: error instanceof Error ? error.message : String(error),
        });
    });
    return () => {
      live = false;
      release();
    };
  }, [key, isRendering, hold, release]);
  const current = result?.key === key ? result : null;
  const error = current?.error;
  if (error && isRendering) cancelRender(new Error(`${scene}: ${error}`));
  return { ready: error ? null : current, error, hold, release, holding };
};
