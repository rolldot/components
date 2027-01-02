import { type CSSProperties, useId, useMemo } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  ProductStage,
  type useProductMotion,
} from "@/lib/rolldot/product-motion";
import type { responseLines } from "./timeline";

/** Dark and light: one sheet of brushed metal that fills the frame. */
export const PLATE = [
  "radial-gradient(ellipse 125% 135% at 26% -8%, #525251, #323231 40%, #1f1f1f 74%, #141414)",
  "radial-gradient(ellipse 125% 135% at 26% -8%, #fff, #ecebea 42%, #cfcecc 76%, #bab9b7)",
];

type Rows = ReturnType<typeof responseLines>;
type Word = Rows[number][number];

/** The share of the type size a letter takes. Nothing is measured, so the lines break the same everywhere. */
const letter = (char: string) =>
  /[\u1100-\uffdc]|\p{Extended_Pictographic}/u.test(char)
    ? 1
    : /[ijlI.,:;'’!|]/.test(char)
      ? 0.24
      : /[frt1()[\]/\-“”"]/.test(char)
        ? 0.38
        : /[mwMW%@&]/.test(char)
          ? 0.86
          : /[A-Z]/.test(char)
            ? 0.68
            : 0.54;
const run = (text: string) =>
  Array.from(text).reduce((sum, char) => sum + letter(char), 0);
const SPACE = 0.18;
/** Room for the number in front of a row. */
const GUTTER = 1.3;

/** One word, or a piece of a word too long for a line, with its place on the plate. */
interface Piece {
  word: Word;
  text: string;
  x: number;
  width: number;
  /** The part of the word it covers. */
  from: number;
  to: number;
}

/** Breaks one row into lines. */
function breakRow(words: Rows[number], size: number, measure: number) {
  const gutter = size * GUTTER;
  const lines: Piece[][] = [[]];
  let x = gutter;
  for (const word of words) {
    const chars = Array.from(word.label);
    const all = run(word.label) || 1;
    for (let i = 0; i < chars.length; ) {
      const weight = size * (word.bold ? 1.03 : 1);
      let end = i;
      let width = 0;
      while (
        end < chars.length &&
        (end === i || width + letter(chars[end]) * weight <= measure - gutter)
      )
        width += letter(chars[end++]) * weight;
      if (x > gutter && x + width > measure) {
        lines.push([]);
        x = gutter;
      }
      lines[lines.length - 1].push({
        word,
        text: chars.slice(i, end).join(""),
        x,
        width,
        from: run(chars.slice(0, i).join("")) / all,
        to: run(chars.slice(0, end).join("")) / all,
      });
      x += width + size * SPACE;
      i = end;
    }
  }
  return lines;
}

/** Breaks all rows for one type size. The lines of a row come out about equally long, so no word is left alone. */
function setType(rows: Rows, size: number, measure: number) {
  const line = size * 1.26;
  const pad = size * 0.4;
  let y = 0;
  const blocks = rows.map((words) => {
    const top = y;
    let lines = breakRow(words, size, measure);
    const whole = lines.flat().length;
    for (let share = 0.96; share > 0.5; share -= 0.04) {
      const tighter = breakRow(words, size, measure * share);
      if (tighter.length > lines.length || tighter.flat().length > whole) break;
      lines = tighter;
    }
    y += lines.length * line + pad * 2;
    return { top, lines };
  });
  return { size, gutter: size * GUTTER, line, pad, blocks, height: y };
}

/** Scratches of the brush, spread evenly without chance, so each render draws the same ones. */
const scratches = (reach: number, x: number, y: number) =>
  Array.from({ length: 460 }, (_, i) => {
    const [a, b, c] = [0.6180339, 0.7548777, 0.5698403].map((s) => (i * s) % 1);
    return `M${(x + (a * 2.2 - 1.25) * reach).toFixed(1)} ${(y + (b * 2 - 1) * reach).toFixed(1)}h${(reach * (0.05 + 0.42 * c * c)).toFixed(1)}`;
  }).join("");

export function Plate({
  scene,
  text,
  rows,
  words,
  title,
  width,
  sheet,
}: {
  scene: ReturnType<typeof useProductMotion>;
  text: string;
  rows: Rows;
  words: {
    start: number;
    end: number;
    progress: (frame: number) => number;
  }[];
  title: string;
  width: number;
  /** A background of your own stays visible around the plate, which then ends inside the frame. */
  sheet: boolean;
}) {
  const { frame, dark, color, accent } = scene;
  const id = `plate${useId().replace(/\W/g, "")}`;
  const tall = scene.width < scene.height * 1.2;
  const wide = tall ? 520 : Math.max(520, width);
  const view = wide / (sheet ? 0.8 : 0.88);
  const rim = wide * 0.055;
  const head = 78;
  const room =
    ((view * scene.height) / scene.width) * (sheet ? 0.72 : 0.84) - head;
  // The largest type that leaves all rows in the frame, without cutting a word in two if possible.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the rows follow from the text
  const type = useMemo(() => {
    const sizes = Array.from({ length: 25 }, (_, i) =>
      setType(rows, 66 - i * 2, wide * 0.97),
    ).filter(({ height, size }) => height <= room || size === 18);
    return (
      sizes.find(({ blocks }) =>
        blocks.every(({ lines }) =>
          lines.flat().every((piece) => piece.text === piece.word.label),
        ),
      ) ?? sizes[0]
    );
  }, [text, wide, room]);
  const { size, gutter, line, pad, blocks } = type;
  const high = head + type.height;
  const pieces = blocks.flatMap(({ top, lines }) =>
    lines.flatMap((list, i) =>
      list.map((piece) => ({
        ...piece,
        y: head + top + pad + (i + 0.5) * line,
      })),
    ),
  );
  const done = (piece: Piece, at: number) =>
    motionClamp(
      (words[piece.word.index].progress(at) - piece.from) /
        (piece.to - piece.from),
    );
  /** The piece under the writing head, and where on the plate the head is. */
  const headAt = (at: number) => {
    let current = 0;
    for (let i = 1; i < pieces.length; i++)
      if (done(pieces[i], at) > 0) current = i;
    const piece = pieces[current];
    return piece
      ? {
          current,
          x: piece.x + piece.width * done(piece, at),
          y: piece.y,
        }
      : { current, x: gutter, y: head + pad + line / 2 };
  };
  const end = words.reduce((last, word) => Math.max(last, word.end), 0);

  // The camera rides along with the head: close enough to read each word, and swinging back at the end of a line.
  // The less time a line has, the more of it stays in the picture.
  const count = blocks.reduce((sum, block) => sum + block.lines.length, 0);
  const pace = motionClamp((end - (words[0]?.start ?? 0)) / count / 20);
  const close = Math.max(1.14, Math.min(62 / size, tall ? 1.3 : 2.7));
  const near = 1 + ((close * view * 0.88) / wide - 1) * pace;
  const edge = view / near / 2 - (view - wide) / 2;
  let [x, y] = [0, 0];
  const reach = 11;
  for (let i = -reach; i <= reach; i++) {
    const share = (reach + 1 - Math.abs(i)) / (reach + 1) ** 2;
    const at = headAt(frame + i);
    x += share * Math.max(edge, Math.min(at.x + size, wide - edge));
    y += share * at.y;
  }
  const back = motionEase((frame - end + 8) / 36);
  x += (wide / 2 - x) * back;
  y += (high / 2 - y) * back;

  const now = headAt(frame);
  const finished = words.every((word) => frame >= word.end);
  const burning = 1 - motionClamp((frame - end) / 12);
  const pulse = 0.88 + 0.12 * Math.cos(frame * 0.9);
  const glow = size * 3.6;
  const deep = sheet ? (high + rim * 2) / 0.9 : high / 0.86;
  const unit = Math.min(scene.width / view, scene.height / deep);
  const far = Math.max(scene.width, scene.height) / (unit * scene.scale);
  const lines = useMemo(
    () => scratches(far, wide / 2, high / 2),
    [far, wide, high],
  );
  const groove: CSSProperties = {
    height: 1.5,
    background: dark ? "#00000080" : "#00000026",
    boxShadow: `0 1.5px 0 ${dark ? "#ffffff1f" : "#fff"}`,
  };
  const quiet = `color-mix(in srgb, ${color} 74%, transparent)`;

  return (
    <ProductStage
      scene={scene}
      zoom={near ** (1 - back)}
      designWidth={view}
      designHeight={deep}
    >
      <div
        style={{
          position: "relative",
          width: wide,
          height: high,
          letterSpacing: "-.02em",
          transform: `translate(${wide / 2 - x}px,${high / 2 - y}px)${scene.glide(true)}`,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: -rim,
            ...(sheet && {
              overflow: "hidden",
              borderRadius: 26,
              background: PLATE[dark ? 0 : 1],
              boxShadow: dark
                ? "inset 0 2px 0 #ffffff4d, inset 0 0 0 1px #ffffff1a, 0 34px 60px -8px #00000099"
                : "inset 0 2px 0 #fff, inset 0 0 0 1px #0000000d, 0 34px 60px -8px #0000004d",
            }),
          }}
        >
          <div style={{ position: "absolute", left: rim, top: rim }}>
            <svg
              aria-hidden="true"
              width="1"
              height="1"
              fill="none"
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                overflow: "visible",
              }}
            >
              <defs>
                <radialGradient
                  id={id}
                  gradientUnits="userSpaceOnUse"
                  cx={now.x}
                  cy={now.y}
                  r={glow * 1.1}
                >
                  <stop stopColor={accent} />
                  <stop offset="1" stopColor={accent} stopOpacity="0" />
                </radialGradient>
              </defs>
              <path
                d={lines}
                stroke={dark ? "#fff" : "#000"}
                strokeWidth="0.8"
                opacity={dark ? 0.075 : 0.07}
              />
              <path
                d={lines}
                stroke={`url(#${id})`}
                strokeWidth="0.9"
                opacity={burning * (dark ? 0.7 : 0.45)}
              />
            </svg>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: glow * 2,
                height: glow * 1.5,
                background: `radial-gradient(closest-side, ${accent}, transparent)`,
                opacity: burning * pulse * (dark ? 0.32 : 0.15),
                transform: `translate(${now.x}px,${now.y}px) translate(-50%,-50%)`,
              }}
            />
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            inset: "0 0 auto",
            display: "flex",
            alignItems: "center",
            gap: 14,
            height: head - 16,
            fontSize: 28,
          }}
        >
          <svg
            aria-hidden="true"
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0 }}
          >
            <path d="M12 20h9M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4" />
          </svg>
          <span style={{ ...motionClip, fontWeight: 620 }}>{title}</span>
          <span
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 21,
              color: quiet,
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: finished ? color : accent,
                opacity: finished ? 1 : pulse,
              }}
            />
            {finished ? "Ready" : "Writing"}
          </span>
        </div>
        {blocks.map(({ top, lines: list }, row) => {
          const first = list[0][0];
          const begun = first
            ? motionClamp((frame - words[first.word.index].start) / 8)
            : 0;
          return (
            <div
              key={row}
              style={{
                position: "absolute",
                left: 0,
                top: head + top,
                width: wide,
              }}
            >
              <div style={groove} />
              {list.map((line_, i) => (
                <div
                  key={i}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: pad + i * line,
                    height: line,
                    lineHeight: `${line}px`,
                    fontSize: size,
                    whiteSpace: "nowrap",
                  }}
                >
                  <span
                    style={{
                      display: "inline-block",
                      width: gutter,
                      fontSize: Math.max(13, size * 0.44),
                      fontVariantNumeric: "tabular-nums",
                      letterSpacing: 0,
                      color: quiet,
                      opacity: 0.45 + 0.55 * begun,
                    }}
                  >
                    {i === 0 && String(row + 1).padStart(2, "0")}
                  </span>
                  {line_.map((piece, j) => {
                    const place = pieces.findIndex(
                      (one) => one.word === piece.word && one.x === piece.x,
                    );
                    const p = done(piece, frame);
                    const here = place === now.current && burning > 0;
                    if (p <= 0 && !here) return null;
                    const word = words[piece.word.index];
                    const heat = 1 - motionClamp((frame - word.end) / 26);
                    const tone = piece.word.bold ? color : quiet;
                    const hot = dark
                      ? `color-mix(in srgb, #fff ${Math.max(0, heat - 0.75) * 260}%, ${accent})`
                      : accent;
                    // The box is wider than the word, or the glow of its letters would end in a straight line.
                    const cut = `linear-gradient(90deg, #000 calc(.5em + ${p} * (100% - .8em) - .2em), transparent calc(.5em + ${p} * (100% - .8em)))`;
                    return (
                      <span key={j}>
                        {j > 0 && " "}
                        <span
                          style={{
                            position: "relative",
                            display: "inline-block",
                          }}
                        >
                          <span
                            style={{
                              fontWeight: piece.word.bold ? 660 : 500,
                              color:
                                heat > 0
                                  ? `color-mix(in srgb, ${hot} ${heat * 100}%, ${tone})`
                                  : tone,
                              textShadow: `0 ${size * 0.03}px 0 ${dark ? "#00000073" : "#ffffffc0"}${heat > 0 ? `, 0 0 ${size * 0.4}px color-mix(in srgb, ${accent} ${heat * 85}%, transparent)` : ""}`,
                              ...(p < 1 && {
                                display: "inline-block",
                                padding: "0 .5em",
                                margin: "0 -.5em",
                                maskImage: cut,
                                WebkitMaskImage: cut,
                              }),
                            }}
                          >
                            {piece.text}
                          </span>
                          {here && (
                            <span
                              style={{
                                position: "absolute",
                                left: `${p * 100}%`,
                                top: line * 0.12,
                                width: size * 0.075,
                                height: line * 0.76,
                                borderRadius: size,
                                background: dark ? "#fff" : accent,
                                boxShadow: `0 0 ${size * 0.16}px ${size * 0.03}px ${accent}, 0 0 ${size * 0.8}px ${size * 0.1}px ${accent}`,
                                opacity: burning * pulse,
                              }}
                            />
                          )}
                        </span>
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </ProductStage>
  );
}
