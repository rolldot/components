import { clamp, type Point } from "./curve";
import { sheet } from "./glass";
import type { Cap, Holder, Plan } from "./plan";
import { noise, weave } from "./wall";

export const metal = (dark: boolean) =>
  dark ? ["#a2a5ab", "#414347", "#17181a"] : ["#ffffff", "#a9abaf", "#56585c"];

/** The rubber cap at the end of a tube, drawn from the glass outward. */
export function capOf(pen: CanvasRenderingContext2D, c: Cap, dark: boolean) {
  const r = c.r;
  pen.save();
  pen.translate(...c.at);
  pen.rotate(c.angle);
  // The light comes from above, whichever way the cap points.
  if (Math.cos(c.angle) < 0) pen.scale(1, -1);
  const body = pen.createLinearGradient(0, -r, 0, r);
  for (const [at, tone] of dark
    ? ([
        [0, "#2a2b2e"],
        [0.16, "#55575c"],
        [0.3, "#2b2c2f"],
        [0.75, "#0b0b0c"],
        [1, "#1a1b1d"],
      ] as const)
    : ([
        [0, "#4c4e52"],
        [0.16, "#8b8d92"],
        [0.32, "#4a4c50"],
        [0.75, "#1d1e20"],
        [1, "#35373a"],
      ] as const))
    body.addColorStop(at, tone);
  pen.fillStyle = body;
  // Gland, body, collar.
  pen.beginPath();
  pen.roundRect(50, -r * 0.5, 22, r, 4);
  pen.fill();
  pen.beginPath();
  pen.roundRect(-10, -r, 66, r * 2, [4, r * 0.6, r * 0.6, 4]);
  pen.fill();
  pen.beginPath();
  pen.roundRect(-14, -r * 1.08, 12, r * 2.16, 3);
  pen.fill();
  for (const x of [8, 18, 28, 38]) {
    pen.fillStyle = "#0008";
    pen.fillRect(x, -r * 0.99, 3.4, r * 1.98);
    pen.fillStyle = dark ? "#ffffff1c" : "#ffffff38";
    pen.fillRect(x + 3.4, -r * 0.99, 1.1, r * 1.5);
  }
  pen.restore();
}

/** The flat foot of a holder, screwed to the wall behind the glass. */
export function footOf(
  pen: CanvasRenderingContext2D,
  [x, y]: Point,
  r: number,
  dark: boolean,
) {
  const g = pen.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, dark ? "#54565a" : "#b3b5b9");
  g.addColorStop(1, dark ? "#242527" : "#6f7175");
  pen.fillStyle = g;
  pen.beginPath();
  pen.arc(x, y, r, 0, 7);
  pen.fill();
  pen.lineWidth = 1.2;
  pen.strokeStyle = dark ? "#85888e" : "#f4f5f6";
  pen.beginPath();
  pen.arc(x, y, r - 0.8, 2.5, 5.4);
  pen.stroke();
  pen.strokeStyle = "#0009";
  pen.beginPath();
  pen.arc(x, y, r - 0.4, 5.6, 8.6);
  pen.stroke();
}

/** A steel button. */
export function buttonOf(
  pen: CanvasRenderingContext2D,
  [x, y]: Point,
  r: number,
  dark: boolean,
) {
  const [light, mid, deep] = metal(dark);
  const g = pen.createRadialGradient(
    x - r * 0.35,
    y - r * 0.4,
    r * 0.05,
    x,
    y,
    r,
  );
  g.addColorStop(0, light);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, deep);
  pen.fillStyle = g;
  pen.beginPath();
  pen.arc(x, y, r, 0, 7);
  pen.fill();
  pen.strokeStyle = "#0006";
  pen.lineWidth = 1;
  pen.stroke();
}
export function wireOf(
  pen: CanvasRenderingContext2D,
  h: Holder,
  dark: boolean,
) {
  pen.save();
  pen.translate(...h.at);
  pen.rotate(h.angle);
  const q = h.r + 2.2;
  const g = pen.createLinearGradient(0, -q, 0, q);
  for (const [at, tone] of dark
    ? ([
        [0, "#8e9197"],
        [0.2, "#f0f2f5"],
        [0.42, "#4d5055"],
        [1, "#0d0d0e"],
      ] as const)
    : ([
        [0, "#c9ccd1"],
        [0.2, "#ffffff"],
        [0.45, "#85888d"],
        [1, "#3a3c40"],
      ] as const))
    g.addColorStop(at, tone);
  pen.strokeStyle = g;
  pen.lineCap = "round";
  pen.lineWidth = 2.3;
  for (const x of [-5.5, -1.2, 3.1]) {
    pen.beginPath();
    pen.moveTo(x - 1, -q);
    pen.quadraticCurveTo(x + 2.4, 0, x + 1, q);
    pen.stroke();
  }
  pen.restore();
}

