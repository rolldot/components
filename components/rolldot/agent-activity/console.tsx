import { type CSSProperties, type ReactNode, useId } from "react";
import {
  motionClamp,
  motionClip,
  motionEase,
  motionSpring,
  ProductStage,
  type useProductMotion,
} from "@/lib/rolldot/product-motion";

/** Where the camera is: the point of the console it looks at, how close, and how the console is tilted and turned. */
interface View {
  x: number;
  y: number;
  zoom: number;
  tilt: number;
  turn: number;
}
// Low over the first bars, along with the count, and up at the end until the console is read from above.
const WIDE: View[] = [
  { x: 0.31, y: 0.25, zoom: 1.5, tilt: 62, turn: -25 },
  { x: 0.33, y: 0.37, zoom: 1.1, tilt: 53, turn: -13 },
  { x: 0.46, y: 0.42, zoom: 1.0, tilt: 46, turn: 7 },
  { x: 0.5, y: 0.48, zoom: 0.96, tilt: 24, turn: 0 },
];
const TALL: View[] = [
  { x: 0.36, y: 0.24, zoom: 1.4, tilt: 58, turn: -30 },
  { x: 0.4, y: 0.4, zoom: 1.04, tilt: 48, turn: -16 },
  { x: 0.48, y: 0.45, zoom: 0.98, tilt: 40, turn: 8 },
  { x: 0.5, y: 0.5, zoom: 0.98, tilt: 18, turn: 0 },
];

type Point = [x: number, y: number];
const RAD = Math.PI / 180;

/** The same view as a CSS transform and as a function, so that what stands on the console can be drawn beside it. */
function lens(view: View, wide: number, high: number) {
  const depth = wide * 1.7;
  const [dx, dy] = [(0.5 - view.x) * wide, (0.5 - view.y) * high];
  const [st, ct] = [Math.sin(view.tilt * RAD), Math.cos(view.tilt * RAD)];
  const [sz, cz] = [Math.sin(view.turn * RAD), Math.cos(view.turn * RAD)];
  return {
    transform: `perspective(${depth}px) rotateX(${view.tilt}deg) rotateZ(${view.turn}deg) translate(${dx}px,${dy}px)`,
    at: (x: number, y: number, z: number): Point => {
      const [a, b] = [x - wide / 2 + dx, y - high / 2 + dy];
      const [u, v] = [a * cz - b * sz, a * sz + b * cz];
      const near = depth / (depth - (v * st + z * ct));
      return [wide / 2 + u * near, high / 2 + (v * ct - z * st) * near];
    },
  };
}

