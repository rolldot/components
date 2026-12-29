"use client";

import { useLayoutEffect } from "react";
import { useDelayRender, useRemotionEnvironment } from "remotion";

/**
 * The look the filmed scenes share: a near-black room, a surface in close
 * greys with fine lines, one accent colour, three radii, and JetBrains Mono
 * for code and terminals. A scene reads its values from here instead of
 * setting its own.
 */

/** The one colour of a film. Every scene takes it as its `accent` default. */
export const SCENE_ACCENT = "#FF5834";

/** Corner radii in pixels: rows and fields, cards and windows, buttons and states. */
export const SCENE_RADIUS = { small: 8, window: 20, pill: 999 } as const;

export type SceneTheme = "dark" | "light";

export interface SceneStyle {
  /** The room behind the surface. Pass it to Camera Move as `room`. */
  room: string;
  /** Three close greys: the window itself, a bar or card on it, a field cut into it. */
  surface: { base: string; raised: string; sunken: string };
  /** Main text, secondary text, and labels that should step back. */
  text: { main: string; soft: string; quiet: string };
  /** Hairlines that separate areas, and a stronger one for edges. */
  line: { fine: string; strong: string };
  /** Text that stands on the accent colour. */
  onAccent: string;
}

export const SCENE_STYLE: Record<SceneTheme, SceneStyle> = {
  dark: {
    room: "#030303",
    surface: { base: "#121211", raised: "#1A1918", sunken: "#0C0C0B" },
    text: { main: "#FAF8F3", soft: "#B5B2AB", quiet: "#7E7B75" },
    line: { fine: "rgba(250,248,243,.075)", strong: "rgba(250,248,243,.14)" },
    onAccent: "#1A0B06",
  },
  light: {
    room: "#B3B2B0",
    surface: { base: "#FFFFFF", raised: "#F5F5F4", sunken: "#EDEDEB" },
    text: { main: "#141312", soft: "#4F4D49", quiet: "#8C8982" },
    line: { fine: "rgba(20,19,18,.09)", strong: "rgba(20,19,18,.16)" },
    onAccent: "#FFFFFF",
  },
};

/** The values of one theme. Anything else than "light" is the dark one. */
export const sceneStyle = (theme: SceneTheme = "dark"): SceneStyle =>
  SCENE_STYLE[theme === "light" ? "light" : "dark"];

/* --------------------------------------------------------------------- mono */

/** The typeface for code, terminals, figures in tables and time marks. */
export const SCENE_MONO = "JetBrains Mono";

/** `fontFamily` for a mono text: the given face first, then what the system has. */
export const monoStack = (fontFamily: string = SCENE_MONO) =>
  `${/[,"']/.test(fontFamily) ? fontFamily : JSON.stringify(fontFamily)}, ui-monospace, SFMono-Regular, Menlo, monospace`;

// The variable file from Google Fonts, basic Latin letters.
const MONO_FILES = [
  {
    url: "https://fonts.gstatic.com/s/jetbrainsmono/v24/tDbV2o-flEEny0FZhsfKu5WU4xD7OwE.woff2",
    letters:
      "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
  },
];

type FontFile = (typeof MONO_FILES)[number];

/** What came from Google, to tell it from a copy the project brings. */
const fetchedFonts = new Map<string, Promise<FontFace>>();
const fetchedFaces = new WeakSet<FontFace>();

async function fetchFontFace({ url, letters }: FontFile) {
  for (let attempt = 1; ; attempt++) {
    const face = new FontFace(SCENE_MONO, `url("${url}") format("woff2")`, {
      weight: "100 800",
      unicodeRange: letters,
    });
    fetchedFaces.add(face);
    document.fonts.add(face);
    try {
      return await face.load();
    } catch (error) {
      document.fonts.delete(face);
      if (attempt === 3) throw error;
      await new Promise((next) => setTimeout(next, attempt * 500));
    }
  }
}

/** Fetches a file once. After a failure the next scene tries again. */
function fetchFontOnce(file: FontFile) {
  let font = fetchedFonts.get(file.url);
  if (!font) {
    font = fetchFontFace(file);
    fetchedFonts.set(file.url, font);
    font.catch(() => fetchedFonts.delete(file.url));
  }
  return font;
}

async function loadSceneMono() {
  // A JetBrains Mono your project brings itself comes first: a @font-face
  // rule or a FontFace of that name, and nothing is requested from Google.
  const own = [...document.fonts].filter(
    (face) =>
      face.family.replace(/^["']|["']$/g, "") === SCENE_MONO &&
      !fetchedFaces.has(face),
  );
  if (own.length === 0) {
    await Promise.all(MONO_FILES.map(fetchFontOnce));
    return;
  }
  // The basic letters are a must in the weights the scenes use.
  await Promise.allSettled(own.map((face) => face.load()));
  await Promise.all(
    [400, 500, 700].map((weight) =>
      document.fonts.load(`${weight} 16px "${SCENE_MONO}"`, "Aa"),
    ),
  );
}

/**
 * Loads JetBrains Mono when a scene uses it, and holds the render until it is
 * there. Any other `fontFamily` is yours to load.
 */
export function useSceneMono(fontFamily: string = SCENE_MONO) {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  useLayoutEffect(() => {
    if (fontFamily !== SCENE_MONO) return;
    const handle = delayRender(`Loading ${SCENE_MONO}`);
    let live = true;
    loadSceneMono().then(
      () => continueRender(handle),
      (error) => {
        if (!live) return;
        // Never a film that changes its typeface halfway through.
        if (isRendering)
          return cancelRender(
            new Error(
              `${SCENE_MONO} could not be loaded (${error}). Render with internet access, bring your own with a @font-face rule for "${SCENE_MONO}", or pass a fontFamily you load yourself.`,
            ),
          );
        console.warn(`${SCENE_MONO} could not be loaded.`, error);
        continueRender(handle);
      },
    );
    return () => {
      live = false;
      continueRender(handle);
    };
  }, [fontFamily, isRendering, delayRender, continueRender, cancelRender]);
}
