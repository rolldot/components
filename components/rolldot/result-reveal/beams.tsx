import type { CSSProperties, ReactNode } from "react";
import {
  motionClamp,
  motionClip,
  ProductStage,
  type useProductMotion,
} from "@/lib/rolldot/product-motion";

/** Dark and light: a bare wall, lit from above. */
export const WALL = [
  "radial-gradient(ellipse 105% 120% at 50% -22%, #6b6b6a, #3c3c3b 42%, #1d1d1d 78%, #131313)",
  "radial-gradient(ellipse 105% 120% at 50% -22%, #efeeed, #c9c8c6 46%, #9c9b99)",
];

export interface BeamRow {
  id: string;
  name: string;
  reason: string;
  /** The score as it counts up, and the digits it ends with: their room is kept from the start. */
  value: number;
  digits: number;
  /** How far the beam has come around, 0 to 1 in time. */
  progress: number;
}

// The camera never moves. It looks from a little above, so each beam shows its top.
const FAR = 1500;
const ABOVE = 190;
const wave = (angle: number) => Math.sin((angle * Math.PI) / 180);

/** Falls over like something heavy: slow off its edge, hard onto the stop, one small bounce. */
const fall = (p: number) => {
  const hit = 0.58;
  if (p < hit) return motionClamp(p / hit) ** 2.3;
  const after = motionClamp((p - hit) / (1 - hit));
  return (
    1 - 0.08 * (1 - after) * Math.abs(Math.sin(1.75 * Math.PI * after ** 0.8))
  );
};

/** All beams share one vanishing point, each in a layer of its own: the one that falls passes in front of the others. */
const Beam = ({
  eye,
  order,
  children,
}: {
  eye: number;
  order: number;
  children: ReactNode;
}) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      perspective: FAR,
      perspectiveOrigin: `50% ${eye}px`,
      zIndex: order,
    }}
  >
    {children}
  </div>
);

