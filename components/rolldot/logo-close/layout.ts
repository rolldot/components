import { SCENE_FPS } from "@/lib/rolldot/frame-rate";

/** Where everything stands and when it happens. No React in here, only numbers. */

/** Width of a text in pixels. `tracking` is the letter spacing in em. */
export type Ruler = (
  text: string,
  px: number,
  tracking: number,
  kind: "name" | "tagline" | "url",
) => number;

export type Row = {
  text: string;
  x: number;
  /** The baseline. */
  y: number;
  size: number;
  tracking: number;
  w: number;
};
type Box = { x: number; y: number; w: number; h: number };

export const NAME_TRACKING = -0.043;
export const TAGLINE_TRACKING = -0.026;
/** Height of a capital, in em. The same for most typefaces. */
const CAP = 0.7;

/** Seconds: the lamp starts to rise, its light covers the whole picture, the lamp has settled, the camera has arrived, the film ends. */
export const cue = { lamp: 0.05, full: 2.8, lit: 3.5, rest: 3.55, end: 4 };

export const logoCloseSeconds = ({
  delay = 0,
  speed = 1,
}: {
  delay?: number;
  speed?: number;
} = {}) => delay / SCENE_FPS + cue.end / speed;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Shadow length in heights of the relief, when the lamp grazes the wall and when it has arrived. */
export const REACH = { start: 40, end: 2.3 };
/** Degrees the shadows point below "to the right". The lamp starts low on the left, below the middle, and ends where Camera Move's own lamp stands. */
export const FALL = { start: -14, end: 64 };
/** Degrees below "to the right" in which the light of the lamp runs across the wall. */
export const RUN = 24;

/**
 * The lamp at a second of the film. Everything that is lit reads these numbers and nothing else:
 * shadows, edges, faces, the wall.
 */
export const lampAt = (t: number) => {
  // A little late, so that the lamp still has some way to go when its light is all there.
  const rise = smooth(clamp((t - cue.lamp) / (cue.lit - cue.lamp)) ** 1.25);
  // Between even steps of length and even steps of angle: the shadows keep shrinking until the lamp has settled.
  const reach = mix(Math.sqrt(REACH.start), Math.sqrt(REACH.end), rise) ** 2;
  const fall = (mix(FALL.start, FALL.end, rise) * Math.PI) / 180;
  const elevation = Math.atan(1 / reach);
  // The light is all there before the lamp stands still: the last part of its way only moves the shadows.
  const share = smooth(clamp((t - cue.lamp) / (cue.full - cue.lamp)));
  return {
    /** Shadow length in heights of whatever throws it. */
    reach,
    /** Where shadows fall, as a direction on the wall. */
    dx: Math.cos(fall),
    dy: Math.sin(fall),
    elevation,
    /** How much of the lamp the faces give back where its light has arrived, 0 to 1. */
    direct: mix(0.7, 1, share),
    /** The same for the matt wall: it has to be lit for a shadow to show on it. */
    wall: mix(0.75, 1, share),
    /** Where the edge of the light stands: 0 on the corner of the group nearest to the lamp, 1 on the far corner, and on from there. Behind it the wall and the faces are lit, before it only the edges that look at the lamp. */
    front: (t - 0.3) / (cue.full - 0.25 - 0.3),
  };
};