const outline = (points: Point[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}Z`;

/** The task list as a console on a table, with one bar of light per checked account standing along its far edge. */
export function Console({
  scene,
  rows,
  count,
  total,
  progress,
  end,
  width,
  ring,
}: {
  scene: ReturnType<typeof useProductMotion>;
  rows: { key: string; label: string; progress: number; started: boolean }[];
  count: ReactNode;
  total: number;
  progress: number;
  end: number;
  width: number;
  ring: (progress: number, size: number, surface: string) => ReactNode;
}) {
  const id = `aa${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { frame, accent, color, dark } = scene;
  const tall = scene.width < scene.height * 1.2;
  // Below 520 the texts would no longer fit, so the console stays at that.
  const wide = tall ? 520 : Math.max(520, width);
  const side = 34;
  const row = Math.min(74, Math.max(54, 330 / rows.length));
  const top = 158;
  const high = top + row * rows.length + 14;
  const type = row * (wide < 640 ? 0.35 : 0.42);
  const muted = dark ? "#b9b6b0" : "#5f5c56";
  const line = dark ? "#faf8f31f" : "#1616161f";
  const surface = dark ? "#2a2827" : "#fff";

  const track = motionEase(progress);
  const rise = motionEase((frame - end + 18) / 36);
  const views = tall ? TALL : WIDE;
  const on = (key: keyof View) => {
    const [a, b, c, d] = views.map((view) => view[key]);
    const p = progress;
    // One bend through the first three views, then up to the last.
    const along = (1 - p) ** 2 * a + 2 * p * (1 - p) * b + p * p * c;
    return along + (d - along) * rise;
  };
  const view: View = {
    x: on("x"),
    y: on("y"),
    zoom: on("zoom"),
    tilt: on("tilt"),
    turn: on("turn"),
  };
  const { transform, at } = lens(view, wide, high);

  const bars = Math.min(total, Math.max(1, Math.floor((wide - 2 * side) / 9)));
  const pitch = (wide - 2 * side) / bars;
  const half = Math.min(4, pitch * 0.27);
  const [back, front] = [28, 52];
  const reach = wide * 0.1 * (1 - 0.5 * rise);
  const lead = progress * bars;
  const lit: { key: number; far: number; faces: Point[][]; glare: Point[] }[] =
    [];
  let rest = "";
  for (let i = 0; i < bars; i++) {
    const x = side + pitch * (i + 0.5);
    const [l, r] = [x - half, x + half];
    const up = reach * motionSpring((lead - i) / 7);
    if (up < 0.4) {
      rest += outline([
        at(l, back, 0),
        at(r, back, 0),
        at(r, front, 0),
        at(l, front, 0),
      ]);
      continue;
    }
    const cap = [
      at(l, back, up),
      at(r, back, up),
      at(r, front, up),
      at(l, front, up),
    ];
    const [fl, fr] = [at(l, front, 0), at(r, front, 0)];
    // Of the two sides one is seen: the one that lies outside of the face in front.
    const [bl, br] = [at(l, back, 0), at(r, back, 0)];
    const flank =
      bl[0] < fl[0]
        ? [bl, fl, cap[3], cap[0]]
        : br[0] > fr[0]
          ? [br, fr, cap[2], cap[1]]
          : [];
    lit.push({
      key: i,
      far: fl[1],
      faces: [flank, [fl, fr, cap[2], cap[3]], cap],
      glare: [fl, fr, at(r, front, -up), at(l, front, -up)],
    });
  }
  lit.sort((a, b) => a.far - b.far);
  const bright = (share: number) =>
    `color-mix(in srgb, ${accent} ${share}%, white)`;
  // The light in the air stays close to the bars: a narrow glow from the first lit one to the last.
  const [from, to] = [
    at(side, back, reach * 0.55),
    at(side + pitch * lead, back, reach * 0.55),
  ];
  const run = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const layer: CSSProperties = { position: "absolute", inset: 0 };

  return (
    <ProductStage
      scene={scene}
      zoom={view.zoom}
      designWidth={wide / 0.92}
      designHeight={high / 0.8}
    >
      <div style={{ position: "relative", width: wide, height: high }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: run + wide * 0.2,
            height: wide * 0.29,
            transform: `translate(${(from[0] + to[0]) / 2}px,${(from[1] + to[1]) / 2}px) translate(-50%,-50%) rotate(${Math.atan2(to[1] - from[1], to[0] - from[0])}rad)`,
            background: `radial-gradient(closest-side, ${accent}, transparent)`,
            opacity: (dark ? 0.3 : 0.1) * motionClamp(lead / 3),
          }}
        />
        <div
          style={{
            ...layer,
            transform,
            borderRadius: 30,
            background: dark
              ? "linear-gradient(180deg, #57534f, #35322f 34%, #262423)"
              : "linear-gradient(180deg, #fff, #f7f6f4 40%, #ebe9e6)",
            boxShadow: dark
              ? "inset 0 2px 0 #ffffff80, inset 0 0 0 1px #ffffff1c, 0 7px 0 #171615, 0 13px 0 #0e0d0d, 0 30px 34px -6px #000000b8, 0 90px 110px -20px #000000d9"
              : "inset 0 2px 0 #fff, inset 0 0 0 1px #16161612, 0 7px 0 #c3c0bc, 0 13px 0 #a9a6a2, 0 30px 34px -6px #24211e59, 0 90px 110px -20px #24211e80",
            letterSpacing: "-.02em",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <div
            style={{
              ...layer,
              borderRadius: "inherit",
              opacity: dark ? 0.6 : 0.26,
              background: `linear-gradient(180deg, ${accent}, color-mix(in srgb, ${accent} 26%, transparent) 38%, transparent 78%)`,
              maskImage: `linear-gradient(90deg, #000 ${track * 100 - 6}%, transparent ${track * 100 + 26}%)`,
              WebkitMaskImage: `linear-gradient(90deg, #000 ${track * 100 - 6}%, transparent ${track * 100 + 26}%)`,
            }}
          />
          <div
            style={{
              ...motionClip,
              position: "absolute",
              left: side,
              right: side,
              top: 74,
              fontSize: wide < 640 ? 35 : 46,
              lineHeight: "66px",
              color: muted,
              fontWeight: 500,
            }}
          >
            {count}
          </div>
          {rows.map(({ key, label, progress: p, started }, i) => {
            const done = p >= 1;
            const active = started && !done;
            return (
              <div
                key={key}
                style={{
                  position: "absolute",
                  boxSizing: "border-box",
                  left: side,
                  right: side,
                  top: top + row * i,
                  height: row,
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  borderTop: `1.5px solid ${line}`,
                  fontSize: type,
                  color: started ? color : muted,
                }}
              >
                {ring(p, type * 1.16, surface)}
                <span
                  style={{
                    ...motionClip,
                    flex: 1,
                    fontWeight: active ? 620 : 500,
                  }}
                >
                  {label}
                </span>
                <span style={{ fontSize: type * 0.8, color: muted }}>
                  {done
                    ? "Done"
                    : active
                      ? `${Math.floor(p * 100)}%`
                      : "Queued"}
                </span>
              </div>
            );
          })}
        </div>
        <svg
          aria-hidden="true"
          width={wide}
          height={high}
          viewBox={`0 0 ${wide} ${high}`}
          style={{ ...layer, overflow: "visible" }}
        >
          <defs>
            <linearGradient id={`${id}bar`} x2="0" y2="1">
              <stop stopColor={bright(dark ? 72 : 90)} />
              <stop offset="1" stopColor={bright(100)} />
            </linearGradient>
            <linearGradient id={`${id}glare`} x2="0" y2="1">
              <stop stopColor={bright(92)} stopOpacity={dark ? 0.5 : 0.26} />
              <stop offset="0.8" stopColor={accent} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={rest} fill={dark ? "#ffffff2b" : "#16161624"} />
          <path
            d={lit.map(({ glare }) => outline(glare)).join("")}
            fill={`url(#${id}glare)`}
          />
          <path
            d={lit.map(({ faces }) => outline(faces[1])).join("")}
            fill={accent}
            opacity={0.55}
            style={{ filter: `blur(${wide / 70}px)` }}
          />
          {lit.map(({ key, faces: [flank, face, cap] }) => (
            <g key={key}>
              {flank.length > 0 && (
                <path
                  d={outline(flank)}
                  fill={`color-mix(in srgb, ${accent} 78%, #300)`}
                />
              )}
              <path d={outline(face)} fill={`url(#${id}bar)`} />
              <path d={outline(cap)} fill={bright(dark ? 48 : 66)} />
            </g>
          ))}
        </svg>
      </div>
    </ProductStage>
  );
}
