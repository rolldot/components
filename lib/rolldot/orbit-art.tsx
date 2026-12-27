"use client";
import { useId } from "react";

// Sample a trefoil in space. Preserve the order of its crossing strands even
// as the designer turns the entire object in the plane of the poster.
const rings = Array.from({ length: 156 }, (_, index) => {
  const a = (index * Math.PI) / 78;
  const depth = -Math.sin(3 * a);
  return {
    index,
    depth,
    x: 158 + 36 * (Math.sin(a) + 2 * Math.sin(2 * a)),
    y: 147 + 36 * (Math.cos(a) - 2 * Math.cos(2 * a)),
    radius: 34 + depth * 3,
  };
}).sort((a, b) => a.depth - b.depth);

export function OrbitKnot({
  accent,
  secondary,
  turn,
}: {
  accent: string;
  secondary: string;
  turn: number;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 316 316"
      width={316}
      height={316}
      style={{ display: "block", overflow: "visible" }}
    >
      <defs>
        <radialGradient id={`${id}body`} cx=".37" cy=".24" r=".82">
          <stop stopColor="#ffffff" />
          <stop offset=".31" stopColor="#e2dbff" />
          <stop offset=".57" stopColor={accent} />
          <stop offset=".78" stopColor="#321c8b" />
          <stop offset=".94" stopColor="#150d45" />
          <stop offset="1" stopColor={secondary} />
        </radialGradient>
        <linearGradient id={`${id}edge`} x1="0" x2=".94" y1=".15" y2=".84">
          <stop stopColor="#fff" />
          <stop offset=".49" stopColor="#b5acff" />
          <stop offset=".7" stopColor="#341986" />
          <stop offset="1" stopColor={secondary} />
        </linearGradient>
        <radialGradient id={`${id}moon`} cx=".32" cy=".16" r=".83">
          <stop stopColor="#ffffdd" />
          <stop offset=".53" stopColor={secondary} />
          <stop offset=".9" stopColor="#b0300b" />
          <stop offset="1" stopColor="#ff8d51" />
        </radialGradient>
      </defs>
      <g transform={`rotate(${turn} 158 158)`}>
        {rings.map((r) => (
          <g key={r.index}>
            <circle
              cx={r.x}
              cy={r.y}
              r={r.radius}
              fill={`url(#${id}body)`}
              stroke={`url(#${id}edge)`}
              strokeWidth={1.3}
            />
            <circle
              cx={r.x}
              cy={r.y}
              r={r.radius}
              fill="#090523"
              opacity={(1 - r.depth) * 0.23}
            />
          </g>
        ))}
      </g>
      <circle cx="158" cy="158" r="18" fill={`url(#${id}moon)`} />
    </svg>
  );
}