/** As few lines as fit, each about as long as the others. What is still too long gets smaller. */
const setText = (
  text: string,
  size: number,
  tracking: number,
  width: number,
  most: number,
  kind: "name" | "tagline" | "url",
  ruler: Ruler,
) => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: [] as string[], size, widths: [] };
  const wide = (line: string) => ruler(line, size, tracking, kind);
  let best: string[] = [words.join(" ")];
  for (let n = 1; n <= Math.min(most, words.length); n++) {
    // Every way to cut the words into n lines: the one whose longest line is shortest.
    let found: string[] | null = null;
    let least = Infinity;
    const cut = (from: number, left: number, lines: string[]) => {
      if (left === 1) {
        const all = [...lines, words.slice(from).join(" ")];
        const longest = Math.max(...all.map(wide));
        if (longest < least) {
          least = longest;
          found = all;
        }
        return;
      }
      for (let to = from + 1; to <= words.length - (left - 1); to++)
        cut(to, left - 1, [...lines, words.slice(from, to).join(" ")]);
    };
    cut(0, n, []);
    if (found) best = found;
    // A line that is only a little too long gets smaller instead of being broken.
    if (least <= width * 1.12) break;
  }
  const longest = Math.max(...best.map(wide));
  const fit = longest > width ? width / longest : 1;
  return {
    lines: best,
    size: size * fit,
    widths: best.map((line) => wide(line) * fit),
  };
};

export type Layout = ReturnType<typeof arrange>;

