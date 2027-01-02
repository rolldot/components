import { css, type Glow, plus } from "./light";

export interface CatPose {
  /** -1 looks along the house, 0 looks at us. */
  yaw: number;
  /** 0 shut, 1 wide open. */
  eyes: number;
  /** A flick of the tail, -1 to 1. */
  tail: number;
  /** An ear turns, 0 to 1. */
  ear: number;
  /** Light of the blind behind her, 0 to 1. */
  rim: number;
}

/** A black cat on a ledge, seen from the front. Her head is a ball with a muzzle and two ears, so it really turns. */
export function drawCat(
  pen: CanvasRenderingContext2D,
  glow: Glow,
  power: number,
  { yaw, eyes, tail, ear, rim }: CatPose,
  dark: boolean,
  /** On the roof the tail lies on the edge instead of hanging over the sill. */
  flat: boolean,
) {
  const fur = dark ? "#060505" : "#0f0d0c";
  const sway = tail * 9;
  const a = yaw * 1.22;
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  const r = 15.5;
  const hx = 0.5 + sin * 4;
  const hy = -62 + Math.abs(sin) * 1.2;
  const oval = (x: number, y: number, rx: number, ry: number) => {
    pen.beginPath();
    pen.ellipse(x, y, rx, ry, 0, 0, 7);
  };
  /** Her whole outline, wider by an edge. */
  const shape = (color: string | CanvasGradient, edge: number) => {
    pen.fillStyle = color;
    pen.strokeStyle = color;
    pen.lineCap = "round";
    pen.lineJoin = "round";
    const fill = () => {
      pen.fill();
      pen.lineWidth = 2 * edge;
      if (edge > 0) pen.stroke();
    };
    pen.lineWidth = 7 + 2 * edge;
    pen.beginPath();
    if (flat) {
      const lift = Math.abs(sway);
      pen.moveTo(-12, -4);
      pen.bezierCurveTo(-28, -3, -36, -3, -42, -4 - lift * 0.4);
      pen.bezierCurveTo(
        -49,
        -5 - lift * 0.8,
        -52 - sway * 0.3,
        -10 - lift * 1.3,
        -48 - sway * 0.6,
        -15 - lift * 1.6,
      );
    } else {
      // The tail hangs over the ledge.
      pen.moveTo(14, -6);
      pen.bezierCurveTo(27, -5, 25, 12, 22 + sway * 0.25, 22);
      pen.bezierCurveTo(
        19 + sway * 0.6,
        33,
        22 + sway,
        43,
        30 + sway * 1.5,
        41 - Math.abs(tail) * 4,
      );
    }
    pen.stroke();
    pen.beginPath();
    pen.moveTo(-13, 0);
    pen.bezierCurveTo(-25, 0, -24, -17, -18, -28);
    pen.bezierCurveTo(-14, -36, -13, -44, -10, -55);
    pen.lineTo(11, -55);
    pen.bezierCurveTo(14, -44, 16, -36, 19, -28);
    pen.bezierCurveTo(25, -16, 25, 0, 13, 0);
    pen.closePath();
    fill();
    for (const x of [-5, 5]) {
      oval(x, -1.5, 5.4, 3.6);
      fill();
    }
    oval(hx, hy, r * (1.08 - 0.05 * Math.abs(sin)), r * 0.9);
    fill();
    // Cheeks from the front, a short muzzle from the side
    oval(hx + sin * 9.5, hy + 4.6, 9.5 - 1.6 * Math.abs(sin), 7);
    fill();
    oval(hx + sin * 15, hy + 4.2, 4.4, 4.2);
    fill();
    for (const side of [-1, 1]) {
      const x = hx + side * r * 0.62 * cos - sin * (side < 0 ? -2.5 : 5.2);
      const turn = side > 0 ? ear * 3.4 : 0;
      const half = 8 - 0.8 * Math.abs(sin);
      const tip = [
        x + side * 4 * cos + sin * 1.5 + turn,
        hy - r - 9.5 + turn * 0.5,
      ];
      pen.beginPath();
      pen.moveTo(x - half, hy - 5);
      pen.quadraticCurveTo(x - half * 0.72, hy - 15, tip[0], tip[1]);
      pen.quadraticCurveTo(x + half * 0.9, hy - 14, x + half, hy - 4);
      pen.closePath();
      fill();
    }
  };
  pen.save();
  // The light behind her draws a thin line around her.
  if (rim > 0.01 && power > 0) {
    pen.globalAlpha = Math.min(1, rim) * 0.6;
    shape(css(glow(Math.min(1.5, 0.25 + power * 1.9))), 0.55);
    pen.globalAlpha = 1;
  }
  // Her shadow on the ledge
  const shadow = pen.createRadialGradient(0, 0, 4, 0, 0, 34);
  shadow.addColorStop(0, `rgba(4,2,1,${dark ? 0.75 : 0.6})`);
  shadow.addColorStop(1, "rgba(4,2,1,0)");
  pen.save();
  pen.translate(2, 1.5);
  pen.scale(1, 0.16);
  pen.fillStyle = shadow;
  pen.fillRect(-36, -36, 72, 72);
  pen.restore();
  // A little of the street light lies on her right side.
  const coat = pen.createLinearGradient(-24, 0, 24, 0);
  coat.addColorStop(0, fur);
  coat.addColorStop(0.5, fur);
  coat.addColorStop(1, dark ? "#1d1a18" : "#35302c");
  shape(coat, 0);

  if (eyes > 0.02)
    for (const side of [-1, 1]) {
      const at = a + side * 0.43;
      const see = Math.cos(at);
      if (see < 0.25) continue;
      const x = hx + Math.sin(at) * r * 1.02;
      const y = hy - 0.4;
      const open = 4 * eyes;
      pen.fillStyle = css(plus(glow(1.6), [0.04, 0.04, 0.03]));
      pen.beginPath();
      pen.ellipse(x, y, 4 * see, open, side * 0.12, 0, 7);
      pen.fill();
      pen.fillStyle = fur;
      pen.beginPath();
      pen.ellipse(x, y, 1.15, open * 0.86, 0, 0, 7);
      pen.fill();
      if (eyes > 0.6) {
        pen.fillStyle = "#fff";
        pen.beginPath();
        pen.arc(x - 1.3, y - 1.5, 0.75, 0, 7);
        pen.fill();
      }
    }
  pen.restore();
}
