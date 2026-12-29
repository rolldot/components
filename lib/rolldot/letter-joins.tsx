import type { ReactNode } from "react";

/**
 * Two strokes that end face to face, like the crossbars of "f" and "t" in "shift". Set tight, they nearly touch, and
 * a bright hairline stays between them. All in em.
 */
const JOIN = {
  /** Closer than this it reads as a crack and not as the space between two letters. */
  widest: 0.032,
  /** How far the two lie over each other afterwards. Edge to edge would still leave a line. */
  over: 0.006,
  /** How high the end of such a stroke is. Lower is a point or a serif, higher is a stem. */
  high: [0.04, 0.2],
  /** It is cut straight, up to this much, and above and below it the letter steps back by this much. A curve does neither. */
  even: 0.001,
  back: 0.015,
};
/** Size the letters are measured at, in pixels. */
const SIZE = 320;

/**
 * Gives back text with those hairlines closed: from the second letter of such a pair on, the word moves up until the
 * two strokes are one. Every other pair stays as the typeface sets it. Ask for it once the typeface is there.
 * `svg` is for the inside of a `<text>`.
 */
export const letterJoins = ({
  family,
  weight,
  tracking,
  svg = false,
}: {
  family: string;
  weight: number;
  /** The letter spacing of the text, in em. */
  tracking: number;
  svg?: boolean;
}): ((text: string) => ReactNode) => {
  if (typeof document === "undefined") return (text) => text;
  const [W, H, LEFT, BASE] = [SIZE * 2, SIZE * 1.7, SIZE * 0.3, SIZE * 1.2];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [W, H];
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c || !("letterSpacing" in c)) return (text) => text;
  c.font = `${weight} ${SIZE}px ${family}`;
  c.letterSpacing = `${tracking * SIZE}px`;

  /** The straight ends of a letter's strokes on one side: from which row to which, and where. */
  type End = { from: number; to: number; x: number };
  const ends = new Map<string, End[]>();
  const endsOf = (letter: string, side: "left" | "right"): End[] => {
    const key = `${side} ${letter}`;
    const known = ends.get(key);
    if (known) return known;
    c.clearRect(0, 0, W, H);
    c.fillText(letter, LEFT, BASE);
    const { data } = c.getImageData(0, 0, W, H);
    const away = side === "left" ? 1 : -1;
    // Where the letter begins in every row, seen from that side.
    const reach = Array.from({ length: H }, (_, y) => {
      for (let i = 0; i < W; i++) {
        const x = side === "left" ? i : W - 1 - i;
        const ink = (data[(y * W + x) * 4 + 3] ?? 0) / 255;
        // A pixel that is half covered puts the edge in its middle.
        if (ink > 0.03) return side === "left" ? x + 1 - ink : x + ink;
      }
      return away * Number.POSITIVE_INFINITY;
    });
    const found: End[] = [];
    for (let from = 0; from < H; from++) {
      const x = reach[from] ?? 0;
      if (!Number.isFinite(x)) continue;
      let to = from;
      while (Math.abs((reach[to + 1] ?? 0) - x) < JOIN.even * SIZE) to++;
      const high = (to - from + 1) / SIZE;
      // The row next to it may be half covered, the one after that counts.
      const steps = [reach[from - 2], reach[to + 2]].every(
        (next) => ((next ?? away * 1e6) - x) * away > JOIN.back * SIZE,
      );
      if (steps && high >= JOIN.high[0] && high <= JOIN.high[1])
        found.push({ from, to, x: x - LEFT });
      from = to;
    }
    ends.set(key, found);
    return found;
  };

  /** How far the second of two letters has to move up, in em. */
  const pairs = new Map<string, number>();
  const moveOf = (a: string, b: string) => {
    const known = pairs.get(a + b);
    if (known !== undefined) return known;
    // With the kerning of the two.
    const step = c.measureText(a + b).width - c.measureText(b).width;
    let move = 0;
    for (const one of endsOf(a, "right"))
      for (const two of endsOf(b, "left")) {
        const shared =
          Math.min(one.to, two.to) - Math.max(one.from, two.from) + 1;
        const higher = Math.max(one.to - one.from, two.to - two.from) + 1;
        const gap = (step + two.x - one.x) / SIZE;
        if (shared >= higher * 0.75 && gap > -JOIN.over && gap < JOIN.widest)
          move = Math.max(move, gap + JOIN.over);
      }
    pairs.set(a + b, move);
    return move;
  };

  return (text) => {
    // Pieces of the text, and how far each stands left of where it would. The next word starts where it always did.
    const pieces = [{ text: "", by: 0 }];
    let before = "";
    for (const letter of text) {
      const now = pieces[pieces.length - 1] as (typeof pieces)[number];
      // Scripts whose letters change with their neighbours are left alone, and a dot stays a dot.
      const move =
        /^(?![ij]|.[ij])[\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}]{2}$/u.test(
          before + letter,
        )
          ? moveOf(before, letter)
          : 0;
      const by = /\s/.test(letter) ? 0 : now.by + move;
      if (by === now.by) now.text += letter;
      else pieces.push({ text: letter, by });
      before = letter;
    }
    if (pieces.length === 1) return text;
    return pieces.map((piece, i) => {
      const step = svg ? piece.by - (pieces[i - 1]?.by ?? 0) : piece.by;
      if (!step) return piece.text;
      const left = `${(-step).toFixed(4)}em`;
      return svg ? (
        <tspan key={i} dx={left}>
          {piece.text}
        </tspan>
      ) : (
        <span key={i} style={{ position: "relative", left }}>
          {piece.text}
        </span>
      );
    });
  };
};