/** What is painted on the concrete: the lines and the numbers of the axes. */
export function chalk(
  plan: Plan,
  pen: CanvasRenderingContext2D,
  font: string,
  ink: string,
) {
  pen.fillStyle = ink;
  for (const { y } of plan.ticks) {
    const n = 230;
    const [from, to] = [plan.x0 - 14, plan.x1 + 14];
    for (let i = 0; i < n; i++) {
      pen.globalAlpha = 0.2 * clamp(0.62 + 0.75 * noise(i / 2.3, y / 9));
      pen.fillRect(
        from + ((to - from) * i) / n,
        y - 1,
        (to - from) / n + 0.2,
        2,
      );
    }
  }
  pen.globalAlpha = 0.94;
  pen.textBaseline = "middle";
  pen.font = `600 ${plan.tickSize}px ${font}`;
  pen.textAlign = "left";
  for (const { y, text } of plan.ticks) pen.fillText(text, plan.tickX, y + 1);
  pen.textAlign = "center";
  pen.font = `600 ${plan.labelSize}px ${font}`;
  for (const { x, text } of plan.labels) pen.fillText(text, x, plan.labelY);
  // The paint did not reach into every pore.
  const dots = sheet(160, 160);
  for (let i = 0; i < 620; i++) {
    dots.globalAlpha = 0.25 + 0.6 * Math.abs(noise(i * 1.7, 5.5));
    const r = 0.5 + 1.3 * Math.abs(noise(i * 2.9, 8.5)) ** 2;
    dots.fillRect(
      ((i * 97.3) % 160) + noise(i, 1.5),
      ((i * 61.7) % 160) + noise(i, 2.5),
      r,
      r,
    );
  }
  const pattern = pen.createPattern(dots.canvas, "repeat");
  if (!pattern) return;
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = "destination-out";
  pen.fillStyle = pattern;
  pen.fillRect(-plan.vw, -plan.vh, plan.vw * 3, plan.vh * 3);
}

