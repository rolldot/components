import type { LogoSize } from "./layout";

export type Logo = LogoSize & {
  src: string;
  /** The colour it throws on the wall around it. */
  glow: string | null;
};

/** A path, an address or the source of an SVG, as something an image can load. */
export const sourceOf = (logo: string) => {
  const svg = logo.trim();
  if (!svg.startsWith("<")) return logo;
  const named = /<svg[^>]*\sxmlns\s*=/.test(svg)
    ? svg
    : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(named)}`;
};

const load = (src: string, shared: boolean) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    // Only a logo that may be read can be measured.
    if (shared) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("not found"));
    img.src = src;
  });

/** Looks at the pixels: where the drawing starts and ends, how wide the symbol in front of the name is, and which colour it has. */
export const readLogo = async (logo: string): Promise<Logo> => {
  const src = sourceOf(logo);
  const img = await load(src, true).catch(() => load(src, false));
  const file = [img.naturalWidth || 300, img.naturalHeight || 150] as const;
  const [w, h] = file;
  const plain: Logo = {
    src,
    file,
    ink: { x: 0, y: 0, w, h },
    symbol: w / h > 1.6 ? h * 1.2 : w,
    glow: null,
  };

  const k = Math.min(240 / h, 4000 / w);
  const [cw, ch] = [w, h].map((v) => Math.max(1, Math.round(v * k))) as [
    number,
    number,
  ];
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) return plain;
  let data: Uint8ClampedArray;
  try {
    c.drawImage(img, 0, 0, cw, ch);
    data = c.getImageData(0, 0, cw, ch).data;
  } catch {
    return plain;
  }

  const filled = new Uint32Array(cw);
  let [top, bottom, left, right] = [ch, -1, cw, -1];
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      if ((data[(y * cw + x) * 4 + 3] ?? 0) < 40) continue;
      filled[x] = (filled[x] ?? 0) + 1;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  if (right < left) return plain;
  const [iw, ih] = [right - left + 1, bottom - top + 1];

  // The symbol ends at the widest gap that leaves something of a symbol's shape on its left.
  let end = right + 1;
  if (iw / ih > 1.6) {
    let widest = 0;
    let from = -1;
    for (let x = left; x <= right; x++) {
      if (filled[x]) {
        const shape = (from - left) / ih;
        // Letters have about the same gaps. Then the first one counts.
        if (from > 0 && x - from > widest * 1.2 && shape > 0.3 && shape < 2.4) {
          widest = x - from;
          end = from;
        }
        from = -1;
      } else if (from < 0) from = x;
    }
    if (!widest) end = Math.min(right + 1, left + Math.round(ih * 1.2));
  }

  let [r, g, b, weight] = [0, 0, 0, 0];
  for (let y = top; y <= bottom; y += 2)
    for (let x = left; x < end; x += 2) {
      const i = (y * cw + x) * 4;
      if ((data[i + 3] ?? 0) < 200) continue;
      const [pr, pg, pb] = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
      // Strong colours count more than white or grey.
      const s = 0.02 + (Math.max(pr, pg, pb) - Math.min(pr, pg, pb)) / 255;
      r += pr * s;
      g += pg * s;
      b += pb * s;
      weight += s;
    }
  return {
    src,
    file,
    ink: { x: left / k, y: top / k, w: iw / k, h: ih / k },
    symbol: (end - left) / k,
    glow: weight
      ? `rgb(${[r, g, b].map((v) => Math.round(v / weight)).join(" ")})`
      : null,
  };
};
