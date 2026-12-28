"use client";

import { useLayoutEffect } from "react";
import { useDelayRender, useRemotionEnvironment } from "remotion";

/** The typeface the scenes are drawn for. */
export const SCENE_FONT = "Instrument Sans";

// The variable files from Google Fonts, so weights like 560 are drawn as meant.
const FONT_FILES = [
  {
    url: "https://fonts.gstatic.com/s/instrumentsans/v4/pxiTypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr0SZe1Q.woff2",
    letters:
      "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
  },
  {
    url: "https://fonts.gstatic.com/s/instrumentsans/v4/pxiTypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr0She1YmV.woff2",
    letters:
      "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
  },
];

type FontFile = (typeof FONT_FILES)[number];

/** What came from Google, to tell it from a copy the project brings. */
const fetchedFonts = new Map<string, Promise<FontFace>>();
const fetchedFaces = new WeakSet<FontFace>();

async function fetchFontFace({ url, letters }: FontFile) {
  for (let attempt = 1; ; attempt++) {
    const face = new FontFace(SCENE_FONT, `url("${url}") format("woff2")`, {
      weight: "400 700",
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

async function loadSceneFont() {
  // An Instrument Sans your project brings itself comes first: a @font-face
  // rule or a FontFace of that name, and nothing is requested from Google.
  const own = [...document.fonts].filter(
    (face) =>
      face.family.replace(/^["']|["']$/g, "") === SCENE_FONT &&
      !fetchedFaces.has(face),
  );
  if (own.length === 0) {
    await Promise.all(FONT_FILES.map(fetchFontOnce));
    return;
  }
  // The basic letters are a must in every weight the scenes use. An italic or
  // an alphabet that no text needs may be missing.
  await Promise.allSettled(own.map((face) => face.load()));
  await Promise.all(
    [400, 500, 600, 700].map((weight) =>
      document.fonts.load(`${weight} 16px "${SCENE_FONT}"`, "Aa"),
    ),
  );
}

/**
 * Loads Instrument Sans when a scene uses it, and holds the render until it is
 * there. Any other `fontFamily` is yours to load.
 */
export function useSceneFont(fontFamily = SCENE_FONT) {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const { isRendering } = useRemotionEnvironment();
  useLayoutEffect(() => {
    if (fontFamily !== SCENE_FONT) return;
    const handle = delayRender(`Loading ${SCENE_FONT}`);
    let live = true;
    loadSceneFont().then(
      () => continueRender(handle),
      (error) => {
        if (!live) return;
        // Never a film that changes its typeface halfway through.
        if (isRendering)
          return cancelRender(
            new Error(
              `${SCENE_FONT} could not be loaded (${error}). Render with internet access, bring your own with a @font-face rule for "${SCENE_FONT}", or pass a fontFamily you load yourself.`,
            ),
          );
        console.warn(`${SCENE_FONT} could not be loaded.`, error);
        continueRender(handle);
      },
    );
    return () => {
      live = false;
      continueRender(handle);
    };
  }, [fontFamily, isRendering, delayRender, continueRender, cancelRender]);
}