/** The transformer: a painted steel housing with the title, two lamps and vents. */
export function housing(
  plan: Plan,
  density: number,
  font: string,
  ink: string,
  dark: boolean,
) {
  const { box } = plan;
  const room = 8;
  const pen = sheet((box.w + 2 * room) * density, (box.h + 2 * room) * density);
  pen.scale(density, density);
  pen.translate(room, room);
  const { w, h } = box;
  const paint = pen.createLinearGradient(0, 0, w * 0.35, h * 1.5);
  for (const [at, tone] of dark
    ? ([
        [0, "#5a5c60"],
        [0.45, "#3a3c3f"],
        [1, "#222325"],
      ] as const)
    : ([
        [0, "#fbfaf8"],
        [0.6, "#e3e1dd"],
        [1, "#c6c4c0"],
      ] as const))
    paint.addColorStop(at, tone);
  const shape = (d: number, r = 15) => {
    pen.beginPath();
    pen.roundRect(d, d, w - 2 * d, h - 2 * d, r - d * 0.6);
  };
  pen.fillStyle = paint;
  shape(0);
  pen.fill();
  pen.save();
  pen.clip();
  // Orange peel of the paint.
  for (let i = 0; i < (w * h) / 26; i++) {
    const [x, y] = [
      (i * 73.13) % w,
      (i * 41.77 + Math.floor((i * 73.13) / w) * 3.1) % h,
    ];
    pen.fillStyle = i % 2 ? "#ffffff" : "#000000";
    pen.globalAlpha = (dark ? 0.05 : 0.035) * Math.abs(noise(i * 0.91, 3.5));
    pen.beginPath();
    pen.arc(x, y, 1.1 + noise(i * 1.3, 6.5) * 0.7, 0, 7);
    pen.fill();
  }
  pen.globalAlpha = 1;
  pen.restore();
  pen.lineWidth = 2.2;
  const rim = pen.createLinearGradient(0, 0, w * 0.2, h);
  rim.addColorStop(0, dark ? "#ffffff8c" : "#ffffff");
  rim.addColorStop(0.55, dark ? "#ffffff1f" : "#ffffffb0");
  rim.addColorStop(1, dark ? "#00000080" : "#0000003a");
  pen.strokeStyle = rim;
  shape(1.1);
  pen.stroke();
  pen.strokeStyle = dark ? "#0000004d" : "#00000017";
  pen.lineWidth = 1.4;
  shape(9, 15);
  pen.stroke();
  // Screws.
  const [light, mid, deep] = metal(dark);
  [
    [26, 26],
    [w - 26, 26],
    [26, h - 26],
    [w - 26, h - 26],
  ].forEach(([x, y], i) => {
    pen.fillStyle = "#0007";
    pen.beginPath();
    pen.arc(x + 0.8, y + 1.4, 8.6, 0, 7);
    pen.fill();
    const g = pen.createRadialGradient(x - 2.6, y - 3, 0, x, y, 8);
    g.addColorStop(0, light);
    g.addColorStop(0.6, mid);
    g.addColorStop(1, deep);
    pen.fillStyle = g;
    pen.beginPath();
    pen.arc(x, y, 7.6, 0, 7);
    pen.fill();
    pen.save();
    pen.translate(x, y);
    pen.rotate(0.5 + i * 1.1);
    pen.fillStyle = "#000b";
    pen.fillRect(-6, -1.1, 12, 2.2);
    pen.restore();
  });
  // Vents.
  for (let i = 0; i < box.vents; i++) {
    const x = w - 62 - 19 * i;
    const g = pen.createLinearGradient(x, 0, x + 9, 0);
    g.addColorStop(0, dark ? "#000000" : "#6f6e6c");
    g.addColorStop(0.72, dark ? "#111213" : "#98968f");
    g.addColorStop(1, dark ? "#77797d" : "#ffffff");
    pen.fillStyle = g;
    pen.beginPath();
    pen.roundRect(x, h * 0.25, 9, h * 0.5, 4.5);
    pen.fill();
  }
  pen.translate(-box.x, -box.y);
  pen.fillStyle = ink;
  pen.font = `600 ${box.titleSize}px ${font}`;
  if ("letterSpacing" in pen) pen.letterSpacing = `${-0.022 * box.titleSize}px`;
  box.title.forEach((line, i) => {
    pen.fillText(line, box.x + 53, box.titleY + i * box.titleSize * 1.12);
  });
  if ("letterSpacing" in pen) pen.letterSpacing = "0px";
  pen.font = `500 ${box.nameSize}px ${font}`;
  box.names.forEach((name, i) => {
    const x = box.lamps[i];
    const y = box.nameY - box.nameSize * 0.35;
    pen.fillStyle = ink;
    pen.fillText(name, x + 30, box.nameY);
    // The ring of the lamp and its lens, off.
    const ring = pen.createLinearGradient(x - 18, y - 18, x + 14, y + 18);
    ring.addColorStop(0, light);
    ring.addColorStop(0.5, mid);
    ring.addColorStop(1, deep);
    pen.fillStyle = ring;
    pen.beginPath();
    pen.arc(x, y, 18.5, 0, 7);
    pen.fill();
    pen.fillStyle = "#070708";
    pen.beginPath();
    pen.arc(x, y, 15.4, 0, 7);
    pen.fill();
    const lens = pen.createRadialGradient(x - 4, y - 5, 0, x, y, 14);
    lens.addColorStop(0, dark ? "#55585d" : "#8a8c90");
    lens.addColorStop(0.5, dark ? "#26282b" : "#55575a");
    lens.addColorStop(1, dark ? "#0e0f10" : "#2a2b2d");
    pen.fillStyle = lens;
    pen.beginPath();
    pen.arc(x, y, 13.8, 0, 7);
    pen.fill();
  });
  return {
    canvas: pen.canvas,
    x: box.x - room,
    y: box.y - room,
    w: w + 2 * room,
    h: h + 2 * room,
  };
}

/** Sand in the concrete, too fine for the picture of the whole wall. It shows when the camera comes close. */
let sandy: HTMLCanvasElement | undefined;
export function sand(pen: CanvasRenderingContext2D) {
  if (!sandy) {
    const n = 384;
    const tile = sheet(n, n);
    const image = tile.createImageData(n, n);
    const grains = weave(n, [
      [0.6, 319, 11],
      [0.5, 142, 60],
    ]);
    const pixels = new Uint32Array(image.data.buffer);
    for (let i = 0; i < n * n; i++) {
      const v = grains[i];
      const a = Math.min(1, Math.abs(v) ** 1.3 * (v > 0 ? 0.5 : 0.85));
      pixels[i] = (((255 * a) << 24) | (v > 0 ? 0xffffff : 0)) >>> 0;
    }
    tile.putImageData(image, 0, 0);
    sandy = tile.canvas;
  }
  return pen.createPattern(sandy, "repeat");
}
