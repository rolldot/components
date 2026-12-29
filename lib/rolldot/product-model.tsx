"use client";
import { useLayoutEffect, useRef } from "react";
import { Img } from "remotion";

// Orthographic projection. Each ring is a section of the turned aluminium housing.
// The grille and the knurled dial rotate around the same vertical axis.
function surface(
  c: CanvasRenderingContext2D,
  elevation: number,
  angle: number,
  accent: string,
) {
  const tau = 2 * Math.PI,
    sin = Math.sin(elevation),
    cos = Math.cos(elevation);
  const metal = [
    "#787e89",
    "#e3e5e9",
    "#ffffff",
    "#d6d9e0",
    "#b1b5bc",
    "#999ea8",
    "#525763",
    "#292e39",
    "#858995",
    "#e8eaf0",
  ];
  const ramp = (colors: string[], r = 340) => {
    const g = c.createLinearGradient(-r, 0, r, 0);
    colors.forEach((v, i) => {
      g.addColorStop(i / (colors.length - 1), v);
    });
    return g;
  };
  const alloy = ramp(metal);
  function disc(y: number, r: number, fill: string | CanvasGradient) {
    c.beginPath();
    c.ellipse(0, y * cos, r, r * sin, 0, 0, tau);
    c.fillStyle = fill;
    c.fill();
  }
  function band(
    y: number,
    bottom: number,
    r: number,
    fill: string | CanvasGradient,
  ) {
    c.beginPath();
    c.ellipse(0, y * cos, r, r * sin, 0, 0, Math.PI, true);
    c.lineTo(-r, bottom * cos);
    c.ellipse(0, bottom * cos, r, r * sin, 0, Math.PI, 0, true);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  function skin(
    y: number,
    bottom: number,
    r: number,
    fill: string | CanvasGradient,
  ) {
    band(y, bottom, r, fill);
    disc(y, r, fill);
  }
  skin(
    278,
    305,
    314,
    ramp(["#11151d", "#464951", "#11131a", "#08090b", "#2e3238"]),
  );
  skin(245, 294, 333, alloy);
  skin(236, 287, 338, alloy);
  skin(
    230,
    278,
    340,
    ramp(["#878b96", "#e5e7ee", "#9a9ba8", "#1f2129", "#767a87"]),
  );
  skin(225, 273, 340, alloy);
  skin(213, 244, 338, "#11151c");
  skin(-233, 238, 340, alloy);
  // Two passes for the recessed bores and the polished lower lip of each one.
  for (let pass = 0; pass < 2; pass++) {
    c.beginPath();
    for (let row = 0; row < 37; row++) {
      const pitch = tau / 161;
      for (let i = 0; i < 161; i++) {
        const a = pitch * (i + 0.5 * (row % 2)) + angle;
        const z = Math.cos(a);
        if (z <= 0.035) continue;
        const x = Math.sin(a) * 340,
          y = (-201 + row * 11.52) * cos + 340 * z * sin + (pass ? 0 : 1.55);
        c.moveTo(x, y);
        c.ellipse(x, y, 4.76 * z, 4.76, 0, 0, tau);
      }
    }
    c.fillStyle = pass ? "#131620" : "#ffffffb0";
    c.fill();
  }
  band(
    -229,
    238,
    340,
    ramp([
      "#d5e0ff40",
      "#ffffff0d",
      "#06092000",
      "#03051a18",
      "#00020e87",
      "#e2e8ff37",
    ]),
  );
  skin(-258, -218, 339, "#181b23");
  skin(-270, -224, 340, alloy);
  skin(-268, -246, 338, "#eeeef2");
  // Semi-mirror baffle and inset dial.
  const baffle = c.createLinearGradient(-315, -378, 235, -94);
  ["#fcfcff", "#aaafb9", "#f2f4f6", "#b7bcc5"].forEach((v, i) => {
    baffle.addColorStop(i / 3, v);
  });
  disc(-268, 336, baffle);
  disc(-268, 267, "#747881");
  disc(-268, 263, "#181a20");
  disc(-269, 254, accent);
  disc(-269, 247, "#080a0e");
  skin(-319, -269, 234, ramp(metal, 234));
  for (let j = 0; j < 320; j++) {
    const a = (j * tau) / 320 + angle,
      z = Math.cos(a);
    if (z < 0) continue;
    const x = 234 * Math.sin(a);
    c.fillStyle = "#151722a8";
    c.fillRect(x, -318 * cos + 234 * z * sin, 2.4 * z, 45 * cos);
    c.fillStyle = "#fff9";
    c.fillRect(x + 2.4 * z, -318 * cos + 234 * z * sin, 1 * z, 45 * cos);
  }
  disc(-319, 234, "#e9ebef");
  c.save();
  c.translate(0, -320 * cos);
  c.scale(1, sin);
  const top = c.createConicGradient(angle * 0.4, 0, 0);
  [
    "#a6aab2",
    "#f6f7fa",
    "#adb0ba",
    "#c2c7d0",
    "#fafbff",
    "#bfc4ce",
    "#f3f4f7",
    "#a6aab2",
  ].forEach((v, i) => {
    top.addColorStop(i / 7, v);
  });
  c.fillStyle = top;
  c.beginPath();
  c.arc(0, 0, 231, 0, tau);
  c.fill();
  c.lineWidth = 0.85;
  c.strokeStyle = "#454b5e34";
  c.beginPath();
  for (let j = 2; j < 231; j += 2.15) {
    c.moveTo(j, 0);
    c.arc(0, 0, j, 0, tau);
  }
  c.stroke();
  c.rotate(angle - 0.7);
  c.beginPath();
  c.roundRect(-6, -216, 12, 49, 6);
  c.fillStyle = "#222733";
  c.fill();
  c.restore();
  c.save();
  c.translate(0, -268 * cos);
  c.scale(1, sin);
  c.rotate(-angle);
  for (let i = -21; i <= 21; i++) {
    c.save();
    c.rotate(i * 0.119);
    c.fillStyle = "#313441";
    c.fillRect(-1.6, 286, 3.2, i % 5 ? 10 : 21);
    c.restore();
  }
  c.fillStyle = "#21242b";
  c.beginPath();
  c.moveTo(-11, -311);
  c.lineTo(15, -295);
  c.lineTo(-11, -279);
  c.fill();
  c.restore();
}
function Speaker({
  elevation = 0.46,
  angle = 0,
  accent,
  size = 900,
  tilt = 0,
}: {
  elevation?: number;
  angle?: number;
  accent: string;
  size?: number;
  tilt?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pixels = size > 500 ? 1536 : size > 200 ? 800 : 400;
  useLayoutEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.setTransform(pixels / 1000, 0, 0, pixels / 1000, pixels / 2, pixels / 2);
    c.clearRect(-500, -500, 1000, 1000);
    surface(c, elevation, angle, accent);
  }, [elevation, angle, accent, pixels]);
  return (
    <canvas
      data-product-grille=""
      aria-label="Silver wireless speaker"
      ref={ref}
      width={pixels}
      height={pixels}
      style={{
        width: size,
        height: size,
        display: "block",
        transform: `rotate(${tilt}deg)`,
      }}
    />
  );
}

export function ProductModel({
  imageSrc,
  ...props
}: Parameters<typeof Speaker>[0] & { imageSrc?: string }) {
  if (!imageSrc) return <Speaker {...props} />;
  const size = props.size ?? 900;
  return (
    <Img
      src={imageSrc}
      style={{
        // In the line and in its full size, also where Tailwind makes every picture a block no wider than its box.
        display: "inline",
        verticalAlign: "baseline",
        maxWidth: "none",
        width: size,
        height: size,
        objectFit: "contain",
        transform: `rotate(${props.tilt ?? 0}deg)`,
      }}
    />
  );
}