export const arrange = ({
  logo,
  name,
  tagline,
  url,
  ruler,
  aspect,
  scale = 1,
  flat,
  high = 0.105,
}: {
  /** Width and height of the logo file, if there is one. */
  logo: readonly [number, number] | null;
  name?: string;
  tagline?: string;
  url?: string;
  ruler: Ruler;
  aspect: number;
  scale?: number;
  /** How flat the small text lies compared with the logo, 0 to 1. */
  flat: number;
  /** How far the logo stands off the wall, as a share of the height of its letters. */
  high?: number;
}) => {
  // The wall has the shape of the picture and is larger than what the last shot shows, so its rim never appears.
  const SHOWN = 0.7;
  const W = Math.round(Math.sqrt(1800 * 1800 * aspect));
  const H = Math.round(Math.sqrt((1800 * 1800) / aspect));
  const [fw, fh] = [W * SHOWN, H * SHOWN];
  const upright = aspect < 1.2;
  const tall = aspect < 0.8;
  // The group may take this much of the last picture. Whichever of the two it reaches first stops it.
  const width = fw * (upright ? 0.86 : 0.87);
  const room = fh * (upright ? 0.8 : 0.74);

  const ratio = logo ? logo[0] / Math.max(1, logo[1]) : 0;
  const label = name?.trim() ?? "";
  const per = label ? ruler(label, 100, NAME_TRACKING, "name") / 100 : 0;
  /** Space between the name and the logo above it, and the size of the name next to that logo. */
  const BELOW = 0.34;
  const beside = tall ? 0.59 : 0.77;

  /** Size of the sentence when nothing is in its way. */
  const plain = tall ? fw * 0.135 : upright ? fw * 0.114 : fh * 0.128;

  const build = (k: number, stacked: boolean, most: number) => {
    // The sentence and the address first: in an upright picture the head gets the height they leave.
    const below = (size: number) => {
      const line = setText(
        tagline ?? "",
        size,
        TAGLINE_TRACKING,
        width,
        most,
        "tagline",
        ruler,
      );
      const small = setText(
        url ?? "",
        Math.max(size * 0.5, line.size * 0.56),
        0,
        width,
        1,
        "url",
        ruler,
      );
      const lines = line.lines.length;
      return {
        line,
        small,
        /** From the foot of the head to the baseline of the last line. */
        text: lines ? line.size * (0.86 + CAP + (lines - 1) * 1.1) : 0,
        gap: lines ? line.size * 0.86 : 0,
        address: small.lines[0]
          ? Math.max(line.size, small.size * 1.5) * 0.74 + 0.73 * small.size
          : 0,
        step: small.lines[0] ? Math.max(line.size, small.size * 1.5) * 0.74 : 0,
      };
    };
    let rest = below(plain * k);

    let mark: Box | null = null;
    let title: Row | null = null;
    let more: Row[] = [];
    let headW = 0;
    let headH = 0;
    /** Height of a capital of the head, the measure for how high the relief stands. */
    let body = 0;
    const head = () => {
      mark = null;
      title = null;
      more = [];
      /** What is left for the head, before `k`. */
      const left = Math.max(room - (rest.text + rest.address) / k, room * 0.3);
      if (logo && label && !stacked) {
        const size = 1.04;
        const gap = 0.27;
        const h =
          Math.min(
            width / (ratio + gap + per * size),
            upright ? left : fh * 0.34,
          ) * k;
        mark = { x: 0, y: 0, w: ratio * h, h };
        const w = per * size * h;
        title = {
          text: label,
          x: mark.w + gap * h,
          y: h / 2 + (CAP * size * h) / 2,
          size: size * h,
          tracking: NAME_TRACKING,
          w,
        };
        headW = mark.w + gap * h + w;
        headH = h;
        body = h * 0.8;
      } else if (logo && label) {
        // The logo above its name. A name that has to shrink to fit takes the logo with it.
        const even = left / (1 + beside * (BELOW + CAP));
        const size = Math.min(width / per, beside * even) * k;
        const h = Math.min(width / ratio, even, (size / k / beside) * 1.15) * k;
        const w = per * size;
        headW = Math.max(ratio * h, w);
        mark = { x: (headW - ratio * h) / 2, y: 0, w: ratio * h, h };
        title = {
          text: label,
          x: (headW - w) / 2,
          y: h + size * BELOW + CAP * size,
          size,
          tracking: NAME_TRACKING,
          w,
        };
        headH = title.y;
        body = CAP * size * 1.15;
      } else if (logo) {
        // A wide file is a word mark: its letters are about as high as the file. A square one is a symbol,
        // and a symbol does not take more than half of the height.
        const word = ratio > 2.4;
        const h =
          Math.min(
            width / ratio,
            upright ? Math.min(left, word ? left : room * 0.5) : fh * 0.38,
          ) * k;
        mark = { x: 0, y: 0, w: ratio * h, h };
        headW = mark.w;
        headH = h;
        body = h * (word ? 0.8 : 0.55);
      } else if (label) {
        // A long name without a logo takes two lines rather than shrinking to the size of the sentence.
        // In an upright picture it takes as many as make it largest.
        let set = setText(
          label,
          (upright ? left / CAP : fh * 0.4) * k,
          NAME_TRACKING,
          width,
          upright ? 1 : 2,
          "name",
          ruler,
        );
        if (upright)
          for (const most of [2, 3]) {
            const other = setText(
              label,
              (left / (CAP + (most - 1) * 1.04)) * k,
              NAME_TRACKING,
              width,
              most,
              "name",
              ruler,
            );
            const high = other.size * (CAP + (other.lines.length - 1) * 1.04);
            if (other.size > set.size * 1.05 && high <= left * k * 1.001)
              set = other;
          }
        headW = Math.max(...set.widths);
        set.lines.forEach((text, i) => {
          const w = set.widths[i] ?? 0;
          more.push({
            text,
            x: (headW - w) / 2,
            y: CAP * set.size + i * set.size * 1.04,
            size: set.size,
            tracking: NAME_TRACKING,
            w,
          });
        });
        headH = more.at(-1)?.y ?? 0;
        body = CAP * set.size;
      }
    };
    head();
    // The sentence stays smaller than the letters of the head, however small a wide logo comes out.
    if (
      upright &&
      body &&
      rest.line.lines.length &&
      rest.line.size * CAP > body * 0.7
    ) {
      rest = below((body * 0.7) / CAP);
      head();
    }
    const titles = title ? [title as Row] : more;
    const { line, small } = rest;

    // A tall picture with a low group: more air between its parts.
    const text = headH ? rest.text : rest.text - rest.gap;
    const address = headH || text ? rest.address : rest.address - rest.step;
    const gaps = (headH ? rest.gap : 0) + (headH || text ? rest.step : 0);
    const air =
      tall && gaps
        ? clamp(1 + (room * 0.62 * k - (headH + text + address)) / gaps, 1, 1.4)
        : 1;

    const groupW = Math.max(headW, ...line.widths, ...small.widths, 1);
    const rows: Row[] = [];
    let y = headH;
    line.lines.forEach((text, i) => {
      y += i
        ? line.size * 1.1
        : (headH ? line.size * 0.86 * air : 0) + CAP * line.size;
      const w = line.widths[i] ?? 0;
      rows.push({
        text,
        x: (groupW - w) / 2,
        y,
        size: line.size,
        tracking: TAGLINE_TRACKING,
        w,
      });
    });
    let address_: Row | null = null;
    if (small.lines[0]) {
      y +=
        (y ? Math.max(line.size, small.size * 1.5) * 0.74 * air : 0) +
        0.73 * small.size;
      const w = small.widths[0] ?? 0;
      address_ = {
        text: small.lines[0],
        x: (groupW - w) / 2,
        y,
        size: small.size,
        tracking: 0,
        w,
      };
    }
    const shift = (groupW - headW) / 2;
    const placed = mark as Box | null;
    if (placed) placed.x += shift;
    for (const row of titles) row.x += shift;
    return {
      mark: placed,
      titles,
      rows,
      address: address_,
      w: groupW,
      h: y,
      body,
      /** Size of the sentence against the size it has when nothing is in its way. */
      small: line.lines.length ? line.size / (plain * k) : 1,
    };
  };

  const fit = (stacked: boolean, most: number) => {
    let made = build(scale, stacked, most);
    // What is still too high gets smaller as a whole.
    for (let i = 0; i < 2 && made.h > room * 1.002; i++)
      made = build(((scale * room) / made.h) * (i ? 0.98 : 1), stacked, most);
    return made;
  };
  // A wide picture: logo and name in a row, the sentence in as few lines as fit.
  let made = fit(false, 2);
  if (upright) {
    // An upright one: the logo may stand above its name and the sentence may take one line to three.
    // Whichever fills most of the picture, as long as the sentence does not get small for it.
    // A long sentence takes up to five lines, and if it is still small, the arrangement that leaves it largest.
    const heads = logo && label ? [false, true] : [false];
    let best = 0;
    let largest = 0;
    for (const lines of [
      [3, 2, 1],
      [4, 5],
    ]) {
      if (best) break;
      for (const stacked of heads)
        for (const most of lines) {
          const one = fit(stacked, most);
          const area = one.w * one.h * (stacked === tall ? 1 : 0.92);
          if (one.small < 0.7) {
            if (!best && one.small > largest * 1.02) {
              largest = one.small;
              made = one;
            }
            continue;
          }
          if (area > best * 1.02) {
            best = area;
            made = one;
          }
        }
    }
  }

  /** How high the logo stands off the wall, in pixels of the wall. */
  const height = clamp(made.body * high, 6, 30);
  /** Shadow length when the lamp has arrived, in pixels of the wall. */
  const rest = height * REACH.end;
  // The shadows fall down and to the right at the end: the group sits a little up and left of the middle.
  const x0 = (W - made.w) / 2 - rest * 0.2;
  const y0 = (H - made.h) / 2 - rest * 0.42;
  const move = <T extends { x: number; y: number }>(item: T): T => ({
    ...item,
    x: item.x + x0,
    y: item.y + y0,
  });
  const group: Box = { x: x0, y: y0, w: made.w, h: made.h };
  return {
    size: [W, H] as const,
    /** Pixels of the wall across the last picture. */
    wide: fw,
    upright,
    mark: made.mark ? move(made.mark) : null,
    titles: made.titles.map(move),
    rows: made.rows.map(move),
    address: made.address ? move(made.address) : null,
    group,
    middle: [
      x0 + made.w / 2 + rest * 0.2,
      y0 + made.h / 2 + rest * 0.42,
    ] as const,
    height,
    low: height * flat,
    /** Share of the last picture that the box around logo, sentence and address covers. */
    fill: (made.w * made.h) / (fw * fh),
    /** How much of the width and of the height of the last picture the group takes. */
    takes: [made.w / fw, made.h / fh] as const,
  };
};
