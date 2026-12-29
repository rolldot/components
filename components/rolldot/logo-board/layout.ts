/**
 * Sets logos of any shape on a board of equal cells: how many cells across and
 * down for a count and a format, and how large each logo stands in its cell.
 * Nothing here is set by hand for a particular logo.
 *
 * The measures of a logo are in ems: the type size the word marks are set in.
 * A picture comes with the height that makes its letters as tall as theirs.
 */

export type Piece = {
  /** How wide it is, in ems. */
  wide: number;
  /** How far it reaches above and below the line it stands on, in ems. */
  rise: number;
  drop: number;
};

export type Box = { x: number; y: number; w: number; h: number };

export type Setting = {
  /** The type size the logos share, in pixels. A logo too wide for its cell is set smaller. */
  em: number;
  /** One box per piece, in the order given. */
  boxes: Box[];
  /** Every cell of the board, row by row. There may be more cells than pieces. */
  cells: Box[];
  cols: number;
  rows: number;
  /** The whole board. */
  block: Box;
};

/** What of a cell a logo may take, across and down. The rest is the quiet around it. */
const FIT = [0.8, 0.44] as const;
/** A logo wider than this many ems is a long one: it does not set the size of the others. */
const LONG = 5.5;

/**
 * Cells across and down. A wide picture has two rows from four logos on and three from nine,
 * a square one about as many rows as columns, an upright one two columns.
 */
export const boardOf = (count: number, aspect: number) => {
  const n = Math.max(1, count);
  if (aspect < 0.8) {
    const cols = Math.min(2, n);
    return [cols, Math.ceil(n / cols)] as const;
  }
  const rows =
    aspect < 1.3
      ? Math.ceil(Math.sqrt(n))
      : n < 4
        ? 1
        : n < 9
          ? 2
          : Math.max(3, Math.ceil(n / 5));
  return [Math.ceil(n / rows), rows] as const;
};

export const set = ({
  pieces,
  field,
  aspect,
  small,
}: {
  pieces: readonly Piece[];
  /** Where the board stands. It fills this. */
  field: Box;
  /** Of the picture, not of the field. */
  aspect: number;
  /** How far up the small letters reach, in ems: a logo is centred on the middle of them. */
  small: number;
}): Setting => {
  const [cols, rows] = boardOf(pieces.length, aspect);
  const [w, h] = [field.w / cols, field.h / rows];
  const cells = Array.from({ length: cols * rows }, (_, i) => ({
    x: field.x + (i % cols) * w,
    y: field.y + Math.floor(i / cols) * h,
    w,
    h,
  }));
  // One size for all of them: the one the tallest fits at, and the one the widest fits at across.
  // A long name does not make the others small: it alone is set as small as its cell asks for.
  const across = pieces.map((piece) => (FIT[0] * w) / piece.wide);
  const high = Math.max(...pieces.map((piece) => piece.rise + piece.drop), 1);
  const widest = Math.max(...pieces.map((piece) => piece.wide), 1);
  const em = Math.min(
    (FIT[1] * h) / high,
    (FIT[0] * w) / Math.min(widest, LONG),
  );
  const boxes = pieces.map((piece, i) => {
    const cell = cells[i] ?? field;
    const own = Math.min(em, across[i] ?? em);
    const line = cell.y + cell.h / 2 + (small * own) / 2;
    return {
      x: cell.x + (cell.w - piece.wide * own) / 2,
      y: line - piece.rise * own,
      w: piece.wide * own,
      h: (piece.rise + piece.drop) * own,
    };
  });
  return { em, boxes, cells, cols, rows, block: field };
};
