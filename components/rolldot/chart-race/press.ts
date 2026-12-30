import type { Film, Part } from "./film";
import { measure, type Printed, printPage } from "./print";

export type Print = NonNullable<Part["print"]>;
type Line = {
  text: string;
  cap: number;
  x?: number;
  y?: number;
  hold?: Printed["hold"];
  mono?: boolean;
};
type Page = {
  sheet: 0 | 1;
  lines: Printed[];
  seam?: readonly [number, number, number];
};

/** Letters and signs a figure on a sign is made of, each on a square of its own. */
export type Glyph = { page: number; wide: number };
/** Height of a figure as a share of that square, and how wide all ten of them are. */
export const FIGURE = 0.74;
const DIGIT = 0.625;

const SPACING = -0.02;

/** Sets everything that is printed in the scene: long lines on one sheet, small things and single signs on the other. */
export class Press {
  private readonly pages: Page[] = [];
  private readonly count: [number, number] = [0, 0];
  private readonly glyphs = new Map<string, Glyph>();
  private readonly known = new Map<string, Print>();
  private readonly sizes: readonly [
    readonly [number, number],
    readonly [number, number],
  ];
  constructor(
    private readonly sans: (size: number) => string,
    private readonly mono: (size: number) => string,
    fine: boolean,
  ) {
    this.sizes = [fine ? [2048, 512] : [1024, 256], [256, 256]];
  }
  /** How wide a line is for every unit of cap height. */
  width(text: string, mono = false) {
    const m = measure(text, mono ? this.mono : this.sans, mono ? 0 : SPACING);
    return (m.left + m.right) / m.cap;
  }
  /** A field `wide` units wide with some lines on it: four times as wide as high on the first sheet, square on the second. */
  page(sheet: 0 | 1, wide: number, lines: Line[]): Print {
    const key = JSON.stringify([sheet, wide, lines]);
    const old = this.known.get(key);
    if (old) return old;
    const [w, h] = this.sizes[sheet];
    const px = w / wide;
    this.pages.push({
      sheet,
      lines: lines.map((l) => {
        const font = l.mono ? this.mono : this.sans;
        const spacing = l.mono ? 0 : SPACING;
        return {
          text: l.text,
          font,
          size: (l.cap / measure("0", font, 0).cap) * px,
          spacing,
          x: w / 2 + (l.x ?? 0) * px,
          hold: l.hold ?? "middle",
          base: h / 2 - (l.y ?? 0) * px + (l.cap * px) / 2,
        };
      }),
    });
    const made: Print = {
      sheet,
      page: this.count[sheet]++,
      half: [wide / 2, (wide * h) / w / 2],
    };
    this.known.set(key, made);
    return made;
  }
  /** A row of stitches across a square field: each `thin` across and `long` along, `step` apart. */
  seam(wide: number, thin: number, long: number, step: number): Print {
    this.pages.push({
      sheet: 1,
      lines: [],
      seam: [thin / wide, long / wide, step / wide],
    });
    return { sheet: 1, page: this.count[1]++, half: [wide / 2, wide / 2] };
  }
  glyph(sign: string): Glyph {
    let g = this.glyphs.get(sign);
    if (!g) {
      const { low, cap: high } = measure("0", this.sans, 0);
      // Figures that hang below the line get smaller and move up, so that none is cut off by the sign.
      const cap = FIGURE / (1 + low / high);
      const wide = /\d/.test(sign)
        ? DIGIT * (cap / FIGURE)
        : /[.,]/.test(sign)
          ? 0.23
          : sign === " "
            ? 0.16
            : this.width(sign) * cap + 0.075;
      g = {
        page: this.page(1, 1, [{ text: sign, cap, y: (FIGURE - cap) / 2 }])
          .page,
        wide,
      };
      this.glyphs.set(sign, g);
    }
    return g;
  }
  run(film: Film) {
    const paper = document.createElement("canvas");
    for (const sheet of [0, 1] as const) {
      const [w, h] = this.sizes[sheet];
      [paper.width, paper.height] = [w, h];
      film.sheet(sheet, w, h, this.count[sheet]);
      let k = 0;
      for (const p of this.pages) {
        if (p.sheet !== sheet) continue;
        printPage(paper, p.lines);
        const c = p.seam ? paper.getContext("2d") : null;
        if (c && p.seam) {
          const [thin, long, step] = p.seam;
          const many = Math.floor((0.94 - long) / step);
          for (let j = 0; j <= many; j++)
            c.fillRect(
              w * (0.5 - thin / 2),
              h * (0.5 + (j - many / 2) * step - long / 2),
              w * thin,
              h * long,
            );
        }
        film.print(sheet, k++, paper);
      }
      film.dry(sheet);
    }
  }
}
