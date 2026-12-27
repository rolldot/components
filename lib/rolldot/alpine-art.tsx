"use client";
import { useLayoutEffect, useRef } from "react";
import { fill } from "@/lib/rolldot/mobile-scene";

// Painted at a fixed density. All geometry and grain are deterministic across seeks.
type Art = {
  f: number;
  warm?: boolean;
  crossing?: boolean;
  coast?: boolean;
  night?: boolean;
};
function paint(
  c: CanvasRenderingContext2D,
  { f, warm, crossing, night, coast }: Art,
) {
  let seed = 1739;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const gradient = (y: number, h: number, ...colors: string[]) => {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => {
      g.addColorStop(i / (colors.length - 1), v);
    });
    return g;
  };
  type Paint = string | CanvasGradient;
  function rect(color: Paint, x: number, y: number, w: number, h: number) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function path(color: Paint, d: string) {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  }
  function dot(color: Paint, x: number, y: number, r: number) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.save();
  c.scale(c.canvas.width / 1600, c.canvas.width / 1600);
  const t = f / 120;
  rect(
    gradient(
      0,
      600,
      ...(coast
        ? ["#3692ae", "#8adaea", "#ffebc1", "#ffdfa7"]
        : night
          ? ["#172653", "#966c96", "#ff9170", "#ffcf80"]
          : warm
            ? ["#ec735f", "#ffb17a", "#ffde97", "#fff1c8"]
            : ["#498bbe", "#9dd2e3", "#fff1d2", "#ffe8d1"]),
    ),
    0,
    0,
    1600,
    900,
  );
  const sunX = crossing ? 1190 : coast ? 670 : night ? 710 : 885;
  const glow = c.createRadialGradient(sunX, 266, 45, sunX, 266, 365);
  glow.addColorStop(0, "#ffecaa88");
  glow.addColorStop(1, "#ffefab00");
  rect(glow, 0, 0, 1600, 600);
  dot(
    "#fff8d5",
    sunX,
    (night ? 143 : 260) - t * 9,
    crossing ? 110 : night ? 49 : 96,
  );
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 1800 - 200 + t * 21,
      y = 80 + rnd() * 300,
      w = 12 + rnd() * 176;
    path("#fff9ec55", `M${x} ${y} l${w} -3 32 2 -19 2 -${w * 0.72} 3Z`);
  }
  for (let i = 0; i < 7; i++) {
    const x = 630 + rnd() * 160 + 40 * t,
      y = 180 + rnd() * 65;
    c.save();
    c.translate(x, y);
    c.scale(1, Math.cos(i + f * 0.08) * 0.45 + 0.65);
    path("#263354", "M-10 -4Q-4 -5 0 0Q5 -6 11 -3Q4 -4 0 3Q-6 -4 -10 -4");
    c.restore();
  }
  const layers = coast
    ? ["#90cbc5", "#438c92", "#27747c", "#245968", "#143650"]
    : night
      ? ["#ba7078", "#854f75", "#4a406a", "#302d55", "#15203c"]
      : warm
        ? ["#e6865d", "#c55a47", "#934051", "#592e48", "#282238"]
        : ["#929fb5", "#56799d", "#2d5980", "#1b4264", "#102842"];
  function ridge(a: number[][], color: Paint, noise: number) {
    let d = "M-400 940";
    for (let i = 1; i < a.length; i++) {
      const [x, y] = a[i - 1],
        [u, v] = a[i],
        count = Math.floor((u - x) / 5);
      for (let j = 0; j < count; j++)
        d += `L${x + ((u - x) * j) / count} ${y + ((v - y) * j) / count + rnd() * noise}`;
    }
    path(color, `${d}L2000 930Z`);
  }
  c.translate(-t * 8, 0);
  ridge(
    [
      [-400, 156],
      [320, 320],
      [405, 220],
      [505, 358],
      [665, 284],
      [832, 401],
      [1082, 202],
      [1140, 245],
      [1230, 178],
      [1430, 410],
      [2000, 110],
    ],
    layers[0],
    14,
  );
  c.translate(-t * 14, 0);
  ridge(
    [
      [-400, 234],
      [132, 395],
      [428, 98],
      [493, 188],
      [550, 215],
      [615, 315],
      [667, 294],
      [745, 376],
      [822, 432],
      [985, 336],
      [1142, 400],
      [1450, 166],
      [2000, 242],
    ],
    gradient(170, 340, layers[2], layers[0]),
    9,
  );
  path(
    warm ? "#ffcd91" : "#fff0d6",
    "M229 299L428 98 493 188 550 215 613 315 514 233 528 261 464 200 440 209 412 172 372 248 373 212 285 316 311 266Z",
  );
  path(
    warm ? "#f7925c" : "#b0c7da",
    "M428 98L493 188 550 215 613 315 514 233 528 261 464 200 440 209 412 172 423 158 389 193Z",
  );
  path(
    layers[1],
    "M428 98L423 158 432 178 421 169 435 212 335 335 403 211 362 250Z",
  );
  for (let i = 0; i < 67; i++) {
    const x = 265 + rnd() * 324,
      y = 115 + Math.abs(428 - x) + rnd() * 73;
    path(
      "#fff0cb57",
      `M${x} ${y}l${x < 425 ? -1 - rnd() * 36 : 1 + rnd() * 32} ${rnd() * 43} 7 -4Z`,
    );
  }
  c.translate(-t * 24, 0);
  ridge(
    [
      [-400, 285],
      [200, 260],
      [456, 385],
      [600, 352],
      [893, 492],
      [1040, 436],
      [1300, 249],
      [1580, 330],
      [2000, 10],
    ],
    layers[2],
    7,
  );
  path(
    layers[3],
    "M-100 265Q380 378 780 538L-100 550ZM800 525Q1320 387 2000 85V630L800 555Z",
  );
  rect(
    gradient(
      518,
      320,
      ...(night
        ? ["#946886", "#2a435a", "#251f37"]
        : warm
          ? ["#ffb96a", "#db684c", "#8b3748"]
          : ["#acd8d8", "#529aac", "#255e86"]),
    ),
    0,
    518,
    2000,
    420,
  );
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 1800,
      y = 519 + rnd() * 318;
    rect(
      Math.abs(x - sunX) < 35 + rnd() * 120 ? "#fff5b899" : "#fff6dd35",
      x + 5 * Math.sin(i + f * 0.04),
      y,
      rnd() * 54,
      1 + rnd() * 3,
    );
  }
  c.translate(-t * 29, 0);
  if (warm && !crossing) {
    for (let i = 0; i < 85; i++) {
      const x = 410 + rnd() * 410,
        y = 553 + i * 0.99,
        h = 19 + rnd() * 74,
        w = 24 + rnd() * 38;
      rect(i % 2 ? "#e77b43" : "#ffce87", x, y - h, w, h);
      rect("#803341", x + w * 0.61, y - h, w * 0.39, h);
      path("#a63222", `M${x - 4} ${y - h}l${w * 0.4} -12 ${w * 0.7} 12Z`);
      for (let j = 0; j < 3; j++)
        rect("#693442", x + 5 + 7 * j, y - h + 7, 4, 8);
    }
    rect("#ffd998", 664, 376, 45, 190);
    rect("#994132", 694, 376, 15, 190);
    path("#883a3a", "M658 376L685 294L715 376Z");
    for (let j = 0; j < 3; j++) rect("#733041", 668 + 9 * j, 389, 5, 21);
    path("#543046", "M0 537L647 608Q700 631 978 645L620 712H0Z");
  }
  if (coast || (!warm && !night)) {
    c.save();
    c.translate((coast ? 858 : 827) + t * 60, 566 + 2 * Math.cos(f * 0.05));
    c.scale(coast ? 1.15 : 0.57, coast ? 1.15 : 0.57);
    path("#fff7db", "M0 -155L-52 -7H0ZM5 -132L50 -8H5Z");
    path("#192744", "M-61 -3H67L53 11H-45Z");
    path("#efede092", "M-110 8L-49 5L-40 9Z");
    c.restore();
  }
  function trees(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    h: number,
    color: string,
  ) {
    for (let i = 0; i < 125; i++) {
      const p = i / 125,
        x = x0 + p * (x1 - x0),
        y = y0 + (y1 - y0) * p,
        sz = h * (0.25 + rnd() * 0.8);
      path(color, `M${x} ${y - sz}l${sz * 0.17} ${sz}h-${sz * 0.34}Z`);
    }
  }
  trees(-160, 280, 695, 610, 44, layers[4]);
  trees(1110, 630, 1900, 260, 55, layers[4]);
  path(
    layers[4],
    "M-300 180L695 610 550 635 1100 900H-300ZM1110 630L1900 260V900H700Z",
  );
  if (crossing) {
    c.translate(-t * 70, 0);
    for (let i = 0; i < 13; i++) {
      const x = i * 157 - 95;
      path("#352839", `M${x} 643h158v330h-15V761a64 74 0 0 0-128 0v212h-15Z`);
      path(
        "#a44537",
        `M${x + 15} 762a64 74 0 0 1 128 0v180h-10V759a61 70 0 0 0-118 0`,
      );
    }
    rect("#1b1b2b", -100, 634, 2040, 17);
    rect("#ffa05e", -100, 651, 2040, 3);
    c.save();
    c.translate(-420 + 2540 * t, 0);
    for (let i = 0; i < 7; i++) {
      const x = -i * 219;
      rect("#fff6de", x, 585, 216, 45);
      rect("#ff5022", x, 619, 216, 9);
      rect("#1c253b", x + 3, 592, 210, 21);
      for (let j = 0; j < 8; j++) rect("#dfeaec", x + 9 + j * 26, 592, 3, 21);
      rect("#172639", x + 22, 630, 165, 5);
    }
    path("#fff6de", "M215 585q38 0 76 41l-7 4h-69Z");
    path("#202c40", "M215 592h28l27 21h-55Z");
    rect("#ff5022", 214, 619, 68, 9);
    c.restore();
    for (let i = 0; i < 11; i++) {
      const x = i * 202;
      rect("#2e2431", x, 541, 5, 96);
      rect("#2e2431", x - 24, 547, 29, 3);
    }
    rect("#3a2a3b", 0, 550, 2000, 1.5);
    c.translate(-t * 148, 0);
  }
  trees(-155, 609, 875, 942, 164, "#101d2e");
  trees(913, 945, 2080, 476, 140, "#101d2e");
  path("#101d2e", "M-155 600L875 940H-155ZM913 941L2080 473V960H913Z");
  c.restore();
  // A fixed fine stipple softens the painted gradient bands.
  c.save();
  c.globalAlpha = 0.065;
  const grain = grainTile();
  const pattern = c.createPattern(grain, "repeat");
  if (pattern) {
    c.fillStyle = pattern;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  }
  c.restore();
}
let tile: HTMLCanvasElement | undefined;
function grainTile() {
  if (tile) return tile;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const data = ctx.createImageData(192, 192);
    let n = 91;
    for (let i = 0; i < data.data.length; i += 4) {
      n = (n * 16807) % 2147483647;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = n % 255;
      data.data[i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
  }
  tile = canvas;
  return canvas;
}
export function Alps(props: Art) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { f, warm, crossing, night, coast } = props;
  useLayoutEffect(() => {
    const c = ref.current?.getContext("2d");
    if (c) paint(c, { f, warm, crossing, night, coast });
  }, [f, warm, crossing, night, coast]);
  return (
    <canvas
      ref={ref}
      width={crossing ? 3200 : 1920}
      height={crossing ? 1800 : 1080}
      style={{ ...fill, width: "100%", height: "100%", objectFit: "cover" }}
      aria-label="Illustrated Alpine railway"
    />
  );
}
