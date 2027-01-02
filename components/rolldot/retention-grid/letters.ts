import {
  type Pen,
  type Plan,
  project,
  restView,
  setType,
  sheet,
  sizeAt,
  type View,
} from "./plan";

/** Something written on the house, at one depth. `y` is the line it stands on. */
export interface Word {
  text: string;
  type: { weight: number; tight: number };
  size: number;
  x: number;
  y: number;
  z: number;
  centered?: boolean;
  tone: string;
}

/**
 * A picture with text in it. The text is drawn without the graphics card and copied over once: the card keeps a store
 * of letters, and when text grows or shrinks in every frame that store fills up and single letters go missing.
 */
export function printed(
  w: number,
  h: number,
  draw: (pen: Pen) => void,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("This browser has no canvas to draw on.");
  draw(pen);
  const copy = sheet(w, h);
  copy.drawImage(canvas, 0, 0);
  canvas.width = 0;
  return copy.canvas;
}

/** So much larger than it was printed may a word appear before the next size takes over. */
const STRETCH = 1.12;

interface Spot {
  /** Place on the sheet, and where that is as seen from the point the word is attached to. */
  sx: number;
  sy: number;
  w: number;
  h: number;
  left: number;
  top: number;
}

/**
 * Prints all words in the few sizes the camera needs, from the whole house up to `near` times as large, and returns
 * what puts them on the house. With the whole house in the frame each word lies exactly on the pixels it was printed for.
 */
export function printWords(
  p: Plan,
  words: Word[],
  family: string,
  near: number,
  density: number,
) {
  const rest = restView(p);
  const at = project(p, rest);
  const steps =
    near > STRETCH ? Math.ceil(Math.log(near / STRETCH) / Math.log(1.5)) : 0;
  const ruler = sheet(1, 1);
  const sizes = Array.from({ length: steps + 1 }, (_, step) => {
    const zoom = near ** (step / Math.max(1, steps));
    const set = (pen: Pen, word: Word) => {
      setType(
        pen,
        family,
        word.type.weight,
        word.size * sizeAt(rest, word.z) * zoom * density,
        word.type.tight,
      );
      pen.textAlign = word.centered ? "center" : "left";
    };
    const boxes = words.map((word) => {
      set(ruler, word);
      const ink = ruler.measureText(word.text);
      const [fx, fy] = step
        ? [0, 0]
        : at(word.x, word.y, word.z).map(
            (v) => v * density - Math.floor(v * density),
          );
      const left = Math.floor(fx - ink.actualBoundingBoxLeft) - 2;
      const top = Math.floor(fy - ink.actualBoundingBoxAscent) - 2;
      const w = Math.ceil(fx + ink.actualBoundingBoxRight) + 2 - left;
      const h = Math.ceil(fy + ink.actualBoundingBoxDescent) + 2 - top;
      return { fx, fy, left, top, w, h };
    });
    const area = boxes.reduce((sum, { w, h }) => sum + w * h, 0);
    const width = Math.max(
      1,
      Math.ceil(Math.sqrt(area) * 1.1),
      ...boxes.map(({ w }) => w),
    );
    let [x, y, line] = [0, 0, 0];
    const spots = new Map<Word, Spot>();
    const places = boxes.map(({ fx, fy, left, top, w, h }, i) => {
      if (x + w > width) [x, y, line] = [0, y + line, 0];
      spots.set(words[i], {
        sx: x,
        sy: y,
        w,
        h,
        left: left - fx,
        top: top - fy,
      });
      const place = [x - left + fx, y - top + fy] as const;
      x += w;
      line = Math.max(line, h);
      return place;
    });
    const canvas = printed(width, y + line, (pen) =>
      words.forEach((word, i) => {
        set(pen, word);
        pen.fillStyle = word.tone;
        pen.fillText(word.text, ...places[i]);
      }),
    );
    return { zoom, canvas, spots };
  });

  return (pen: Pen, word: Word, view: View, alpha = 1) => {
    const scale = sizeAt(view, word.z) / sizeAt(rest, word.z);
    const size =
      sizes.find(({ zoom }) => zoom * STRETCH >= scale) ?? sizes[steps];
    const spot = size.spots.get(word);
    if (!spot || alpha <= 0) return;
    const { sx, sy, w, h } = spot;
    const k = scale / size.zoom / density;
    const [ax, ay] = project(p, view)(word.x, word.y, word.z);
    const [x, y] = [ax + spot.left * k, ay + spot.top * k];
    if (x > p.vw || y > p.vh || x + w * k < 0 || y + h * k < 0) return;
    pen.globalAlpha = alpha;
    pen.drawImage(size.canvas, sx, sy, w, h, x, y, w * k, h * k);
    pen.globalAlpha = 1;
  };
}