export function Beams({
  scene,
  rows,
  content,
  width,
}: {
  scene: ReturnType<typeof useProductMotion>;
  rows: BeamRow[];
  /** Your own content on one fixed plate instead of the rows, and how far it has faded in. */
  content?: { node: ReactNode; shown: number };
  width: number;
}) {
  const { frame, dark, accent } = scene;
  const tall = !content && scene.width < scene.height * 1.2;
  const wide = content
    ? Math.max(520, width) + 60
    : tall
      ? 520
      : Math.max(520, width);
  const beam = wide - 60;
  const small = wide < 700;
  const count = content ? 1 : rows.length;
  // Fewer beams are bigger ones.
  const size = content
    ? 330
    : tall
      ? Math.max(
          150,
          Math.min(
            [214, 194, 176][count - 1],
            ((475 * scene.height) / scene.width - 44) / (1.3 * count),
          ),
        )
      : [136, 124, 108][count - 1];
  const deep = content ? 110 : size;
  // Room for a beam to come around under the bar with the headings.
  const head = content ? 0 : 44 + size * 0.3;
  const step = size * 1.3;
  const high = head + step * (count - 1) + size;
  const [type, inset] = content
    ? [30, width < 720 ? 18 : 26]
    : [tall ? 40 : size / 3, tall ? 24 : 22];

  const groove = ({ key, ...style }: CSSProperties & { key?: string }) => (
    <div
      key={key}
      style={{
        flexShrink: 0,
        height: "100%",
        borderRadius: 8,
        background: dark ? "#00000059" : "#00000014",
        boxShadow: dark
          ? "inset 0 3px 5px #000000a6, 0 1.5px 0 #ffffff29"
          : "inset 0 3px 5px #00000038, 0 1.5px 0 #fff",
        ...style,
      }}
    />
  );

  /** One face of a beam. At 0 degrees it looks at you, at 90 it is the top. */
  const face = (
    key: string,
    y: number,
    angle: number,
    forward: number,
    children?: ReactNode,
    height = size,
    out = deep / 2,
  ) => {
    const [up, front] = [wave(angle), wave(90 - angle)];
    const middle = y + size / 2;
    const from = middle - (head - ABOVE);
    // Faces turned away from the eye are not drawn.
    if (up * from + front * (FAR + deep / 2 - forward) <= out) return null;
    const lit = Math.max(0, wave(angle + 32)) ** (dark ? 3 : 0.5);
    return (
      <div
        key={key}
        style={{
          position: "absolute",
          left: 30,
          top: middle - height / 2,
          width: beam,
          height,
          boxSizing: "border-box",
          borderRadius: 5,
          overflow: "hidden",
          background: `color-mix(in srgb, ${dark ? "#a6a6a5" : "#fff"} ${lit * 100}%, ${dark ? "#191919" : "#bdbbb8"})`,
          boxShadow: dark
            ? "inset 0 2px 0 #ffffff5c, inset 0 -2px 0 #00000070, inset 0 0 0 1px #ffffff14"
            : "inset 0 2px 0 #fff, inset 0 -2px 0 #0000001f, inset 0 0 0 1px #0000000a",
          transform: `translateZ(${forward - deep / 2}px) rotateX(${angle}deg) translateZ(${out}px)`,
        }}
      >
        {children}
        <div
          style={{
            position: "absolute",
            inset: "-35% 0",
            background:
              "linear-gradient(transparent 28%, #fff, transparent 72%)",
            opacity: dark ? 0.26 : 0.6,
            transform: `translateY(${(angle - 46) * 1.15}%)`,
          }}
        />
      </div>
    );
  };

  /** The lamp that keeps passing along the wall. */
  const lamp = (index: number, opacity: number) => {
    const at = ((((frame - index * 3) % 66) + 66) % 66) / 66;
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(104deg, transparent 34%, #fff 50%, transparent 66%)",
          opacity,
          transform: `translateX(${-90 + 180 * at}%)`,
        }}
      />
    );
  };

  const layout = (
    { name, reason }: BeamRow,
    part: Record<"tile" | "name" | "reason" | "bar" | "score", ReactNode>,
  ) => {
    const row: CSSProperties = { display: "flex", alignItems: "center" };
    const tile = (
      <div style={{ flexShrink: 0, height: tall ? 70 : size * 0.56 }}>
        {part.tile}
      </div>
    );
    const bar = (
      <div
        style={{
          position: "relative",
          flexShrink: 0,
          width: tall ? 138 : small ? 92 : 168,
          height: tall ? 24 : small ? 12 : 25,
        }}
      >
        {part.bar}
      </div>
    );
    const line = (node: ReactNode, fontSize: number) => (
      <div style={{ display: "grid", height: fontSize * 1.16, fontSize }}>
        {node}
      </div>
    );
    // A long name or reason gets smaller before it is cut. The width is an estimate per letter, so nothing is measured.
    const fit = (text: string, fontSize: number, room: number) =>
      Math.max(
        fontSize * 0.66,
        Math.min(fontSize, room / (Array.from(text).length * 0.53)),
      );
    const room = beam - (tall ? 256 : small ? 214 : 460);
    if (tall)
      return (
        <div
          style={{
            position: "absolute",
            inset: `0 ${inset}px`,
            display: "grid",
            alignContent: "center",
            gap: 14,
          }}
        >
          <div style={{ ...row, gap: 18 }}>
            {tile}
            <div style={{ flex: 1, minWidth: 0 }}>
              {line(part.name, fit(name, type, room))}
            </div>
            {line(part.score, 64)}
          </div>
          <div style={{ ...row, gap: 18 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {line(part.reason, fit(reason, 23, beam - 204))}
            </div>
            {bar}
          </div>
        </div>
      );
    return (
      <div
        style={{
          ...row,
          position: "absolute",
          inset: `0 ${inset}px`,
          gap: small ? 14 : 20,
        }}
      >
        {tile}
        <div style={{ display: "grid", flex: 1, minWidth: 0, gap: 3 }}>
          {line(part.name, fit(name, small ? 30 : type, room))}
          {line(part.reason, fit(reason, small ? 18.5 : size * 0.195, room))}
        </div>
        {small ? (
          <div style={{ display: "grid", justifyItems: "end", gap: 5 }}>
            {line(part.score, 44)}
            {bar}
          </div>
        ) : (
          <>
            {bar}
            {line(part.score, size * 0.54)}
          </>
        )}
      </div>
    );
  };

  const beams = content
    ? [
        <Beam key="content" eye={head - ABOVE} order={0}>
          {face("top", 0, 90, 0, undefined, deep, size / 2)}
          {face(
            "front",
            0,
            0,
            0,
            <>
              {content.shown < 0.6 && (
                <div
                  style={{
                    position: "absolute",
                    inset: `0 ${inset}px`,
                    display: "grid",
                    alignContent: "center",
                    gap: 30,
                    opacity: 1 - content.shown / 0.6,
                  }}
                >
                  {["82%", "64%", "73%"].map((length) =>
                    groove({ key: length, width: length, height: 34 }),
                  )}
                </div>
              )}
              {lamp(0, dark ? 0.09 : 0.3)}
              <div
                style={{
                  position: "absolute",
                  inset: `0 ${inset}px`,
                  display: "grid",
                  alignItems: "center",
                  fontSize: type,
                  opacity: motionClamp((content.shown - 0.3) / 0.7),
                  transform: `translateY(${12 * (1 - content.shown)}px)`,
                }}
              >
                {content.node}
              </div>
            </>,
          )}
        </Beam>,
      ]
    : rows.map((row, i) => {
        const y = head + i * step;
        const turn = fall(row.progress);
        // It rests a hair short of flat, which keeps its text off the pixel grid it would snap to.
        const roll = 89.93 * turn;
        const forward = size * 0.15 * Math.sin(Math.PI * turn);
        return (
          <Beam
            key={row.id}
            eye={head - ABOVE}
            order={Math.round(forward * 9) + count - i}
          >
            {face("back", y, 180 - roll, forward)}
            {face(
              "blank",
              y,
              -roll,
              forward,
              <>
                {layout(row, {
                  tile: groove({
                    width: tall ? 70 : size * 0.56,
                    borderRadius: 16,
                  }),
                  name: groove({ width: `${[74, 56, 66][i]}%`, height: "86%" }),
                  reason: groove({
                    width: `${[70, 60, 82][i]}%`,
                    height: "80%",
                    borderRadius: 6,
                  }),
                  bar: groove({ borderRadius: 5 }),
                  score: groove({ width: "1.2em", height: "80%" }),
                })}
                {lamp(i, dark ? 0.15 : 0.5)}
              </>,
            )}
            {face(
              "result",
              y,
              90 - roll,
              forward,
              <>
                {lamp(i, dark ? 0.09 : 0.45)}
                <div style={{ opacity: motionClamp((roll - 3) / 20) }}>
                  {layout(row, {
                    tile: (
                      <div
                        style={{
                          display: "grid",
                          placeItems: "center",
                          height: "100%",
                          aspectRatio: "1",
                          borderRadius: 16,
                          fontSize: tall ? 34 : size * 0.29,
                          fontWeight: 650,
                          background: dark
                            ? "linear-gradient(#5d5d5c, #3f3f3e)"
                            : "linear-gradient(#fff, #e9e8e6)",
                          boxShadow: dark
                            ? "inset 0 1.5px 0 #ffffff66, 0 3px 7px #00000080"
                            : "inset 0 1.5px 0 #fff, 0 3px 7px #00000030",
                        }}
                      >
                        {Array.from(row.name.trim())[0]?.toUpperCase()}
                      </div>
                    ),
                    name: (
                      <span style={{ ...motionClip, fontWeight: 620 }}>
                        {row.name}
                      </span>
                    ),
                    reason: (
                      <span style={{ ...motionClip, opacity: 0.72 }}>
                        {row.reason}
                      </span>
                    ),
                    bar: [
                      <div
                        key="glow"
                        style={{
                          position: "absolute",
                          width: `${row.value}%`,
                          height: "100%",
                          boxShadow: `0 0 26px 2px ${accent}`,
                          opacity: dark ? 0.4 : 0.16,
                        }}
                      />,
                      <svg
                        key="bar"
                        aria-hidden="true"
                        width="100%"
                        height="100%"
                        viewBox="0 0 98 20"
                        preserveAspectRatio="none"
                        style={{ position: "relative", display: "block" }}
                      >
                        <path
                          d="M0 10H98"
                          stroke={dark ? "#00000073" : "#0000001f"}
                          strokeWidth="20"
                          strokeDasharray="8 2"
                        />
                        <path
                          d={`M0 10H${row.value * 0.98}`}
                          stroke={accent}
                          strokeWidth="20"
                          strokeDasharray="8 2"
                        />
                      </svg>,
                    ],
                    score: (
                      <span
                        style={{
                          minWidth: `${0.64 * Math.max(2, row.digits)}em`,
                          fontWeight: 650,
                          textAlign: "right",
                        }}
                      >
                        {row.value}
                      </span>
                    ),
                  })}
                </div>
              </>,
            )}
          </Beam>
        );
      });

  return (
    <ProductStage
      scene={scene}
      designWidth={wide / 0.94}
      designHeight={high / (content ? 0.72 : 0.86)}
    >
      <div
        style={{
          position: "relative",
          width: wide,
          height: high,
          letterSpacing: "-.02em",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {Array.from({ length: count }, (_, i) => {
          const shadow = dark ? "#00000085" : "#00000030";
          const y = head + i * step;
          return [
            <div
              key={`shadow${i}`}
              style={{
                position: "absolute",
                left: 44,
                top: y + size * 0.62,
                width: wide - 88,
                height: size * 0.62,
                borderRadius: 30,
                background: shadow,
                boxShadow: `0 0 40px 22px ${shadow}`,
              }}
            />,
            <div
              key={`axle${i}`}
              style={{
                position: "absolute",
                left: 10,
                top: y + size * 0.3,
                width: wide - 20,
                height: size * 0.4,
                background: dark
                  ? "linear-gradient(#4b4b4a, #999998 26%, #2c2c2c 66%, #0e0e0e)"
                  : "linear-gradient(#cfcdca, #fff 26%, #bdbbb8 66%, #8d8b88)",
              }}
            />,
          ];
        })}
        {!content && (
          <div
            style={{
              position: "absolute",
              inset: "0 10px auto",
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              height: 42,
              padding: `0 ${20 + inset}px`,
              background: dark
                ? "linear-gradient(#444443, #2c2c2c 60%, #222)"
                : "linear-gradient(#fff, #eeedeb 60%, #dedcd9)",
              boxShadow: dark
                ? "inset 0 1.5px 0 #ffffff59, inset 0 -1.5px 0 #00000080, 0 12px 22px #00000073"
                : "inset 0 1.5px 0 #fff, inset 0 -1.5px 0 #0000001f, 0 12px 22px #0000002e",
              fontSize: 20,
              fontWeight: 600,
            }}
          >
            {["Account", "Risk score"].map((heading) => (
              <span key={heading} style={{ opacity: 0.76 }}>
                {heading}
              </span>
            ))}
          </div>
        )}
        {beams}
        {[0, 1].map((side) => (
          <div
            key={side}
            style={{
              position: "absolute",
              left: side ? wide - 20 : 0,
              top: -3000,
              width: 20,
              height: 6000 + high,
              background: dark
                ? "linear-gradient(90deg, #101010, #5a5a59 34%, #333 62%, #0d0d0d)"
                : "linear-gradient(90deg, #a5a3a0, #fff 34%, #e2e1df 62%, #96948f)",
              boxShadow: `0 0 26px ${dark ? "#000000a6" : "#0000003d"}`,
            }}
          />
        ))}
      </div>
    </ProductStage>
  );
}
